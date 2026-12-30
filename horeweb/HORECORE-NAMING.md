# HoreCORE — Nomenclatura oficial
**Data:** 30/12/2026 · **Status:** doc oficial (não altera binários/identificadores/LaunchAgents).

## Termos oficiais

| Termo oficial | O que é | Nome anterior (histórico) | Observações |
|---|---|---|---|
| **HoreCORE** | Backend central (serviço/daemon) | `HoreClaudeCore` | Nome usado em relatórios, arquitetura, diagramas, checkpoints, auditoria, specs |
| **HoreWEB** | Frontend web independente, acessível pelo iPhone via Tailscale | `horeclaude-ui` (projeto/frontend) | Site próprio, visual Claude Desktop-like, mobile-first |
| **Claude Desktop** | Aplicativo desktop original | — | Mesmo nome sempre |

## Regra de uso
- **HoreCORE** em documentos técnicos, diagramas, relatórios, checkpoints, auditorias, specs e identificação de componentes/responsabilidades.
- **HoreWEB** para o frontend.
- **Claude Desktop** para o app desktop.

## O que NÃO foi renomeado (e não deve ser)
- Binário em disco continua `HoreClaudeCore` (`/Applications/HoreClaude.app/Contents/MacOS/HoreClaudeCore`).
- Bundle `HoreClaude.app` e `CFBundleIdentifier` `local.horeclaude.assistente` idem.
- LaunchAgent `local.horeclaude.universal` (plist e label) idem.
- Identificadores internos de serviços, processos, variáveis, endpoints e protocolo (`X-HoreClaude: 2`, `X-HC-Session`, rotas `/list` etc.) idem.
- `app.asar`, `HoreClaudeKit.dylib`, `Info.plist` idem — executáveis e binários intactos.

## Auditoria de nomenclatura do workspace (30/12/2026)
Ocorrências de `HoreClaudeCore` em docs **históricos** (preservadas por regra: *não substituição textual indiscriminada em arquivos históricos*):

| Arquivo | Ocorrências | Decisão |
|---|---|---|
| `auditoria-horeclaudecore.md` | 8 | histórico — preservado (referência ao nome anterior) |
| `HORECLAUDECORE_RESILIENCE_PHASE2B.md` | 6 | histórico — preservado |
| `estudo-resiliencia-bind.md` | 4 | histórico — preservado |
| `SOLICITACAO_GEPETO.md` | 3 | histórico — preservado |
| `PHASE2B_ETAPA1_BLOQUEIO.md` | 3 | histórico — preservado |
| `PLANO_TESTES.md` | 1 | histórico — preservado |
| `horeweb/HOREWEB-ARQUITETURA.md` | 1 | histórico — preservado (feito antes da padronização) |

**Novos documentos (desta fase):** usar sempre **HoreCORE** / **HoreWEB** / **Claude Desktop**.
**Validação:** nenhuma renomeação em binário, plist, endpoint, variável ou LaunchAgent foi feita. Nenhum arquivo executável foi tocado.

## Equivalência (para leitura de docs antigos)
- `HoreClaudeCore` (em texto antigo) == **HoreCORE** (hoje).
- `horeclaude-ui` (em texto antigo) == **HoreWEB** (hoje).
- O produto inteiro chamava-se "HoreClaude"; hoje o nome do projeto é **HoreWEB** (frontend) + **HoreCORE** (backend).
