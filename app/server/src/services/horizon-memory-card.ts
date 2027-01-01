// HORIZON Memory Card: a portable backup of the router configuration.
//
// A card is a JSON document (schema "horizon/memorycard@2") that carries the
// config tables of the router (providers/profiles/models/routes/settings) and,
// optionally, the encrypted provider keys. The export runs against the live
// DB; the import replaces config tables inside one transaction, preserves the
// local login/state tables, snapshots the DB before touching it and verifies
// that stored keys still decrypt under this install's encryption key.
//
// - withKeys = true : api_keys rows travel (AES-256-GCM ciphertext, as stored).
// - withKeys = false: api_keys rows are left out (providers/models/routes stay,
//   so the import works as a "reset keys" card: the user re-enters keys later).
// The Claude Desktop profile (HoreRoute.json) is always included when present.
import fs from 'node:fs';
import path from 'node:path';
import { getDb, getDefaultDbPath } from '../db/index.js';
import { encryptionKeyFingerprint, probeStoredSecrets } from '../lib/crypto.js';
import { profilePath } from './horizon-gateway.js';

export const MEMORY_CARD_SCHEMA = 'horizon/memorycard@2';

// Tables that make up the router configuration. Order matters only for reading.
const CONFIG_TABLES = [
  'api_keys', 'models', 'profile_models', 'profiles', 'fallback_config',
  'settings', 'model_overrides', 'embedding_models', 'media_models',
  'quirks', 'quirk_targets', 'custom_model_tombstones', 'catalog_model_tombstones',
  'provider_quota_state', 'key_monthly_usage', 'model_monthly_usage',
] as const

// Local identity/state that an import never overwrites (login, sessions, logs).
const KEEP_ON_IMPORT = new Set(['users', 'sessions', 'url_tokens'])

export interface MemoryCardManifest {
  schema: string
  created: string
  source?: { db: string; keyFingerprint: string | null }
  withKeys: boolean
  counts: Record<string, number>
  tables: string[]
  claude?: unknown
}

export interface MemoryCard {
  manifest: MemoryCardManifest
  config: Record<string, Array<Record<string, unknown>>>
}

function listTables(): string[] {
  const db = getDb()
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as Array<{ name: string }>
  return rows.map(r => r.name)
}

function columnsOf(table: string): string[] {
  const db = getDb()
  return (db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map(r => r.name)
}

export function exportMemoryCard(opts: { withKeys: boolean; now?: Date }): MemoryCard {
  const db = getDb()
  const tables = CONFIG_TABLES.filter(t => listTables().includes(t))
  const config: MemoryCard['config'] = {}
  for (const t of tables) {
    if (t === 'api_keys' && !opts.withKeys) continue
    config[t] = db.prepare(`SELECT * FROM "${t}"`).all() as Array<Record<string, unknown>>
  }
  const claudeFile = profilePath()
  let claude: unknown
  if (fs.existsSync(claudeFile)) {
    try { claude = JSON.parse(fs.readFileSync(claudeFile, 'utf8')) } catch { claude = undefined }
  }
  const counts = Object.fromEntries(Object.entries(config).map(([t, rows]) => [t, rows.length]))
  const manifest: MemoryCardManifest = {
    schema: MEMORY_CARD_SCHEMA,
    created: (opts.now ?? new Date()).toISOString(),
    source: { db: path.basename(getDefaultDbPath()), keyFingerprint: encryptionKeyFingerprint() },
    withKeys: opts.withKeys,
    counts,
    tables: Object.keys(config),
    ...(claude ? { claude } : {}),
  }
  return { manifest, config }
}

export function parseMemoryCard(raw: unknown): MemoryCard {
  if (!raw || typeof raw !== 'object') throw new Error('Cartão inválido: JSON esperado.')
  const obj = raw as Partial<MemoryCard>
  if (obj.manifest?.schema !== MEMORY_CARD_SCHEMA) {
    throw new Error(`Cartão com schema desconhecido: ${String(obj.manifest?.schema)} (esperado ${MEMORY_CARD_SCHEMA}).`)
  }
  if (!obj.config || typeof obj.config !== 'object') throw new Error('Cartão inválido: seção config ausente.')
  return obj as MemoryCard
}

export function describeMemoryCard(card: MemoryCard) {
  const m = card.manifest
  return {
    schema: m.schema,
    created: m.created,
    withKeys: m.withKeys,
    counts: m.counts ?? {},
    tables: m.tables ?? Object.keys(card.config),
    hasClaude: Boolean(m.claude),
    sourceFingerprint: m.source?.keyFingerprint ?? null,
    sameEncryptionKey: (m.source?.keyFingerprint ?? null) === encryptionKeyFingerprint(),
  }
}

export function importMemoryCard(card: MemoryCard): { applied: Record<string, number>; backup: string | null; warning?: string } {
  const db = getDb()
  const currentTables = listTables()
  const applied: Record<string, number> = {}

  // 1) Snapshot the DB before touching a single row (rollback = copy back).
  let backup: string | null = null
  const dbPath = getDefaultDbPath()
  if (fs.existsSync(dbPath)) {
    backup = `${dbPath}.pre-card-${Date.now()}`
    fs.copyFileSync(dbPath, backup)
  }

  // 2) A card carrying encrypted keys from another install cannot be applied
  //    without that install's key: refuse instead of writing undecipherable rows.
  const rowsKeys = card.config.api_keys
  if (rowsKeys && rowsKeys.length > 0 && card.manifest.source?.keyFingerprint
      && card.manifest.source.keyFingerprint !== encryptionKeyFingerprint()) {
    throw new Error('Este cartão tem chaves criptografadas por outra instalação. Exporte-o sem chaves e importe, ou re-key no app de origem.')
  }

  // 3) Apply inside one transaction; the FTS/child tables follow their parents
  //    because FKs are off while replacing.
  db.pragma('foreign_keys = OFF')
  try {
    const run = db.transaction(() => {
      for (const table of Object.keys(card.config)) {
        if (KEEP_ON_IMPORT.has(table) || !currentTables.includes(table)) continue
        const rows = card.config[table]
        const cols = columnsOf(table)
        db.prepare(`DELETE FROM "${table}"`).run()
        if (!rows.length) { applied[table] = 0; continue }
        const use = cols.filter(c => Object.prototype.hasOwnProperty.call(rows[0], c))
        const stmt = db.prepare(
          `INSERT INTO "${table}" (${use.map(c => `"${c}"`).join(',')}) VALUES (${use.map(() => '?').join(',')})`,
        )
        for (const row of rows) stmt.run(...use.map(c => row[c] as unknown))
        applied[table] = rows.length
      }
      // A card without keys is a deliberate "reset keys": drop the stored
      // provider keys so the model list stays but the user re-adds secrets.
      if (!card.manifest.withKeys && card.config.api_keys === undefined) {
        db.prepare('DELETE FROM api_keys').run()
        applied.api_keys = 0
      }
    })
    run()
  } finally {
    db.pragma('foreign_keys = ON')
  }

  // 4) Verify the resulting store: keys (if any) must still decrypt.
  const probe = probeStoredSecrets(db)
  return {
    applied,
    backup: backup ? path.basename(backup) : null,
    ...(probe === false ? { warning: 'As chaves restantes não decifram com a chave local.' } : {}),
  }
}
