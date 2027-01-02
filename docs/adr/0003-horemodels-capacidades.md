# ADR 0003 — HoreMODELS como fonte de verdade de modelos, provedores e capacidades

**Status:** proposta (aceita para planejamento; implementação na Fase 3) · **Data:** 2027-01-01

## Contexto

Hoje o catálogo de modelos e a noção de "o que o modelo sabe fazer" estão
espalhados:

- `app/client/src/pages/FallbackPage.tsx` (+ `/models/*`) e
  `app/server/src/routes/models.ts`, `app/server/src/services/model-*.ts`.
- Um catálogo assinado (`services/catalog-sync.ts`, base
  `https://api.freellmapi.co`).
- `app/server/src/lib/model-capabilities.ts`: tabela de famílias documentadas
  (regex + URL de fonte) e a regra "campo nulo/ausente = desconhecido".
- `app/server/src/services/declarative-config.ts`: aceita
  `supportsVision`/`supportsTools` **booleanos escritos pelo usuário** sem
  proveniência.
- O nome de UX desse conjunto é "HoreLLM" (`nav.models = HoreLLM`), colidindo
  com a estratégia de inferência local.

Não há hoje: nível de confiança, data de verificação, distinção
"fabricante × provedor × endpoint × teste", nem `provider-dependent`.

## Decisão

1. **HoreMODELS** é o módulo dono do inventário declarativo: modelo,
   provedor/fabricante, id exato, endpoint/modalidade, credencial associada
   (sem segredo), parâmetros, contexto máximo × configurado, limites,
   multimodalidade, tools/function calling, streaming, structured output,
   raciocínio, embeddings, busca, status de validação e data/fonte.
2. **HoreMODELS descreve; HoreROUTE decide.** Capacidade é dado; política de
   uso é do HoreROUTE (ADR 0004).
3. **Capacidades com proveniência e confiança**, em camadas:
   1. fabricante oficial (documentação/catálogo);
   2. provedor oficial (quem hospeda/expõe);
   3. descoberta via API (metadados do endpoint);
   4. teste empírico do HORIZON;
   5. override manual explícito e visível, **sem apagar** o dado oficial.
   Cada capacidade carrega `supported | unsupported | unknown | provider-dependent`,
   fonte, data da última verificação, provedor/variante exata, observações e
   nível de confiança.
4. **Não confundir "modelo suporta" com "endpoint atual oferece".** A UI mostra
   oficial × efetivo, explica por que uma capacidade está indisponível e
   apresenta capacidade composta/orquestrada (delegação pelo HoreROUTE) como
   **capacidade orquestrada**, nunca como nativa.
5. **Migração** das configurações existentes: `declarative-config` continua
   aceito como override (camada 5) marcado com origem "usuário/config
   declarativo"; os booleanos atuais não são apagados, só reclassificados.

## Consequências

- `lib/model-capabilities.ts` vira o *seed* da camada 1 (já tem regex + fonte).
- `declarative-config.ts` precisa de um campo de proveniência e o schema de
  capacidades precisa de versão.
- Testes de caracterização antes de mexer: o comportamento do roteador que lê
  `supportsVision`/`supportsTools` não muda nesta fase.
- A aba atual `nav.models = HoreLLM` passa a exibir "HoreMODELS".

## Alternativas rejeitadas

- **Manter capacidades como flags do usuário** — permite configurar privilégio
  que o modelo não tem (rejeitado pelo requisito 4.4).
- **Mover tudo para o HoreROUTE** — mistura dado (o que existe) com política
  (como usar).

## Referências

- `app/server/src/lib/model-capabilities.ts`
- `app/server/src/services/declarative-config.ts:32-45`
- `app/client/src/pages/FallbackPage.tsx`, `ModelDetailPage.tsx`
- `docs/ARCHITECTURE.md` §4.3 e §5
