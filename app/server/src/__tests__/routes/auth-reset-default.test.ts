// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { describe, it, expect, beforeEach } from 'vitest';
import http from 'node:http';
import express, { type Express } from 'express';
import { authRouter } from '../../routes/auth.js';
import { initDb, getDb } from '../../db/index.js';
import {
  HORELLM_DEFAULT_USER,
  HORELLM_DEFAULT_PASSWORD,
  createUser,
  verifyCredentials,
  seedDefaultHoreAccount,
} from '../../services/auth.js';

// HoreLLM: the router-style reset pin. POST /api/auth/reset-default restores
// the factory login (HoreUser / HorePwd) and signs the same-machine operator
// in; any other caller (LAN / internet / forwarded hop) gets 403.

function makeApp(): Express {
  const a = express();
  a.set('trust proxy', false);
  a.use(express.json());
  a.use('/api/auth', authRouter);
  return a;
}

async function postReset(app: Express, opts: { host?: string; forwarded?: string } = {}) {
  const server = app.listen(0, '127.0.0.1');
  if (!server.listening) await new Promise<void>(resolve => server.once('listening', () => resolve()));
  const addr = server.address() as { port: number };
  const res = await fetch(`http://127.0.0.1:${addr.port}/api/auth/reset-default`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.host ? { Host: opts.host } : {}),
      ...(opts.forwarded ? { 'X-Forwarded-For': opts.forwarded } : {}),
    },
  });
  const data = await res.json().catch(() => null);
  server.close();
  return { status: res.status, body: data as any };
}

describe('HoreLLM reset pin (POST /api/auth/reset-default)', () => {
  beforeEach(() => {
    initDb(':memory:');
  });

  it('restores HoreUser / HorePwd for a same-machine caller and signs in', async () => {
    createUser('meu-usuario', 'UmaSenhaQualquer123');
    const res = await postReset(makeApp());
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(verifyCredentials(HORELLM_DEFAULT_USER, HORELLM_DEFAULT_PASSWORD)).not.toBeNull();
    expect(verifyCredentials('meu-usuario', 'UmaSenhaQualquer123')).toBeNull();
  });

  it('seeds the factory login when the DB was empty (HORERESET on a fresh install)', async () => {
    const res = await postReset(makeApp());
    expect(res.status).toBe(200);
    expect(verifyCredentials(HORELLM_DEFAULT_USER, HORELLM_DEFAULT_PASSWORD)).not.toBeNull();
  });

  it('drops every open session', async () => {
    seedDefaultHoreAccount();
    const db = getDb();
    const id = (db.prepare('SELECT id FROM users LIMIT 1').get() as { id: number }).id;
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at_ms) VALUES ('t', ?, 9999999999999)").run(id);
    await postReset(makeApp());
    expect((db.prepare('SELECT COUNT(*) AS c FROM sessions').get() as { c: number }).c).toBe(1); // only the one it minted
  });

  it('refuses a forwarded (remote) caller with 403', async () => {
    createUser('meu-usuario', 'UmaSenhaQualquer123');
    const res = await postReset(makeApp(), { forwarded: '203.0.113.9' });
    expect(res.status).toBe(403);
    expect(verifyCredentials('meu-usuario', 'UmaSenhaQualquer123')).not.toBeNull();
  });

  it('refuses a non-local Host header with 403', async () => {
    const app = makeApp();
    const server = app.listen(0, '127.0.0.1');
    if (!server.listening) await new Promise<void>(resolve => server.once('listening', () => resolve()));
    const addr = server.address() as { port: number };
    // node:http, because Node's fetch ignores a caller-set Host header (undici
    // treats it as forbidden) — the DNS-rebinding probe needs the real Host.
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port: addr.port, path: '/api/auth/reset-default', method: 'POST', headers: { Host: 'evil.example' } },
        res => { res.resume(); resolve(res.statusCode ?? 0); },
      );
      req.on('error', reject);
      req.end();
    });
    server.close();
    expect(status).toBe(403);
  });
});
