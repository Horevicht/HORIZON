<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# ADR 0001 — Estratégia de fork: preserving upstream

**Status:** aceito · **Data:** 2026-12-30

## Contexto

O HoreLLM nasce de um fork do FreeLLMAPI (`horevicht/freellmapi`) com o
objetivo de ser "igual, porém melhor": mesma infraestrutura, identidade
própria, documentação em pt-BR e explicações em linguagem humana.

## Decisão

1. **Preservar a infraestrutura do upstream.** Roteador, scoring, fallback,
   cotas, compressão, Fusion, Decision, embeddings, busca, cache, MCP,
   analytics, logs, backups e agents permanecem como estão. A auditoria
   (`docs/pt-BR/auditoria-upstream.md`) classificou essas áreas como
   **A** (implementadas e testadas) — reimplementá-las seria destruir o que
   já funciona.
2. **Separar customizações de herança.** O que é do HoreLLM está isolado:
   - locale pt-BR reescrito (`scripts/horellm-ptbr-help.py` reproduzível);
   - strings de marca (título, wordmarks, "Quit");
   - banner de modo degradado (`client/src/components/degraded-mode-banner.tsx`);
   - documentação própria em `docs/pt-BR/`.
3. **Rastreabilidade do upstream.** Remote `upstream` configurado; o README
   original preservado em `docs/upstream/README.en.md`.
4. **Não alterar pesos de scoring sem teste comparativo.** O roteador é área
   A; qualquer mudança de comportamento exige evidência.

## Consequências

- Atualizações do upstream podem ser mescladas sem conflito estrutural.
- O aviso EXPERIMENTAL do README permanece enquanto o projeto não tiver
  release estável.
- Mudanças de comportamento do roteador ficam bloqueadas até haver testes
  comparativos que as justifiquem.
