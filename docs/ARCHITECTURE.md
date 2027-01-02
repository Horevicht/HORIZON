# HORIZON — Arquitetura

> **Estado:** Fatia 1 (documental). Descreve o que **existe hoje** no repositório
> (`monorepo` em `778bd9e`) e, em cada módulo, o alvo desejado com a diferença
> explícita. Não é aspiracional: onde algo só está planejado, está marcado.
>
> Legenda: ✅ implementado e testado · ⚠️ implementado, não validado em uso real ·
> 🔶 parcial / espalhado · ⬜ planejado · ⛔ não suportado.

## 1. Em uma frase

O HORIZON é a infraestrutura e o ambiente operacional que conecta interfaces,
provedores, modelos, runtimes locais, bridges e estratégias de execução em um
único produto. A aplicação central é o app desktop (`app/`, Electron) com um
servidor local (Express + SQLite), um dashboard (React), uma CLI e um bridge
Python (`bridge/HoreBridge.py`).

## 2. Camadas e peças

```mermaid
flowchart TB
  subgraph UI["Interfaces"]
    D["App desktop Electron<br/>(app/desktop)"]
    W["Dashboard React<br/>(app/client)"]
    C["CLI / MCP<br/>(app/cli)"]
    CD["Claude Desktop<br/>(perfil gateway)"]
  end
  subgraph SRV["Servidor local — app/server (Express + SQLite)"]
    R["Roteador de requisições<br/>services/router.ts · lib/fallback-loop.ts"]
    F["Fusion<br/>services/fusion.ts"]
    H["HoreRoute gateway<br/>routes/horizon.ts · services/horizon-*"]
    MOD["Catálogo e capacidades<br/>lib/model-capabilities.ts · services/model-*"]
    API["Chaves e provedores<br/>routes/keys.ts · providers/*"]
    LOG["Logs e analytics<br/>lib/request-log.ts · routes/logs.ts"]
  end
  BR["Bridge Python<br/>bridge/HoreBridge.py — :31416"]
  PROV["Provedores remotos<br/>(OpenAI/Anthropic/Gemini-compatible)"]
  LOCAL["Runtime local<br/>(Ollama e compatíveis)"]

  D --> W
  W --> SRV
  C --> SRV
  CD --> BR
  BR --> SRV
  SRV --> PROV
  SRV --> LOCAL
  SRV --> LOG
  R --> F
  H -. status/perfil .-> BR
```

## 3. Mapa de pastas (o que é o quê)

| Pasta | O que é | Licença | Estado |
|---|---|---|---|
| `app/` | O produto HORIZON: monorepo npm `shared`, `server`, `client`, `cli` + `desktop` (npm separado) | Herdado MIT (`app/LICENSE`, Tashfeen Ahmed) + adições PolyForm (`../LICENSE`) — ver `app/NOTICE` | ✅ |
| `bridge/` | `HoreBridge.py` (gateway Anthropic↔roteador, :31416) e `memory-card.py` | PolyForm (obra Horevicht) | ✅ (⚠️ WoL/HoreBox não confirmado em hardware) |
| `docs/` | Documentação nova do HORIZON (este arquivo e os próximos) | PolyForm | ✅ |
| `horbrain/` | Fork do **claude-mem** (Apache-2.0, © Alex Newman) — memória de sessões Claude | Apache-2.0 | ⚠️ não é o app; presença no repo **pendente de decisão do dono** |
| `horedot/` | Fork de **echo-dot-assist** (MIT, © Julian Imhof) — Echo → Home Assistant | MIT | ⚠️ idem |
| `pet/` | **Pestinha** — pets de tela (Python) | GPL-3.0 | ⚠️ idem |
| `horeclaude/` | HoreClaude 1.0.1 (HoreRoute macOS, `.pkg`) | sem licença própria declarada | ⚠️ idem |
| `horeweb/` | Relatórios + supervisor/UI do HoreClaudeCore | sem licença própria declarada | ⚠️ idem |

> As cinco pastas de terceiros/histórico **não** são parte da arquitetura do
> produto HORIZON e não são referenciadas pelo app. Estão no repositório público;
> a Fase 1 não as removeu por decisão pendente do dono.

## 4. Módulos (visão-alvo × estado real)

### 4.1 HORIZON — produto e aplicação central ✅
- App desktop `app/desktop` (Electron 38): janela, tray/popover, updater OTA,
  supervisiona servidor + bridge.
- `app/server` (Express 5 + SQLite), dashboard `app/client` (React 19 + Vite),
  CLI `app/cli`.
- Identidades: `appId` `com.horebridges.desktop`, `productName` `HORIZON`,
  diretório de dados `~/Library/Application Support/HoreBRIDGES/`.

### 4.2 HoreBRIDGES — integração e compatibilidade 🔶
- **Onde está:** aba `HoreBRIDGES` (`client/src/pages/HoreBridgesPage.tsx`,
  tabs bridge/anthropic/agents/analytics) + `bridge/HoreBridge.py` +
  `routes/anthropic.ts` / `routes/responses.ts` / `routes/gemini.ts` /
  `routes/proxy.ts` (superfícies de compatibilidade).
- **O que faz hoje:** fluxo Claude Desktop → bridge → app; 4 slots fixos
  (`HoreAMD` auto:amd, `HoreNVIDIA` auto:nvidia, `HoreAUTO` auto, `HoreOLLAMA`
  `gemma4:12b`); HoreAnthropic gera o perfil `HoreRoute.json`.
- **Alvo:** camada de integração/compatibilidade entre interfaces, protocolos,
  provedores e serviços.

### 4.3 HoreMODELS — catálogo e capacidades 🔶 → alvo P1
- **Onde está hoje:** `/models/*` — `FallbackPage` (chat), `ModelDetailPage`,
  `FusionPage`, `EmbeddingsPage`, `ImagePage`, `VideoPage`, `AudioPage`,
  `SearchPage`, `DecisionPage`, `PlaygroundPage`; server `routes/models.ts`,
  `routes/fallback.ts`, `services/model-*.ts`, `lib/model-capabilities.ts`.
- **Hoje a UI chama esse módulo de "HoreLLM"** (`nav.models = HoreLLM`).
- **O que já existe de capacidades:** `lib/model-capabilities.ts` —
  tabela de famílias documentadas (regex + URL de fonte) e regra "o catálogo
  manda" (campo ausente/null = desconhecido). **Lacuna:** `declarative-config.ts`
  aceita `supportsVision`/`supportsTools` booleanos do usuário; não há
  proveniência, data de verificação, nível de confiança, nem
  `unknown/provider-dependent` como enum. **Alvo:** `HOREMODELS-CAPABILITIES.md`
  (Fase 3).

### 4.4 HoreROUTE — cérebro operacional ⛔→🔶
- **Onde está hoje:** página `HoreRoutePage` (Gateway / Estratégia de
  roteamento / Configuração guiada) + `services/horizon-gateway.ts` (lê log do
  bridge, gera perfil), `routes/horizon.ts` `/api/horizon` (`/gateway`,
  `/gateway/log`, `/gateway/profile`, `/anthropic-profile`).
- **A decisão de roteamento real mora fora do HoreRoute:**
  `server/src/services/router.ts` (3.074 linhas), `lib/fallback-loop.ts`
  (2.557), `services/scoring.ts`, `routing-decision.ts`, `routing-tiers.ts`,
  `decision.ts` (1.300), `services/fusion.ts` (1.371), `routes/fallback.ts`
  (855), `lib/request-log.ts`.
- **Alvo:** centro único de estratégia e orquestração: fallback, pressão
  (carga/cooldown), seleção, limites, retry, circuit breaker, failover,
  balanceamento, Fusion, delegação de capacidades, roteamento local,
  custo/latência/qualidade, telemetria e **explicação legível da decisão**;
  aba **Terminal** com logs em tempo real (hoje `routes/logs.ts` é só
  `GET /` e `POST /clear`, sem stream).
- **Migração:** gradual, com testes de caracterização antes de mover linhas
  (ver ADR 0004).

### 4.5 HoreLLM — inferência local ⬜/🔶
- **Hoje:** `routes/ollama.ts` (658 linhas) é **emulação do servidor como se
  fosse Ollama** (endpoints `/api/tags`, `/api/chat`, `/api/embed`…), ou seja,
  o inverso do alvo; o slot `HoreOLLAMA` aponta para `gemma4:12b`.
- **Alvo:** camada/estratégia de inferência local hospedada no computador do
  usuário, agnóstica de runtime (adaptador comum: Ollama, llama.cpp server,
  LM Studio, OpenAI-compatible local) + HoreSSH/HoreWOL para acesso remoto.
  **Ollama passa a ser apenas HoreOLLAMA (o backend atual do HoreBox)**, não
  o nome universal da estratégia. Ver ADR 0005.

### 4.6 HoreAPI — credenciais e provedores ✅
- Aba `HoreAPI` = `nav.keys` → `/keys` (`KeysPage.tsx`, `components/keys/*`),
  server `routes/keys.ts`, `routes/settings.ts` (api-key), `providers/*`.
- **Alvo:** credenciais, provedores, endpoints e integrações de API, sem
  duplicar o catálogo de modelos (que é HoreMODELS).

### 4.7 HoreANALYSIS — análise e diagnóstico 🔶
- Hoje `AnalyticsPage` é a tab `analytics` de HoreBRIDGES
  (`/horebridges?tab=analytics`), `nav.analytics = HoreAnalysis`.
- **Alvo:** aba independente com análise de provedores remotos e modelo local
  ativo, metodologia, amostra, timestamp, limitações (Fase 7).

### 4.8 HorePLAYGROUND — experimentação 🔶
- Hoje `PlaygroundPage` em `/models/chat/playground` (dentro de `/models`),
  `nav.playground = HorePlayground`.
- **Alvo:** aba independente (não subordinada ao catálogo nem escondida em
  configuração), usando o catálogo do HoreMODELS e o roteamento do HoreROUTE,
  diferenciando execução direta de orquestrada (Fase 7).

### 4.9 HoreSCALE — conectividade remota ✅
- `HoreScalePage` (`/horescale`, tabs overview/remote) +
  `services/horizon-tailscale.ts` + `components/hore-scale-remote.tsx`;
  `GET /api/horizon/tailscale`.
- **Alvo:** conectividade e acesso remoto (Tailscale/LAN), com segurança.

### 4.10 HoreCONFIG — preferências transversais ✅
- `HoreConfigPage` (`/horeconfig`, tabs general/ota/memory/remote;
  `SettingsSections` reutilizado; `UpdatesDialog` inline).
- **Alvo:** preferências gerais e configurações transversais — **não** depósito
  de estratégias de roteamento.

### 4.11 HoreOTA — atualização 🔶
- `desktop/src/updater.ts` (electron-updater, `github` provider
  Horevicht/HORIZON; `autoDownload=false`; `autoInstallOnAppQuit` só fora do
  macOS), `manual-update-mac.ts` (fallback `ditto` após quit),
  `after-pack.js` (ad-hoc sign no macOS), `electron-builder.yml`.
- Publicado: só assets **macOS arm64**. Feed `latest-mac.yml` anônimo OK
  (repo público). Comentário em `updater.ts:142` diz "private" — desatualizado.
- **Alvo:** matriz de plataformas, download/checksum, assinatura, rollback,
  backup (Fase 8). O fluxo atual é preservado até lá.

### 4.12 HoreMemoryCard — backup/restauração ✅
- `HoreMemoryCardPage` (tab `memory` de HoreConfig) +
  `services/horizon-memory-card.ts` + `bridge/memory-card.py` +
  `routes/horizon.ts` (`/memory-card/export|inspect|import`).

### 4.13 HoreWOL / HoreSSH — acordar e acessar ⚠️
- `HoreWOL` implementado; o wake do HoreBox **não foi confirmado em hardware**
  (nenhum magic packet gerou wake no relatório anterior; ver `c7261672`).
  `HoreSSH` está no alvo de nomenclatura e no prompt mestre, com documentação a
  generalizar (Fase 6).

## 5. Onde cada política de roteamento mora hoje

| Política | Onde (arquivo) | Módulo hoje | Alvo |
|---|---|---|---|
| Cadeia de fallback / prioridade | `services/router.ts`, `routes/fallback.ts`, `lib/fallback-loop.ts` | "Models"/fallback | HoreROUTE |
| Penalidade por 429 / pressão | `router.ts` (`PENALTY_PER_429`, penalties), `lib/fallback-loop.ts` | — | HoreROUTE |
| Cooldown / cooldown probe | `services/ratelimit.ts` (`setCooldown`, `getCooldownDecisionForLimit`, `capCooldownMs`) | — | HoreROUTE |
| Retry / time budget | `lib/fallback-loop.ts` (`FALLBACK_TIME_BUDGET_MS` 45 s, `ATTEMPT_SILENT_MS` 60 s) | — | HoreROUTE |
| Seleção / scoring | `services/scoring.ts`, `router.ts` (`getRoutingStrategy`, bandit/priority) | FallbackPage `/routing` | HoreROUTE |
| Limites de tokens/contexto | `router.ts` (`routingReserveTokens`, `OUTPUT_RESERVE_CAP`) | — | HoreROUTE |
| Fusion (painel + juiz) | `services/fusion.ts` (k=4 padrão, k≤8, quórum 2, budgets/judge) | `/models/fusion` | HoreROUTE |
| Delegação de capacidades | **não existe** | — | HoreROUTE (novo) |
| Capacidades de modelos | `lib/model-capabilities.ts` + `declarative-config.ts` | `/models` | HoreMODELS |
| Telemetria/logs | `lib/request-log.ts`, `routes/logs.ts` (GET/POST clear) | `/logs` | HoreROUTE Terminal + HoreAnalysis |
| Estratégia no HoreRoute UI | `components/routing-strategy.tsx`, `HoreRoutePage` | HoreRoute | HoreROUTE |

## 6. Solução de problemas conhecidos (Fase 0)

- **Fallback insistindo em um provedor lotado** (ex.: DeepSeek AMD) — o
  comportamento atual de cooldown/penalty é investigado na Fase 4; ver o
  backlog em `docs/HOREROUTE-ORCHESTRATION.md` (a criar).
- **Busca global** (`CommandPalette`) é Cmd/Ctrl+K, sem normalização de
  acentos, sem resultados ao vivo com sugestão separada, com dois destinos
  quebrados (`/premium`, `?tab=route`) — Fase 2.
- **i18n** 61 locales, pt-BR com 238/1260 strings longas idênticas ao inglês;
  desktop nativo só tem 6 locales — Fase 2.

## 7. Decisões pendentes do dono (não tomadas nesta fatia)

1. O destino das pastas de terceiros (`horbrain/`, `horedot/`, `pet/`, `horeclaude/`, `horeweb/`).
2. Licenças PolyForm × MIT × Apache-2.0/GPL-3 — auditoria antes de mudar.
3. Poda das 59 traduções e revisão do pt-BR.
4. OTA macOS (adhoc + instalador manual com backup/rollback) ou Developer ID.
5. Manter `com.horebridges.desktop` / nomes técnicos por compatibilidade de dados.
