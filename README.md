# HoreBRIDGES

O app do HORIZON: roteador de LLM + bridge Anthropic + painel, num app só.
Substitui FreeLLMAPI + HoreRoute (script solto) por um único produto.

## Estrutura
- `bridge/HoreBridge.py` — o bridge Anthropic↔roteador (do HoreRoute-Slots.py), embutido.
- `bridge/memory-card.py` — exporta/importa a configuração completa ("memory card").

## Rodar
O app é o fork HoreLLM empacotado (Electron). O bridge é um subprocesso do app.
