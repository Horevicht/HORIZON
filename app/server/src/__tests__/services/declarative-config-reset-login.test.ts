// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { describe, it, expect, beforeEach } from 'vitest';
import { initDb, getDb } from '../../db/index.js';
import { applyDeclarativeConfig } from '../../services/declarative-config.js';
import {
  HORELLM_DEFAULT_USER,
  HORELLM_DEFAULT_PASSWORD,
  createUser,
  verifyCredentials,
} from '../../services/auth.js';

// HoreLLM: the config-file form of the reset pin — `resetLogin: true` in the
// declarative startup config restores HoreUser / HorePwd on that boot.
describe('declarative config resetLogin (HoreLLM)', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
  });

  it('restores the factory login when resetLogin is true', () => {
    createUser('meu-usuario', 'UmaSenhaQualquer123');
    const result = applyDeclarativeConfig({ resetLogin: true });
    expect(result.resetLogin).toBe(true);
    expect(verifyCredentials(HORELLM_DEFAULT_USER, HORELLM_DEFAULT_PASSWORD)).not.toBeNull();
    expect(verifyCredentials('meu-usuario', 'UmaSenhaQualquer123')).toBeNull();
  });

  it('leaves the login alone when resetLogin is absent or false', () => {
    createUser('meu-usuario', 'UmaSenhaQualquer123');
    const result = applyDeclarativeConfig({ resetLogin: false });
    expect(result.resetLogin).toBeUndefined();
    expect(verifyCredentials('meu-usuario', 'UmaSenhaQualquer123')).not.toBeNull();
  });

  it('seeds the factory login when the DB is empty and resetLogin is true', () => {
    const result = applyDeclarativeConfig({ resetLogin: true });
    expect(result.resetLogin).toBe(true);
    expect(verifyCredentials(HORELLM_DEFAULT_USER, HORELLM_DEFAULT_PASSWORD)).not.toBeNull();
  });
});
