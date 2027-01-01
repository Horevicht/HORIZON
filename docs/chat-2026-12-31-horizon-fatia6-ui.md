# HORIZON Fatia 6 — redesign da UI do app (abas, OTA, tray) — 31/12/2026

## Contexto
Dr. Horevicht (github.com/Horevicht) desenvolvendo o HORIZON: app Electron/React/Express (`HORIZON-mono/horizon/app`), bridge Python `HoreBridge.py` supervisionada em 127.0.0.1:31416, app em 127.0.0.1:31420, dados em `~/Library/Application Support/HoreBRIDGES`, repo `Horevicht/HORIZON` branch `monorepo` (privado). Fatia 6: barra superior, abas-mãe, Wrapped escondido, OTA no nosso GitHub, menus macOS/tray, HoreRoute como página do gateway e nova HoreMemoryCard. Estado ao final: app reconstruído e rodando (pid 45967), bridge `ready`, commits `2b2dbac7`, `5e732dfd`, `32216368` pushed.

## Decisões
- Barra superior: nome do brand vira HoreBRIDGES (o dot branco fica).
- HoreAnthropic passa a ser aba-mãe e hospeda a `AnthropicSection`; a subaba "anthropic" sai do HoreAPI.
- HoreAgents mantém o design atual e ganha subabas Agents / Compatibilidade (`AgentCompatibilitySection`, antes no HoreAPI).
- HoreAnalysis: `WRAPPED_ENABLED = false` esconde botão, diálogo e query de status; funcionalidade fica pronta para 2027; label "2026 Wrapped" → "HORIZON Wrapped".
- OTA desvinculado do freellmapi: publish/updater/updates-dialog/openapi apontam para `Horevicht/HORIZON`; compare target `monorepo`.
- macOS: `app.setName('HORIZON')` (submenu do app) e `userData` continua em `.../HoreBRIDGES` (nada migra).
- Popover (janela compacta do tray): título HORIZON, botões "Copy OpenAI URL" e "Copy Claude URL" removidos (IPC mantido).
- HoreRoute: `/horeroute` deixa de ser o FallbackPage; vira página de status do bridge, log de entrada, edição/download do HoreRoute.json.
- HoreMemoryCard: aba `/horememory`, cartão `horizon/memorycard@2` com/sem chaves; sem chaves = reset (api_keys de fora).

## Entregas
- `app/client/src/App.tsx`: brand HoreBRIDGES, nav `horememory`, rotas `/horeroute` → HoreRoutePage, `/horememory` → HoreMemoryCardPage.
- `app/client/src/pages/HoreAnthropicPage.tsx`, `KeysPage.tsx`, `AgentsPage.tsx`: subabas migradas do HoreAPI; KeysPage fica só Providers / Quota signals / Unified API key.
- `app/client/src/pages/AnalyticsPage.tsx`: flag `WRAPPED_ENABLED = false`.
- `app/client/src/pages/HoreRoutePage.tsx`, `HoreMemoryCardPage.tsx` (novas); server: `routes/horizon.ts`, `services/horizon-gateway.ts`, `services/horizon-memory-card.ts`, teste `__tests__/services/horizon-memory-card.test.ts`.
- OTA: `desktop/electron-builder.yml`, `desktop/src/updater.ts`, `client/src/lib/updates.ts`, `updates-dialog.tsx`, `server/src/routes/update.ts` (+ testes de update), `openapi.ts`.
- Desktop: `desktop/src/main.ts` (setName), `renderer/popover.html`, `bridge-host.ts` (stdout também em `<userData>/logs/bridge.log`).
- i18n: 61 locales, 1558 keys (`horeroute.*`, `horememory.*`, `nav.horememory`, `agents.tabAgents/tabCompatibility`, `analytics.wrapped.button`).
- Build instalado: `/Applications/HORIZON.app` (anterior em `HORIZON.app.prev6-bak`).

## Correções do Dr.
- Barrar o "HoreBRIDGES" como nome do submenu do app no macOS: o nome do app é HORIZON (valeu o setName).
- Tirar o "2026 Wrapped" da HoreAnalysis mas manter a funcionalidade escondida para 2027.
- "HoreLLM" na barra era o nome errado: vale HoreBRIDGES.
- OTA não pode apontar para a página/repo do freellmapi: vale `Horevicht/HORIZON`.

## O que não reabrir
- HoreRank: deixado de fora por ora (não implementado).
- Interface antiga do HoreRoute (HoreRoute-Config.py do app 2.2.4): sumiu do disco; não há cópia em Time Machine/Lixo/repo. Não procurar de novo.

## Pendências e próximo passo
- Dr.: publicar uma release `vX.Y.Z` em `Horevicht/HORIZON` com `latest-mac.yml` + zip/dmg para o OTA ter "novidade".
- Cláudio: testar na UI o caminho autenticado (exportar/importar cartão, salvar perfil) — só os endpoints 401 sem sessão foram exercitados.
- Cláudio: opcional — memory card em ZIP com SAVE.md (hoje JSON); ADR do memory card (identidade portátil / credencial local) não escrito.
- Cláudio: opcional — botão "reiniciar gateway" / demais recursos da tela antiga do HoreRoute, se o Dr. lembrar de algo.
- Observação: o repo `HORIZON` foi renomeado para `HoreBRAIN---Neural-Network` por algo externo e restaurado para `HORIZON` (privado, branch `monorepo`).

## Referências citadas
- Repo: `Horevicht/HORIZON` (branch `monorepo`), commits `2b2dbac7`, `5e732dfd`, `32216368`.
- `~/Library/Application Support/HoreBRIDGES/` (freeapi.db, HoreRoute.json, logs/bridge.log, logs/freeapi.log).
- `~/Desktop/HoreRoute/README.md`, `CONTINUIDADE.md`; `bridge/HoreBridge.py`; `horeclaude/installer/payload/.../HoreRoute/setup.py`.
- Sessão irmã: "HoreBRIGDES" (local_0d82f91e-1dde-4427-820d-4642c7f528e3) — informou que HoreRoute-Config.py sumiu.
