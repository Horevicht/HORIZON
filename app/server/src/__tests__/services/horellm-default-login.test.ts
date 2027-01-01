// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { describe, it, expect, beforeEach } from 'vitest';
import { initDb, getDb } from '../../db/index.js';
import {
  HORELLM_DEFAULT_USER,
  HORELLM_DEFAULT_PASSWORD,
  seedDefaultHoreAccount,
  resetToDefaultHoreAccount,
  verifyCredentials,
  userCount,
} from '../../services/auth.js';

// HoreLLM: the "router admin" login. A fresh install gets the factory login
// HoreUser / HorePwd instead of the create-account form; HORERESET=1 (the
// hardware reset pin) puts the account back to it.
describe('HoreLLM default login + hardware reset', () => {
  beforeEach(() => {
    initDb(':memory:');
  });

  it('seeds HoreUser / HorePwd on a fresh install', () => {
    expect(seedDefaultHoreAccount()).toBe(true);
    expect(userCount()).toBe(1);
    expect(verifyCredentials(HORELLM_DEFAULT_USER, HORELLM_DEFAULT_PASSWORD)).not.toBeNull();
  });

  it('never overwrites an existing account', () => {
    seedDefaultHoreAccount();
    expect(seedDefaultHoreAccount()).toBe(false);
    expect(userCount()).toBe(1);
  });

  it('reset restores the factory login and kills every session', () => {
    seedDefaultHoreAccount();
    const db = getDb();
    db.prepare("DELETE FROM users").run();
    expect(resetToDefaultHoreAccount()).toBeNull();

    seedDefaultHoreAccount();
    const id = (db.prepare('SELECT id FROM users LIMIT 1').get() as { id: number }).id;
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at_ms) VALUES ('t', ?, 9999999999999)").run(id);
    db.prepare("UPDATE users SET email = 'my-name', password_hash = 'scrypt$x$y' WHERE id = ?").run(id);

    const user = resetToDefaultHoreAccount();
    expect(user?.email).toBe('horeuser');
    expect(verifyCredentials('HoreUser', 'HorePwd')).not.toBeNull();
    expect(verifyCredentials('horeuser', 'HorePwd')).not.toBeNull();
    expect((db.prepare('SELECT COUNT(*) AS c FROM sessions').get() as { c: number }).c).toBe(0);
  });

  it('reset keeps the single account and never leaves duplicates behind', () => {
    seedDefaultHoreAccount();
    const db = getDb();
    db.prepare("INSERT INTO users (email, password_hash, has_local_password) VALUES ('second', 'scrypt$a$b', 1)").run();
    resetToDefaultHoreAccount();
    expect(userCount()).toBe(1);
    expect(verifyCredentials('second', 'whatever')).toBeNull();
  });
});
