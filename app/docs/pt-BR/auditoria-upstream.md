<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# Auditoria do upstream — HoreLLM (Fase 1)

> Levantamento feito **a partir do código-fonte**, em 30/12/2026, sobre o commit
> `f1025063` (idêntico ao `horevicht/freellmapi`). Toda afirmação cita o
> arquivo que a comprova. Classificação:

- **A** — implementado e com testes
- **B** — implementado, sem testes (ou sem cobertura verificável)
- **C** — parcialmente implementado
- **D** — existe no upstream, mas não adaptado ao usuário leigo
- **E** — planejado só no HoreLLM

## Números verificados

| Item | Contagem | Fonte |
|---|---|---|
| Provedores (arquivos em `server/src/providers/`) | **81** | `ls server/src/providers/*.ts` |
| Providers que estendem `OpenAICompatProvider` | 39 | grep |
| Providers que estendem `BaseProvider` direto | 26 | grep |
| Plataformas na union `Platform` | 10 (o tipo real é maior; a contagem do README "87" é marketing do upstream) | `shared/types.ts` |
| Arquivos de teste (todo o repo) | 674 | find |
| Testes do servidor | 568 | `server/src/__tests__/` |
| Testes do cliente | 106 | `client/src/**/*.test.*` |
| Chaves i18n (en.json) | 1.488 | json |
| Chaves i18n (pt-BR.json) | 1.488 — **0 ausentes, 85 idênticas ao inglês** | diff |

## Classificação por área

| Área | Classe | Evidência |
|---|---|---|
| Roteamento / scoring / bandit | **A** | `server/src/services/scoring.ts`, `router.ts`; ~20 arquivos de teste (`router-bandit`, `scoring`, `router-window-headroom`…) |
| Fallback / cooldown | **A** | `server/src/lib/fallback-loop.ts`; testes `ratelimit-cooldown-*`, `degradation.test.ts` |
| Quotas RPM/RPD/TPM/TPD | **A** | `server/src/services/ratelimit.ts`; `ratelimit.test.ts`, `ratelimit-daily-boundary.test.ts` |
| Providers / keys / criptografia | **A** | `server/src/lib/crypto.ts` (AES-256-GCM), `providers/index.ts`; testes de keys |
| Catálogo / model-age gate | **B** | `server/src/providers/index.ts` (gate de 30 dias em comentários); sincronização assinada não auditada linha a linha |
| Compression (9 engines + 4 modos) | **A** | `server/src/services/compression/` (engines, pipeline, fidelity-gate); `compression.test.ts`, `compression-read-dedup.test.ts` |
| Fusion (painel + juiz) | **A** | `server/src/services/fusion.ts`, `routing-decision.ts`; `fusion.test.ts`, `fusion-chain-decision.test.ts` |
| Decision routing | **A** | `server/src/services/decision.ts`; `decision.test.ts`, `routing-decision.test.ts` |
| Embeddings | **A** | `server/src/services/embeddings.ts`; `embeddings` em rotas |
| Web search | **A** | `server/src/services/search.ts`; `search.test.ts`, `search-spend-ledger.test.ts` |
| Response cache | **A** | `server/src/services/cache.ts`; `cache.test.ts` |
| MCP server | **B** | `server/src/routes/mcp.ts` (desligado por padrão); sem teste dedicado visível |
| Analytics / logs / backups | **A** | `routes/analytics.ts`, `logs.ts`, `backups.ts`; testes próprios |
| Agents (setup CLI) | **B** | `cli/` — 18 ferramentas (claude, codex, cline, continue, aider…) |
| Auth / segurança | **A** | `server/src/middleware/requireAuth.ts` (sessão opaca em `/api/*`), `lib/crypto.ts` AES-256-GCM, `lib/password.ts` scrypt; `/v1` usa chave unificada |
| i18n pt-BR | **C** | 1.488/1.488 chaves existem, mas **85 strings continuam em inglês** — inclui todo o bloco `strategies.decision*`, `providerMomentAttribution*`, `keys.outlook*`, `keys.group*`, `search.*` |

## Inconsistências doc ↔ código ↔ UI encontradas

1. **`.nvmrc` pede Node 22**, mas a máquina local roda Node 26 — builds e testes funcionam, mas é uma divergência a monitorar.
2. **README do upstream fala "87 provedores"**; o código tem 81 arquivos de provider e a union `Platform` é tipada em 10 símbolos (o tipo real é maior, mas a contagem do README não foi conferida contra o código).
3. **`pt-BR.json` tem 85 strings em inglês** — justamente os recursos mais novos (Decision, provider-moment, outlook de quota). Para um fork em português, é o pior ponto.
4. **Tooltip da UI tem largura fixa de 224px** (`client/src/components/tooltip.tsx:8`, `w-56`) — texto longo vira parede de texto; e há três mecanismos diferentes de ajuda (Tooltip hover, botão `(i)` em `settings-dialog.tsx:35`, `title=` nativo).
5. **Não existe glossário na UI** — o `GLOSSARY.md` é para contribuidores (caminhos de arquivo, nomes de função).

## O que o HoreLLM deve priorizar (a partir da auditoria)

1. **pt-BR em linguagem natural** — reescrever os textos de `*Help`/`*Hint` que hoje são tradução literal e preencher as 85 strings em inglês.
2. **Ajuda contextual** — cada controle com: o que é, o que muda na prática, quando usar, recomendação.
3. **Identidade visual** — o dashboard deve parecer o HoreLLM, não o FreeLLMAPI.
4. **Não tocar no roteador** — está classe A, com testes; qualquer mudança de peso exigiria teste comparativo (Fase 3).

## Classificação de features exclusivas do HoreLLM (E) — planejado

- Ajuda contextual exposta em painel próprio (não apenas tooltip de 224px)
- Banner de modo degradado visível na interface
- Glossário na UI alimentado pelo `docs/pt-BR/guia-funcoes.md`
