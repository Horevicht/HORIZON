// HoreRoute gateway helpers for the /horeroute page. The bridge (HoreBridge)
// runs as a supervised subprocess of the desktop app on 127.0.0.1:31416 and
// exposes /health, /ready and its own request log on stdout.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { getDefaultDbPath, getUnifiedApiKey } from '../db/index.js';

export const BRIDGE_PORT = Number(process.env.HOREROUTE_PORT || 31416);
export const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`;

export interface BridgeHealth {
  ok: boolean
  status: string
  bridge?: string
  version?: string
  upstream?: string
  upstream_port?: number
}

function probe(pathname: string, timeoutMs = 1500): Promise<{ status: number; body: BridgeHealth | null }> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: BRIDGE_PORT, path: pathname, timeout: timeoutMs }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode ?? 0, body: JSON.parse(body) as BridgeHealth }); }
        catch { resolve({ status: res.statusCode ?? 0, body: null }); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: null }); });
    req.on('error', () => resolve({ status: 0, body: null }));
  });
}

export async function bridgeStatus(): Promise<{ reachable: boolean; health: BridgeHealth | null; ready: BridgeHealth | null }> {
  const [h, r] = await Promise.all([probe('/health'), probe('/ready')]);
  return { reachable: h.status !== 0, health: h.body, ready: r.body ?? (r.status ? { ok: false, status: 'degraded' } : null) };
}

export function dataDir(): string {
  return path.dirname(getDefaultDbPath());
}

export function profilePath(): string {
  return path.join(dataDir(), 'HoreRoute.json');
}

// Bridge log lines the UI understands (see HoreBridge.py print() calls):
//   <ts> | <tag> | /v1/messages | <model> => <route>
//   <ts> | <tag> | HTTP <code> | transporte encerrado | transporte interrompido
//   <ts> | <tag> | DIAG IN | bytes=.. | sistema=.. | mensagens=.. | ...
//   <ts> | HoreRoute ativo. / HoreBridge ativo.
export interface BridgeLogEntry {
  ts: string
  tag?: string
  kind: 'request' | 'result' | 'diag' | 'info' | 'raw'
  text: string
  model?: string
  route?: string
  status?: number
}

const LINE_RE = /^(\d{4}-\d{2}-\d{2}T[\d:+-]+)\s*\|\s*(.*)$/

export function parseBridgeLine(line: string): BridgeLogEntry {
  const m = LINE_RE.exec(line.trim())
  if (!m) return { ts: '', kind: 'raw', text: line }
  const [, ts, rest] = m
  const parts = rest.split(' | ')
  if (parts.length >= 2 && parts[1] === 'DIAG IN') return { ts, tag: parts[0], kind: 'diag', text: rest }
  if (parts.length >= 2) {
    const tag = parts[0]
    const what = parts[1]
    const req = /^(\/\S+)$/.exec(what)
    if (req && parts[2] && parts[2].includes(' => ')) {
      const [model, route] = parts[2].split(' => ')
      return { ts, tag, kind: 'request', text: rest, model, route }
    }
    const httpM = /^HTTP (\d{3})$/.exec(what)
    if (httpM) return { ts, tag, kind: 'result', text: rest, status: Number(httpM[1]) }
    if (what === 'transporte interrompido') return { ts, tag, kind: 'result', text: rest, status: 0 }
  }
  return { ts, kind: 'info', text: rest }
}

function logCandidates(): string[] {
  const dir = dataDir()
  return [
    process.env.HOREROUTE_LOG,
    path.join(dir, 'logs', 'bridge.log'),
    path.join(dir, 'logs', 'freeapi.log'),
  ].filter((p): p is string => Boolean(p))
}

// Reads the tail of the bridge log (the desktop app's file logger captures the
// supervised bridge's stdout, which carries the HoreBridge lines).
export function readBridgeLog(limit = 200): { path: string | null; lines: BridgeLogEntry[] } {
  for (const file of logCandidates()) {
    try {
      if (!fs.existsSync(file)) continue
      const size = fs.statSync(file).size
      const fd = fs.openSync(file, 'r')
      const readBytes = Math.min(size, 256 * 1024)
      const buf = Buffer.alloc(readBytes)
      fs.readSync(fd, buf, 0, readBytes, size - readBytes)
      fs.closeSync(fd)
      const raw = buf.toString('utf8').split('\n').filter(l => l.includes('HoreRoute ativo') || LINE_RE.test(l))
      const entries = raw.map(parseBridgeLine)
      return { path: file, lines: entries.slice(-limit) }
    } catch { /* try next candidate */ }
  }
  return { path: null, lines: [] }
}

export interface ClaudeProfile {
  $schemaVersion: number
  inference: {
    provider: string
    baseUrl: string
    credential: { kind: string; authScheme: string; apiKey: string }
  }
  models: {
    discoveryEnabled: boolean
    list: Array<Record<string, unknown> & { name: string; labelOverride?: string; anthropicFamilyTier?: string }>
  }
}

// Builds the Claude Desktop 3P "gateway" export: the profile the user imports
// in Claude Desktop's Developer → Third-party inference. Base URL is the local
// bridge; the credential is the unified API key the bridge checks.
export function buildProfile(existing?: Partial<ClaudeProfile> | null): ClaudeProfile {
  const prevList = existing?.models?.list ?? []
  const pick = (tier: string) => prevList.find(m => m.anthropicFamilyTier === tier)
  const models: ClaudeProfile['models']['list'] = [
    {
      ...(pick('opus') ?? {}),
      name: 'claude-opus-5-6',
      labelOverride: 'HoreAMD',
      behavesAs: 'claude-opus-5-6',
      maxEffort: 'max',
      anthropicFamilyTier: 'opus',
      isFamilyDefault: true,
    },
    {
      ...(pick('sonnet') ?? {}),
      name: 'claude-sonnet-4-6',
      labelOverride: 'HoreNVIDIA',
      behavesAs: 'claude-sonnet-4-6',
      maxEffort: 'max',
      anthropicFamilyTier: 'sonnet',
      isFamilyDefault: true,
    },
    {
      ...(pick('haiku') ?? {}),
      name: 'claude-haiku-5-5',
      labelOverride: 'HoreAUTO',
      behavesAs: 'claude-haiku-5-5',
      maxEffort: 'max',
      anthropicFamilyTier: 'haiku',
      isFamilyDefault: true,
    },
    {
      name: 'claude-3-5-haiku-20241022',
      labelOverride: 'HoreOLLAMA',
      behavesAs: 'claude-3-5-haiku-20241022',
    },
  ]
  return {
    $schemaVersion: 2,
    inference: {
      provider: 'gateway',
      baseUrl: `${BRIDGE_URL}/`,
      credential: { kind: 'static', authScheme: 'x-api-key', apiKey: getUnifiedApiKey() },
    },
    models: { discoveryEnabled: false, list: models },
  }
}

export function writeProfile(profile: ClaudeProfile): string {
  const target = profilePath()
  const tmp = `${target}.tmp-${process.pid}`
  fs.writeFileSync(tmp, `${JSON.stringify(profile, null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(tmp, target)
  return target
}
