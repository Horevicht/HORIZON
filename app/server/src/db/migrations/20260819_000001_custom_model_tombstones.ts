// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// Migration: keep user-deleted custom models deleted across the scheduled sync
// Created: 2026-08-19
//
// DOWN: reversible — the added table is dropped, which simply means deleted
// custom models can be re-added by the next sync pass again (#926).

import type { Db } from '../types.js';

export function up(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS custom_model_tombstones (
      endpoint_scope TEXT NOT NULL,
      model_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (endpoint_scope, model_id)
    );
  `);
}

export function down(db: Db): void {
  db.exec('DROP TABLE IF EXISTS custom_model_tombstones;');
}
