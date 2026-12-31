# HORIZON

Infraestrutura operacional pessoal: roteamento de modelos (HoreBRIDGES.app),
bridge Anthropic, memória, web/ponte — num monorepo só.

## Estrutura
- `app/` — o aplicativo (Electron/TS: server + client + desktop), hoje o HoreBRIDGES
- `bridge/` — HoreBridge.py + memory-card.py
- `horeclaude/` — HoreRoute docs/pkg (HoreClaude)
- `horeweb/` — HoreWEB + horeclaude-supervisor + docs do HoreCORE
- `horedot/` — satélite de voz (referência)
- `pet/` — pet neural (referência)
- `horbrain/` — memória/observações (referência)
- `docs/adr/` — decisões de arquitetura

> Cada diretório mantém a história do repo de origem (git subtree).
