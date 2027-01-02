# HORIZON — Módulos e nomenclatura

> **Estado:** Fatia 1 (documental). Define a regra de nomes e separa **nome de
> produto / módulo / rota / pacote / processo / alias legado**. Nada foi
> renomeado no código nesta fatia: a tabela abaixo é o mapa de migração.

## 1. Regra de nomes

- **Prefixo `Hore` + a segunda palavra inteira em CAIXA ALTA, grudada** (sem
  espaços, hífens ou sublinhados): `HoreBRIDGES`, `HoreROUTE`, `HoreCONFIG`,
  `HoreMODELS`, `HoreLLM`, `HoreANALYSIS`, `HorePLAYGROUND`, `HoreAPI`,
  `HoreSCALE`, `HoreOTA`, `HoreWOL`, `HoreSSH`, `HoreMEMORYCARD`,
  `HoreBRIDGES`.
- Regra só para **identificadores de marca/módulo**. Frases, descrições,
  documentação corrida e textos de UI **não** vão em caixa alta integral.
- O produto se chama **HORIZON** (tudo em caps, é a marca do ecossistema).
- Um módulo tem **um nome canônico**; nomes antigos viram **aliases aceitos**
  (rota, chave i18n, query param) só enquanto forem necessários para não
  quebrar deep links, dados persistidos ou integrações.

## 2. Quatro camadas de nome (não misturar)

| Camada | Exemplo (hoje) | Pode mudar? |
|---|---|---|
| Produto / marca | `HORIZON`, `HoreBRIDGES` | sim (UI/docs) |
| Módulo (identificador canônico) | `HoreROUTE` | sim (UI/docs/novos arquivos) |
| Rota / chave técnica | `/horeroute`, `nav.horeroute`, `horeconfig.tabOta` | **não** sem alias; rotas antigas redirecionam |
| Pacote / processo / appId | `@freellmapi/server`, `freellmapi-desktop`, `com.horebridges.desktop` | **não** (compatibilidade de dados/updater) |

## 3. Tabela de migração `nome antigo → nome canônico → aliases aceitos`

| Nome antigo (hoje no repo) | Nome canônico | Alias aceito / rota legada | Contexto |
|---|---|---|---|
| `HoreRoute` (nav e página) | **HoreROUTE** | `/horeroute`, `nav.horeroute`, `?tab=gateway|strategy|wizard` | rota e chaves i18n mantidas |
| `HoreRoute` (gateway/bridge) | HoreROUTE | `HoreBridge.py`, `HoreRoute.json` | nomes de arquivo/processo mantidos por compatibilidade; `HoreBridge` é o **bridge**, não o módulo |
| `HoreLLM` (aba `/models`) | **HoreMODELS** | `/models`, `nav.models` | o módulo de catálogo/capacidades passa a se chamar HoreMODELS |
| `HoreLLM` (estratégia local) | **HoreLLM** | — | o nome sai da aba de catálogo e passa a significar a camada de inferência local (ADR 0005) |
| `HoreConfig` | **HoreCONFIG** | `/horeconfig`, `nav.horeconfig` | tabs `general|ota|memory|remote` |
| `HoreScale` | **HoreSCALE** | `/horescale`, `nav.horescale` | tabs `overview|remote` |
| `HoreAnalysis` (tab analytics de HoreBRIDGES) | **HoreANALYSIS** | `/horebridges?tab=analytics`, `nav.analytics` | passa a ser aba própria na Fase 7 |
| `HorePlayground` (item do dropdown de `/models`) | **HorePLAYGROUND** | `/models/chat/playground`, `/playground`, `nav.playground` | passa a ser aba própria na Fase 7 |
| `HoreOTA` (tab de HoreCONFIG) | **HoreOTA** | `/horeconfig?tab=ota`, `/horeota` (redirect) | mantém-se dentro de HoreCONFIG por enquanto |
| `HoreMemoryCard` (tab de HoreCONFIG) | **HoreMEMORYCARD** | `/horeconfig?tab=memory`, `/horememory` (redirect) | tab `memory` mantida |
| `HoreAPI` (aba `/keys`) | **HoreAPI** | `/keys`, `nav.keys` | rota `/keys` mantida |
| `HoreAgents` | **HoreAGENTS** (sub-aba de HoreBRIDGES) | `/horebridges?tab=agents`, `/agents` (redirect) | — |
| `HoreAnthropic` | **HoreANTHROPIC** (sub-aba de HoreBRIDGES) | `/horebridges?tab=anthropic`, `/horeanthropic` (redirect) | — |
| `HoreOLLAMA` (slot) | **HoreOLLAMA** | `gemma4:12b`, `auto:ollama` | é backend/runtime local, não o nome da estratégia (ADR 0005) |
| `HoreWOL` | **HoreWOL** | `HorePower` (config) | implementado; wake não confirmado em hardware |
| `HoreSSH` | **HoreSSH** | — | planejado (Fase 6) |
| `HoreAMD`, `HoreNVIDIA`, `HoreAUTO` | mantêm-se | `auto:amd`, `auto:nvidia`, `auto` | são **perfis de rota**, não módulos |
| `HoreClaude`, `HoreClaudeCore`, `HoreWEB` | nomes das pastas irmãs | — | não fazem parte do HORIZON (decisão do dono) |
| `HORECORE`, `HoreCORE` | — | — | ver `horeweb/horeweb/HORECORE-NAMING.md`; **não** é nomenclatura do produto HORIZON |

### Alias de compatibilidade que o código precisa manter
- redirecionamentos já existentes em `client/src/App.tsx:643-658`:
  `/playground → /models/chat/playground`, `/agents → /horebridges?tab=agents`,
  `/horememory → /horeconfig?tab=memory`, `/horeota → /horeconfig?tab=ota`,
  `/horeanthropic → /horebridges?tab=anthropic`, `/fallback → /horeroute`,
  `/analytics → /horebridges?tab=analytics`, `/test → /models/chat/playground`,
  `/health → /keys`, `/home → /horizon`.
- chaves `nav.*` (`nav.horeroute`, `nav.horeconfig`, `nav.horeota`…) usadas em
  menus, paleta e testes — renomear valor exibido (string), não a chave.
- localStorage `freellmapi.*`, env `FREEAPI_*`, pacotes `@freellmapi/*` — ver
  **não tocar** (compatibilidade de dados) na seção 5.

O projeto `horeweb/horeweb/HORECORE-NAMING.md` é de outro artifacto
(HoreClaude/HoreWEB) e usa outra convenção (`HoreCORE`, `HoreWEB`). Não é
precedente para o HORIZON.

## 4. Estado atual dos nomes na UI (Fase 0, para conferência)

`en.json` tem 2.062 strings com `Hore*`; os rótulos de navegação atuais são:

| Chave | Valor atual | Canônico |
|---|---|---|
| `nav.horizon` | HORIZON | HORIZON |
| `nav.horebridges` | HoreBRIDGES | HoreBRIDGES |
| `nav.models` | HoreLLM | HoreMODELS |
| `nav.horeroute` | HoreRoute | HoreROUTE |
| `nav.horescale` | HoreScale | HoreSCALE |
| `nav.keys` | HoreAPI | HoreAPI |
| `nav.horeconfig` | HoreConfig | HoreCONFIG |
| `nav.playground` | HorePlayground | HorePLAYGROUND |
| `nav.agents` | HoreAgents | HoreAGENTS |
| `nav.analytics` | HoreAnalysis | HoreANALYSIS |
| `nav.horeota` | HoreOTA | HoreOTA |
| `nav.horememory` | HoreMemoryCard | HoreMEMORYCARD |
| `nav.horeanthropic` | HoreAnthropic | HoreANTHROPIC |

Observação: `nav.models = HoreLLM` é o ponto mais visível da colisão
"catálogo chamado HoreLLM". Na Fase 3/4 ele vira HoreMODELS e o nome HoreLLM
passa a ser o runtime local.

## 5. Nomes técnicos — o que não muda (compatibilidade)

| Identificador | Valor | Por quê |
|---|---|---|
| `appId` | `com.horebridges.desktop` | instalação/atualização do app instalado |
| `productName` | `HORIZON` | já correto |
| diretório de dados | `~/Library/Application Support/HoreBRIDGES/` | dados do usuário (DB, config) |
| pacote npm | `@freellmapi/monorepo`, `@freellmapi/server`, `@freellmapi/client`, `@freellmapi/shared`, `freellmapi-desktop`, `freellmapi` (cli) | locks, imports, workspaces |
| env | `FREEAPI_*` | compatibilidade de dados/scripts |
| localStorage | `freellmapi.*` | dados persistidos no renderer |
| cache do updater | `~/Library/Caches/freellmapi-desktop-updater` | atualização |
| rotas | `/v1`, `/v1/messages`, `/api/*` | integrações e testes |

Estes nomes **não** são renomeados na Fase 1. Migrar (renomear) exige plano de
migração de dados + alias do updater (decisão nº 5 do dono).

## 6. Onde cada módulo mora (arquivos)

| Módulo | Client (rota) | Server (arquivo) | Desktop/Bridge |
|---|---|---|---|
| HORIZON | `HorizonWelcomePage` `/horizon`; `App.tsx` (navbar) | — | `desktop/src/main.ts`, `window.ts`, `tray.ts` |
| HoreBRIDGES | `HoreBridgesPage` `/horebridges` (+ `HoreAnthropicPage`, `AgentsPage`, `AnalyticsPage`) | `routes/anthropic.ts`, `responses.ts`, `gemini.ts`, `proxy.ts` | `bridge/HoreBridge.py`, `desktop/src/bridge-host.ts` |
| HoreMODELS | `/models/*` (`FallbackPage`, `ModelDetailPage`, `FusionPage`, `EmbeddingsPage`, `ImagePage`, `VideoPage`, `AudioPage`, `SearchPage`, `DecisionPage`) | `routes/models.ts`, `fallback.ts`, `services/model-*.ts`, `lib/model-capabilities.ts` | — |
| HoreROUTE | `HoreRoutePage` `/horeroute` (`routing-strategy.tsx`, `hore-route-wizard.tsx`) | `routes/horizon.ts`, `services/horizon-gateway.ts`; **real:** `router.ts`, `fallback-loop.ts`, `fusion.ts`, `scoring.ts`, `routing-decision.ts`, `decision.ts`, `ratelimit.ts` | `bridge/HoreBridge.py` |
| HoreLLM | (a criar — aba própria) | (a criar — adaptadores de runtime); hoje `routes/ollama.ts` é **emulação** | — |
| HoreAPI | `KeysPage` `/keys`, `ConnectAgentPage` `/connect` | `routes/keys.ts`, `settings.ts` | — |
| HoreSCALE | `HoreScalePage` `/horescale`, `hore-scale-remote.tsx` | `services/horizon-tailscale.ts` | `main.ts` |
| HoreANALYSIS | `AnalyticsPage` `/horebridges?tab=analytics` | `routes/analytics.ts`, `services/*` | — |
| HorePLAYGROUND | `PlaygroundPage` `/models/chat/playground` | `routes/proxy.ts` (chat) | — |
| HoreCONFIG | `HoreConfigPage` `/horeconfig`, `settings-dialog.tsx` | `routes/settings.ts`, `services/declarative-config.ts` | `desktop/src/config.ts` |
| HoreOTA | tab `ota` de HoreConfig | `routes/update.ts` | `desktop/src/updater.ts`, `manual-update-mac.ts`, `electron-builder.yml` |
| HoreMEMORYCARD | `HoreMemoryCardPage` (tab `memory`) | `routes/horizon.ts`, `services/horizon-memory-card.ts` | `bridge/memory-card.py` |
| HoreWOL | — | — | `bridge/HoreBridge.py` (`HorePower`), config |
| HoreSSH | — | — | planejado |

## 7. Nome encontrado em texto mas não confirmado como módulo

- `HoreRank` (1 ocorrência), `HoreBRIGDES` (erro de digitação provável),
  `HoreBox` (o PC desktop do usuário, host do Ollama), `HoreUser`/`HorePwd`
  (login padrão), `HoreAccount` (login), `HoreBridge` (stim, não módulo),
  `HoreJSON`/`HoreRoute.json` (arquivo), `Horevicht` (autor), `HoreAUTO`,
  `HoreAMD`, `HoreNVIDIA`, `HoreOLLAMA` (slots/perfis) — **não** são módulos
  `Hore`+caps; não entram na tabela de migração de módulos.
