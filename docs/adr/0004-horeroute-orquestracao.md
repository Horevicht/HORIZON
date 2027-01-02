# ADR 0004 — HoreROUTE como centro único de estratégia e orquestração

**Status:** proposta (aceita para planejamento; implementação em fases na Fase 4) · **Data:** 2027-01-01

## Contexto

A "estratégia de roteamento" existe, mas em outro lugar:

- `app/server/src/services/router.ts` (3.074 linhas): cadeia, penalidades,
  estratégia (`getRoutingStrategy`), pesos, seleção de chave;
- `app/server/src/lib/fallback-loop.ts` (2.557): cooldown, time budget,
  retry, `applyCooldownForError`, `MODEL_FAILURE_COOLDOWN_MS` (10 min),
  `MODEL_FAILURE_THRESHOLD` (3 falhas/15 min);
- `app/server/src/services/scoring.ts`, `routing-decision.ts`,
  `routing-tiers.ts`, `decision.ts` (1.300), `fusion.ts` (1.371),
  `services/ratelimit.ts`, `routes/fallback.ts` (855);
- a página `HoreRoutePage` hoje só mostra o gateway/bridge
  (`services/horizon-gateway.ts`, `routes/horizon.ts`), o perfil
  `HoreRoute.json` e um assistente;
- `Fusion` está em `/models/fusion` (`services/fusion.ts`);
- não existe **delegação de capacidades** (ex.: modelo sem visão delegar a
  análise da imagem para um modelo com visão);
- `routes/logs.ts` só tem `GET /` e `POST /clear` (sem stream);
- o comportamento atual de cooldown é o que o dono descreve como insuficiente:
  o roteador insiste num provedor lotado (ex.: DeepSeek da AMD) em vez de
  trocar logo para outro (Qwen/Muse), e o trabalho para até alguém reconectar.

## Decisão

1. **HoreROUTE é o dono único** de: cadeia/fallback, pressão (carga e
   cooldown), seleção, prioridades, limites de token/contexto, retry, circuit
   breaker, failover, balanceamento, Fusion, delegação de capacidades,
   roteamento local, custo/latência/qualidade, telemetria e **explicação
   legível da decisão**.
2. **Fusion é estratégia do HoreROUTE** (virtual model `fusion`/`fusion:*`),
   com limites de profundidade/orçamento/timeout/nº de delegações, registro da
   cadeia e origem de cada contribuição.
3. **Delegação de capacidades** é uma capacidade composta do sistema:
   o HoreROUTE consulta o catálogo do HoreMODELS, escolhe executor compatível
   (privacidade, disponibilidade, custo, latência, contexto, política),
   envia só o necessário, devolve resultado marcado como contexto delegado,
   e informa na UI quem delega, para quem e por quê. Sem executor compatível:
   declara a limitação; nunca simula análise. Sem ciclos, sem recursão, sem
   vazamento de prompt, com fallback e telemetria redigida.
4. **Migração gradual, sem mover milhares de linhas de uma vez:**
   - **Etapa A — caracterização:** criar testes de caracterização (golden) do
     comportamento atual de fallback, cooldown, scoring e Fusion ANTES de
     qualquer mudança de código.
   - **Etapa B — política de cooldown/fallback (correção prioritária):**
     revisar `lib/fallback-loop.ts`/`ratelimit.ts`/`router.ts`:
     - provedor "superlotado" (429/overloaded) deve gerar cooldown com
       jitter/backoff e **trocar de modelo imediatamente** na mesma tentativa;
     - penalty 429 (`PENALTY_PER_429 = 3`) deve demover o modelo de forma
       observável e temporária, não insistir nele;
     - explicar ao usuário na UI por que um modelo foi pulado (cooldown,
       sobrecarga, limite, erro) e até quando;
     - uma rotina de recuperação (probe) que reative cedo sem precisar de ação
       manual;
     - registrar em `request-log` o motivo de cada troca.
   - **Etapa C — consolidação:** mover as políticas expostas para
     `HoreROUTE` atrás de contratos (re-export/adapters), com as rotas antigas
     de `/api/fallback/*` mantidas como alias.
   - **Etapa D — delegação, Fusion, Terminal.**
5. **Terminal** é uma aba do HoreROUTE alimentada por um stream real
   (SSE/WS) sobre `request-log`, com filtros, correlação, reconexão sem
   duplicar linhas e redação de segredos. Não se cria um segundo sistema de
   logs.

## Consequências

- `router.ts`/`fallback-loop.ts`/`fusion.ts` ficam onde estão até a Etapa C;
  qualquer correção de cooldown deve ser feita lá, com testes.
- `FusionPage` e `routes/fusion` passam a apontar para o HoreROUTE.
- A UI atual da aba "Estratégia de roteamento" de `HoreRoutePage` deve
  explicar ao usuário, em linguagem simples, o que o roteador decidiu.
- Testes: caracterização primeiro; correção de cooldown com testes
  reproduzindo o caso "DeepSeek AMD lotado → troca para Qwen/Muse sem
  intervenção".

## Consequências negativas

- Grande área de superfície: `router.ts` + `fallback-loop.ts` + `fusion.ts`
  ~7.000 linhas.
- Risco de regressão em todos os provedores; mitigado por caracterização.

## Referências

- `app/server/src/services/router.ts`, `lib/fallback-loop.ts`,
  `services/fusion.ts`, `services/routing-decision.ts`, `routes/fallback.ts`
- `app/server/src/services/horizon-gateway.ts`, `routes/horizon.ts`, `routes/logs.ts`
- `docs/ARCHITECTURE.md` §5
