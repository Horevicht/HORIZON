<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# ADR 0002 — Camada de ajuda em linguagem humana (diferencial do HoreLLM)

**Status:** aceito · **Data:** 2026-12-30

## Contexto

As tooltips do FreeLLMAPI (`*Help`/`*Hint`, ~130 chaves em `en.json`) e os
rótulos são escritos para desenvolvedores: explicam o **mecanismo** ("Thompson
sampling", "headroom × rate-limit penalty"), não a **decisão** ("vale a pena
ativar?"). O usuário comum de IA não consegue decidir. Além disso, 320
strings do pt-BR permaneciam idênticas ao inglês — incluindo todo o bloco
`strategies.decision*`.

## Decisão

1. **Reescrever, não traduzir.** As chaves `*Help`/`*Hint` do pt-BR são
   reescritas em linguagem natural que responde "o que muda pra você?" e
   "quando usar?", mantendo precisão técnica. A reescrita vive em
   `scripts/horellm-ptbr-help.py` — reprodutível e auditável, não edição
   manual solta.
2. **Explain decisions, not mechanisms.** Cada texto novo segue o padrão:
   o que é → o que muda na prática → quando vale → recomendação.
3. **Preservar placeholders.** O `check:i18n` do upstream exige que
   `{placeholders}` sobrevivam à reescrita; o script respeita isso e o CI
   local valida (61 locales, 1489 chaves).
4. **Nomes técnicos não traduzíveis ficam.** `auto:fast`, `custom:<model>`,
   `x_fusion`, RPM/TPD — mantidos como estão, com explicação por perto.

## Consequências

- O diferencial do HoreLLM fica concentrado em um script versionado — fácil
  de revisar, estender e reverter.
- Textos novos de UI devem nascer neste padrão; o guia
  `docs/pt-BR/guia-funcoes.md` é a fonte conceitual.
- Próximos passos natural: painel de ajuda acessível (o tooltip atual tem
  largura fixa de 224px e não é acessível por teclado em todos os casos).
