# HoreROUTE — Orquestração: diagnóstico da política de fallback/cooldown

> **Estado:** diagnóstico (Fatia 1) + **Etapa B implementada** (2027-01-02).
> A política de cooldown/fallback para "modelo lotado" foi corrigida: ver §6.

## 6. Etapa B — o que foi implementado (2027-01-02)

Arquivos: `app/server/src/lib/error-classify.ts`,
`app/server/src/lib/fallback-loop.ts`,
`app/server/src/services/penalty-inspector.ts`,
`app/client/src/components/penalty-inspector.tsx`,
`app/client/src/i18n/locales/*.json` (chave nova em 61 locales),
`app/server/src/__tests__/lib/fallback-loop-overload-rotation.test.ts` (14 testes).

1. **`isOverloadError(err)`** (`error-classify.ts`):
   - overload reconhecido em 429/503/529 **e** 400/statusless quando a
     mensagem nomeia o modelo ("DeepSeek is currently overloaded", "this model
     is currently experiencing high demand", "modelo … sobrecarga/lotado");
   - 401/402/403 nunca são overload;
   - 429 genérico ("Too Many Requests", "rate limit … per day") continua rate
     limit; 503 genérico de provedor ("Service temporarily overloaded") continua
     provider-level (não vira bench de modelo).
   - `isModelScopedOverloadError` (5xx) passou a incluir `isOverloadError`.
2. **`benchOverloadedModel`** (`fallback-loop.ts`), chamado depois do
   `applyCooldownForError` em `recordRetryableFailure`:
   - overload de modelo agora ganha **cooldown persistido** escalonado
     `2 min → 10 min` (teto `OVERLOAD_MAX_COOLDOWN_MS = 30 min`), acima dos
     90 s do bench padrão; `setCooldown` nunca encurta um bench maior;
   - `recordUpstreamSuccess` zera a escada (`clearOverloadHits`) — o modelo
     que voltou a responder começa de novo do primeiro degrau;
   - `resetOverloadHits()` exportado para testes.
3. **Explicação ao usuário**: `GET /api/fallback/penalty-inspector` agora
   expõe `cooldowns[].source` (heuristic = sobrecarga/limite, authoritative =
   provedor pediu esperar, credit = sem créditos, tier = fora do plano,
   checkin = check-in diário) e o `PenaltyInspector` mostra o motivo no chip
   do cooldown (`penaltyInspector.cooldownReasons.<source>`, en + pt-BR).
4. **O que NÃO mudou (caracterização preservada)**: 503 genérico continua
   pulando a plataforma só na requisição; os demais governs (402/403 tier,
   daily-quota até a meia-noite, Retry-After) estão intactos.

Validação: server `tsc` 0; `error-classify`/`fallback-loop`/`ratelimit`
174 testes ✓; server completo 364 + 210 arquivos, 4.662 + 3.085 ✓ (6 skip),
0 falhas; client 725 ✓ + check:i18n 61 locales × 1669 chaves; client `tsc` 0.


## 1. Queixa

> "O roteador fica insistindo no DeepSeek da AMD, quando a AMD já está dizendo
> que o DeepSeek está super lotado, em vez de trocar para Qwen ou Muse. Se eu
> fico longe do PC, o trabalho para até eu ir lá pedir reconexão."

## 2. O que o código faz hoje (caminho do `auto:amd`)

1. **`auto:amd`** resolve por `resolveRoutingChain` (`services/router.ts:1636`):
   primeiro procura um perfil chamado `amd` (`getChainByProfileName`); senão
   procura um alias de sort global. → A cadeia vem do **perfil/fallback config**;
   quem está no topo (DeepSeek) é tentado primeiro em **toda** requisição
   enquanto ele não estiver em cooldown ou tiver score maior.
2. **Resposta "modelo lotado" (DeepSeek/AMD):**
   - Se o provedor devolve um erro dentro do corpo com `code: overloaded`
     (envelope em 200), `inBandErrorEnvelope` (`providers/openai-compat.ts:1013`)
     converte para **503**.
   - Um 503 genérico é classificado como `isProviderLevelError`
     (`lib/error-classify.ts:482`) → **`state.skipPlatforms.add(platform)`**,
     ou seja, pula **a plataforma inteira** só naquela requisição
     (`lib/fallback-loop.ts:863`). Não há cooldown de plataforma.
   - Só o overload que **nomeia o modelo** ("this model is currently
     experiencing high demand / overloaded", `MODEL_SCOPED_OVERLOAD`,
     `lib/error-classify.ts:463`) entra em `state.skipModels` — pulo por
     requisição, sem cooldown.
   - Um texto de "modelo lotado" que **não** casa essa regex e **não** tem
     status 5xx (ex.: 400/429 com "DeepSeek is currently overloaded" ou
     mensagem localizada) pode não ser reconhecido como overload — cai no
     caminho do 429/rate-limit ou do 400.
3. **Cooldown do 429** (`getCooldownDecisionForLimit`, `services/ratelimit.ts:1544`):
   - a base é **`TRANSIENT_COOLDOWN_MS` = 90 s**; o provider volta a ser elegível
     em 1,5 min mesmo ainda lotado.
   - Só após **2 429s** na janela de 1 h (limites nulos) vira coerente
     "exhausted" e sobe a escada **2 min → 10 min → 1 h → 24 h** (limitada a
     10 min quando o limite é nulo — `UNKNOWN_LIMIT_MAX_COOLDOWN_MS`).
   - **`Retry-After`** só estende se vier da API; 90 s continua como piso.
4. **Penalidade de score** (`services/router.ts:376-380`):
   `PENALTY_PER_429 = 3` posições; decai 1 a cada **2 min**; max 10.
   E em `services/scoring.ts:489-497`, `rateLimitFactor` **encolhe o score no
   máximo em 40%** (`RATE_LIMIT_MAX_DAMP = 0.6`): penalidade máxima = modelo
   ainda mantém **60% do score** — "demoted hard but **never fully
   excluded**, so it can recover once the penalty decays". Ou seja: um
   DeepSeek com máxima penalidade **continua elegível e pode ser escolhido**
   (especialmente com poucos modelos na cadeia), e cada 90 s de cooldown
   vencido ele volta ao topo pelo peso/prioridade.
5. **Recuperação:** o `cooldown-probe` (`services/cooldown-probe.ts`) só valida a
   **chave** a partir de 50% do cooldown; não testa se o **modelo** esvaziou a
   fila. E uma requisição que esgota a cadeia (`exhaustedRetryError`,
   `lib/fallback-loop.ts:1432`) devolve **erro ao cliente** — não há
   re-enfileiramento nem nova tentativa automática depois; o cliente (Claude
   Desktop) pode ficar parado esperando o usuário mandar tentar de novo.
6. **Visibilidade:** existe `GET /api/fallback/penalty-inspector` e
   `POST /api/fallback/penalty-inspector` clear (`routes/fallback.ts:59-66`,
   `services/penalty-inspector.ts:124`) com razões em enum técnico
   (`reasons: InspectorReason[]`), mas não há explicação legível por decisão
   no fluxo ("pulamos DeepSeek porque está em cooldown até 21:14; usamos Qwen").

## 3. Por que "insiste" — hipóteses ordenadas por probabilidade

1. **Cooldown curto (90 s) + penalty que nunca exclui** → a cada ~1,5 min o
   DeepSeek volta a ser candidato; com prioridade/score inicial alto ele
   tende a ser escolhido de novo.
2. **Sobrecarga que não é reconhecida como overload** (texto sem o padrão
   regex, status 400, ou mensagem em outro idioma) → não gera cooldown, só
   mais uma falha.
3. **Nenhum cooldown de nível-plataforma**: um 503 genérico pula a plataforma
   só na requisição; a próxima requisição tenta o mesmo DeepSeek outra vez.
4. **Fim da cadeia = erro para o cliente**: sem retry agendado; o trabalho
   para até alguém apertar "tentar de novo".
5. **Cadeia curta** (ex.: `auto:amd` só tem 2–3 modelos habilitados) → sem
   alternativa habilitada/fora de cooldown, nada a trocar.

## 4. Direção da correção (para a Fase 4, Etapa B do ADR 0004 — nada feito aqui)

1. **Cooldown por modelo com jitter + backoff** no 429/overload, e **troca
   imediata de modelo na mesma requisição** (já ocorre via `skipModels` quando
   reconhecido; falta reconhecer mais formatos e cooldown durar mais).
2. **Reconhecer "lotado" por mais fontes** (status 429/503/529, códigos
   `overloaded`/`capacity`/`server_busy`/`model_not_available`, e mensagens
   com "overload"/"high demand"/"busy"/"capacity"/"sobrecarga" em PT) — sem
   nunca confundir com 400 de contrato (context/tool/format).
3. **Penalidade que realmente demove** (limite menor, decay mais lento, ou
   exclusão temporária do topo) e **explicação ao usuário**: por que o modelo
   foi pulado, até quando, e quem foi escolhido no lugar.
4. **Recuperação sem ação humana**: probe que verifica o modelo; retry
   automático depois da janela (ou re-enfileiramento no server) para não
   "parar o trabalho" quando ninguém está na frente do PC.
5. **Teste de caracterização** reproduzindo "DeepSeek AMD sobrecarregado →
   troca para Qwen/Muse sem intervenção", em `lib/fallback-loop`/`ratelimit`
   (ver ADR 0004).

## 5. Referências

- `app/server/src/services/router.ts` (`resolveRoutingChain`, `PENALTY_*`, `recordRateLimitHit`)
- `app/server/src/lib/fallback-loop.ts` (`recordRetryableFailure`, `applyCooldownForError`, `TRANSIENT_COOLDOWN_MS` em `ratelimit.ts`)
- `app/server/src/services/ratelimit.ts` (`getCooldownDecisionForLimit`, `COOLDOWN_DURATIONS`, `UNKNOWN_LIMIT_MAX_COOLDOWN_MS`)
- `app/server/src/services/scoring.ts` (`rateLimitFactor`, `RATE_LIMIT_MAX_DAMP = 0.6`)
- `app/server/src/lib/error-classify.ts` (`isModelScopedOverloadError`, `isProviderLevelError`, `isRateLimitSignal`)
- `app/server/src/providers/openai-compat.ts` (`inBandErrorEnvelope`)
- `app/server/src/services/cooldown-probe.ts`, `services/penalty-inspector.ts`, `routes/fallback.ts`
