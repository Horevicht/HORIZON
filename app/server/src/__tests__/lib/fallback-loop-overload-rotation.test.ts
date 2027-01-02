// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

// Etapa B do ADR 0004 — política de fallback/cooldown para "modelo lotado".
// O dono relatou: "o roteador fica insistindo no DeepSeek da AMD, quando a
// AMD já diz que o DeepSeek está super lotado, em vez de trocar para Qwen ou
// Muse; se eu fico longe do PC, o trabalho para até eu ir lá pedir
// reconexão."
//
// A caracterização (comportamento anterior) mostrou: cooldown base 90 s,
// overload 429/400 não reconhecido, pulo por request sem persistência.
// Os testes abaixo caracterizam a política NOVA:
//   1. overload é reconhecido em 429/503/529/400 quando nomeia o modelo;
//   2. pular na MESMA requisição para o próximo modelo (Qwen/Muse);
//   3. cooldown persistido curto e escalonado (30 s → 2 min → 10 min, teto 30
//      min) para o modelo lotado não ser reescolhido a cada 90 s;
//   4. sucesso zera a escada (recuperação);
//   5. overload genérico de provedor ("service overloaded") segue
//      provider-level — não vira bench de modelo.

const { mockCheckKeyHealth } = vi.hoisted(() => ({ mockCheckKeyHealth: vi.fn() }));
vi.mock('../../services/health.js', () => ({
  checkKeyHealth: mockCheckKeyHealth,
  markKeyHealthyFromRequest: vi.fn(),
}));

import { initDb, getDb } from '../../db/index.js';
import {
  runFallbackLoop,
  newFallbackState,
  cooldownForError,
  recordRetryableFailure,
  recordUpstreamSuccess,
  resetOverloadHits,
  type FallbackHooks,
  type FallbackState,
} from '../../lib/fallback-loop.js';
import {
  isModelScopedOverloadError,
  isOverloadError,
  isProviderLevelError,
  isRetryableError,
  isRateLimitSignal,
} from '../../lib/error-classify.js';
import { getActiveCooldownsForKeys } from '../../services/ratelimit.js';
import type { RouteResult } from '../../services/router.js';

let keySeq = 500_000;
function fakeRoute(overrides: Partial<RouteResult> = {}): RouteResult {
  const n = ++keySeq;
  return {
    provider: {} as any, modelId: 'fake-model', modelDbId: n, apiKey: 'k',
    keyId: n, platform: 'fake', displayName: 'Fake Model',
    rpdLimit: null, tpdLimit: null,
    ...overrides,
  };
}

function hooksSkeleton(overrides: Partial<FallbackHooks>): FallbackHooks {
  return {
    state: newFallbackState(),
    timeBudgetMs: 0,
    route: () => fakeRoute(),
    dispatch: async () => 'done',
    logFailure: () => {},
    onFatal: () => {},
    onRoutingExhausted: () => {},
    onExhausted: () => {},
    ...overrides,
  };
}

beforeAll(() => {
  process.env.ENCRYPTION_KEY = '0'.repeat(64);
  initDb(':memory:');
});

beforeEach(() => {
  mockCheckKeyHealth.mockReset();
  mockCheckKeyHealth.mockResolvedValue('invalid');
  getDb().prepare('DELETE FROM rate_limit_cooldowns').run();
  resetOverloadHits();
});

/** Mini router: deepseek (radeon) first, then qwen + muse on the same
 *  platform, then a sibling provider. Mirrors the real router's gates. */
const CANDIDATES = [
  { platform: 'radeon', modelId: 'deepseek-v4-pro', modelDbId: 600_001, keyId: 600_011 },
  { platform: 'radeon', modelId: 'qwen3.5-coder', modelDbId: 600_002, keyId: 600_011 },
  { platform: 'radeon', modelId: 'muse-spark', modelDbId: 600_003, keyId: 600_011 },
  { platform: 'other', modelId: 'other-chat', modelDbId: 600_004, keyId: 600_021 },
];
function miniRouter(state: FallbackState) {
  return () => {
    const pick = CANDIDATES.find(c =>
      !state.skipPlatforms.has(c.platform)
      && !state.skipModels.has(c.modelDbId)
      && !state.skipKeys.has(`${c.platform}:${c.modelId}:${c.keyId}`));
    if (!pick) throw Object.assign(new Error('all candidates exhausted'), { status: 429, diagnostics: [] });
    return fakeRoute(pick);
  };
}
const modelsTried = (dispatch: ReturnType<typeof vi.fn>): string[] =>
  dispatch.mock.calls.map(call => (call[0] as RouteResult).modelId);

describe('Etapa B: reconhecimento do overload "modelo lotado"', () => {
  it('reconhece overload em 503 com a frase do modelo (comportamento anterior)', () => {
    const err = Object.assign(new Error('Google API error 503: This model is currently experiencing high demand.'), { status: 503 });
    expect(isModelScopedOverloadError(err)).toBe(true);
  });

  it('reconhece overload em 429 que nomeia o modelo — antes virava só 429', () => {
    const err = Object.assign(new Error('DeepSeek is currently overloaded, please try again later'), { status: 429 });
    expect(isOverloadError(err)).toBe(true);
    // continua sendo um sinal de rate limit para a contabilidade existente
    expect(isRateLimitSignal(err)).toBe(true);
  });

  it('reconhece overload em 529 (Anthropic "overloaded" clássico) que nomeia o modelo', () => {
    const err = Object.assign(new Error('API error 529: Claude model is overloaded'), { status: 529 });
    expect(isOverloadError(err)).toBe(true);
  });

  it('reconhece overload em 400 que nomeia o modelo e inclusive em português ("sobrecarga")', () => {
    expect(isOverloadError(Object.assign(new Error('DeepSeek is overloaded. Capacity exceeded.'), { status: 400 }))).toBe(true);
    expect(isOverloadError(Object.assign(new Error('O modelo deepseek-v4-pro está em sobrecarga'), { status: 400 }))).toBe(true);
    expect(isOverloadError(Object.assign(new Error('modelo qwen está lotado, tente novamente'), { status: 429 }))).toBe(true);
  });

  it('NÃO trata 429 genérico ("rate limit") como overload de modelo', () => {
    expect(isOverloadError(Object.assign(new Error('429 Too Many Requests'), { status: 429 }))).toBe(false);
    expect(isOverloadError(Object.assign(new Error('Rate limit exceeded: free-models-per-day'), { status: 429 }))).toBe(false);
  });

  it('NÃO trata 503 genérico de provedor ("service temporarily overloaded") como overload de modelo', () => {
    const err = Object.assign(new Error('API error 503: Service temporarily overloaded'), { status: 503 });
    expect(isOverloadError(err)).toBe(false);
    expect(isModelScopedOverloadError(err)).toBe(false);
    expect(isProviderLevelError(err)).toBe(true);
  });

  it('401/402/403 nunca são overload', () => {
    for (const status of [401, 402, 403]) {
      expect(isOverloadError(Object.assign(new Error('model overloaded / model is busy'), { status }))).toBe(false);
    }
  });
});

describe('Etapa B: o DeepSeek lotado troca para Qwen/Muse na MESMA requisição', () => {
  it('pula o DeepSeek e passa ao Qwen — e não marca a plataforma', async () => {
    const state = newFallbackState();
    const dispatch = vi.fn()
      .mockRejectedValueOnce(Object.assign(
        new Error('AMD API error 503: This model is currently experiencing high demand.'),
        { status: 503 },
      ))
      .mockResolvedValueOnce('done');

    await runFallbackLoop(hooksSkeleton({ maxRetries: 20, state, route: miniRouter(state), dispatch }));

    expect(modelsTried(dispatch)).toEqual(['deepseek-v4-pro', 'qwen3.5-coder']);
    expect(state.skipModels.has(600_001)).toBe(true);
    expect(state.skipPlatforms.has('radeon')).toBe(false);
  });

  it('"DeepSeek is currently overloaded" em 429 também pula para o Qwen', async () => {
    const state = newFallbackState();
    const dispatch = vi.fn()
      .mockRejectedValueOnce(Object.assign(
        new Error('DeepSeek is currently overloaded, please try again later'),
        { status: 429 },
      ))
      .mockResolvedValueOnce('done');

    await runFallbackLoop(hooksSkeleton({ maxRetries: 20, state, route: miniRouter(state), dispatch }));

    expect(modelsTried(dispatch)).toEqual(['deepseek-v4-pro', 'qwen3.5-coder']);
  });

  it('deepseek lotado E qwen lotado → cai para o muse na mesma requisição', async () => {
    const state = newFallbackState();
    const dispatch = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('DeepSeek is overloaded'), { status: 503 }))
      .mockRejectedValueOnce(Object.assign(new Error('Qwen model is overloaded'), { status: 503 }))
      .mockResolvedValueOnce('done');

    await runFallbackLoop(hooksSkeleton({ maxRetries: 20, state, route: miniRouter(state), dispatch }));

    expect(modelsTried(dispatch)).toEqual(['deepseek-v4-pro', 'qwen3.5-coder', 'muse-spark']);
  });
});

describe('Etapa B: cooldown persistido do modelo lotado (não volta a cada 90 s)', () => {
  it('um overload bencha o modelo com 2 min na 1ª vez (acima dos 90 s genéricos)', () => {
    const state = newFallbackState();
    const err = Object.assign(new Error('DeepSeek is currently overloaded'), { status: 429 });
    const route = fakeRoute(CANDIDATES[0]);

    recordRetryableFailure(route, err, state);

    const active = getActiveCooldownsForKeys([CANDIDATES[0].keyId], Date.now());
    const bench = active.get(CANDIDATES[0].keyId)?.[0];
    expect(bench?.expiresAtMs).toBeGreaterThan(Date.now() + 110_000);
    expect(bench?.expiresAtMs).toBeLessThan(Date.now() + 135_000);
  });

  it('overload repetido escalona 2 min → 10 min (teto 30 min)', () => {
    const route = fakeRoute(CANDIDATES[0]);
    const err = Object.assign(new Error('DeepSeek is currently overloaded'), { status: 503 });
    const now = Date.now();

    const benchMsAfter = (n: number) => {
      // limpa o estado entre passos para medir a escada
      getDb().prepare('DELETE FROM rate_limit_cooldowns').run();
      for (let i = 0; i < n; i++) recordRetryableFailure(route, err, newFallbackState(), now);
      const active = getActiveCooldownsForKeys([route.keyId], now);
      return active.get(route.keyId)?.[0]?.expiresAtMs ?? 0;
    };
    const first = benchMsAfter(1) - now;
    const second = benchMsAfter(2) - now;
    const third = benchMsAfter(3) - now;
    expect(first).toBeGreaterThanOrEqual(119_000);
    expect(first).toBeLessThanOrEqual(121_000);
    expect(second).toBeGreaterThanOrEqual(599_000);
    expect(second).toBeLessThanOrEqual(601_000);
    expect(third).toBeGreaterThanOrEqual(599_000); // teto: continua 10 min (≤ 30 min)
    expect(third).toBeLessThanOrEqual(601_000);
  });

  it('um sucesso zera a escada de overload — o próximo overload começa de novo em 2 min', () => {
    const route = fakeRoute(CANDIDATES[1]);
    const err = Object.assign(new Error('Qwen model is overloaded'), { status: 503 });
    recordRetryableFailure(route, err, newFallbackState());
    recordRetryableFailure(route, err, newFallbackState());
    recordUpstreamSuccess(route, 0, newFallbackState());

    getDb().prepare('DELETE FROM rate_limit_cooldowns').run();
    recordRetryableFailure(route, err, newFallbackState());
    const active = getActiveCooldownsForKeys([route.keyId], Date.now());
    const bench = active.get(route.keyId)?.[0];
    expect(bench!.expiresAtMs - Date.now()).toBeLessThanOrEqual(121_000);
  });

  it('um 503 genérico de provedor NÃO ganha cooldown de overload — continua só o bench padrão de 90 s', () => {
    const route = fakeRoute(CANDIDATES[0]);
    const err = Object.assign(new Error('AMD API error 503: Service temporarily overloaded'), { status: 503 });
    expect(cooldownForError(route, err)).toBe(90_000);
  });
});
