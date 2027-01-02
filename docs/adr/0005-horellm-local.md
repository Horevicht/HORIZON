# ADR 0005 — HoreLLM como estratégia de inferência local, independente do Ollama

**Status:** proposta (aceita para planejamento; implementação na Fase 6) · **Data:** 2027-01-01

## Contexto

- Hoje "HoreLLM" é o nome da aba de catálogo de modelos (`nav.models`), que
  passa a ser **HoreMODELS** (ADR 0003).
- `app/server/src/routes/ollama.ts` (658 linhas) **emula o HORIZON como se
  fosse um Ollama** (expõe `/api/tags`, `/api/chat`, `/api/embed`…) para
  clientes externos — é o sentido oposto de "hospedar inferência local".
- O slot `HoreOLLAMA` em `HoreBridgesPage.tsx` aponta para `gemma4:12b`.
- O HoreBox é o desktop do usuário onde o Ollama roda; a estratégia remota
  depende de SSH/Tailscale/WOL (HoreWOL implementado, wake não confirmado em
  hardware; ver `c7261672`).
- O prompt mestre exige que o HORIZON não dependa do Ollama como única
  implementação.

## Decisão

1. **HoreLLM** = camada/estratégia de inferência local hospedada no computador
   do usuário, **independente do programa escolhido**. O usuário escolhe o
   runtime: Ollama, llama.cpp server, LM Studio, OpenAI-compatible local ou
   outro validado.
2. **HoreOLLAMA** = apenas o backend/adaptador atual (o runtime no HoreBox),
   não o nome universal da estratégia.
3. **Arquitetura:** adaptador comum para runtimes locais (descoberta e health
   check, catálogo de modelos locais, detecção de capacidades/limites,
   endpoint, autenticação, proteção de rede, roteamento pelo HoreROUTE,
   observabilidade, disponibilidade, docs por runtime). O protocolo
   OpenAI-compatible é uma opção, **não** prova de compatibilidade total.
4. **Preservar** o que existe hoje (o slot `HoreOLLAMA`, o `ollama.ts` que
   emula Ollama para terceiros) — não quebrar a operação atual do HoreBox.
5. **HoreSSH / HoreWOL**: generalizar docs/config (requisitos de sistema/rede,
   diagnóstico explícito, não abrir serviços locais para a internet sem
   proteção). Distinguir acordar máquina (WOL), conectividade (SSH/Tailscale)
   e acessar a API do runtime. Não presumir que WOL funciona em toda
   placa/BIOS/switch.

## Consequências

- Nomes: `nav.models` sai de "HoreLLM" para "HoreMODELS"; uma nova área
  HoreLLM (runtime local) passa a existir (Fase 6), com adaptadores.
- O `routes/ollama.ts` continua; é outra função (emulação de Ollama).
- A aba `HoreBridgesPage` mantém o slot `HoreOLLAMA` como perfil de rota para
  o runtime local atual.
- Testes: adaptador Ollama preservado; runtime alternativo documentado e
  testado sem presumir compatibilidade.

## Alternativas rejeitadas

- **Atrelar HoreLLM ao Ollama** (nome, protocolo, comandos) — rejeitado pelo
  requisito 4.7.
- **Apagar `routes/ollama.ts`** — é emulação para clientes, não conflita com
  a estratégia local.

## Referências

- `app/server/src/routes/ollama.ts`, `app/server/src/providers/openai-compat.ts`
- `app/client/src/pages/HoreBridgesPage.tsx` (slot `HoreOLLAMA`)
- `bridge/HoreBridge.py` (config `HorePower` / WOL)
- `docs/ARCHITECTURE.md` §4.5, §4.13
