<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# HoreLLM — Guia de funções em linguagem humana

> Documento de referência do HoreLLM (`github.com/Horevicht/HoreLLM`).
> Gerado em 30/12/2026 a partir do código-fonte em `f102506` (idêntico ao
> upstream `horevicht/freellmapi`). Toda afirmação cita o arquivo que a
> comprova. Quando algo não foi verificado no código, está marcado como
> **não confirmado**.

## O que é o HoreLLM

Um programa que você deixa rodando na sua máquina e que empilha as "versões
gratuitas" de dezenas de serviços de inteligência artificial atrás de **uma
única porta** (`http://localhost:3001`). Você aponta seus apps (Claude Code,
Aider, Open WebUI, qualquer ferramenta que fale a linguagem da OpenAI) para
essa porta — e o HoreLLM escolhe, a cada pedido, qual serviço gratuito vai
responder, com o que sobra de limite, e troca para o próximo se um falhar.

**O diferencial do HoreLLM** (e o motivo deste documento): explicar cada
recurso em linguagem que uma pessoa comum entende, para que ela saiba se
vale a pena ativar ou não. As tooltips atuais do app são escritas para
desenvolvedores — aqui cada uma ganha uma tradução.

---

## 1. O coração: como uma resposta é escolhida

### Estratégia de roteamento

| Estratégia | O que significa na prática | Fonte |
|---|---|---|
| **Balanced** (padrão) | A escolha "que funciona bem em tudo": 50% importância em **funcionar**, 25% em **velocidade**, 25% em **inteligência**. | `server/src/services/scoring.ts:50-52, 65` |
| **Smartest** | Prioriza o modelo mais inteligente (55%), mas ainda exige que ele funcione (35%). Use quando a qualidade importa mais que a espera. | `scoring.ts:53-55` |
| **Fastest** | Prioriza velocidade (55%). Bom para chat rápido; pode cair num modelo burro. | `scoring.ts:56-57` |
| **Reliable** | Só quer que funcione (70%). É a escolha de quem quer estabilidade acima de tudo. | `scoring.ts:58-59` |
| **Priority (manual)** | Você arrasta e ordena os modelos na tela e eles são tentados nessa ordem, do topo para baixo. | `scoring.ts:36`, `client/src/i18n/locales/en.json` (`strategies.modeManualHint`) |
| **Custom** | Você mexe nos três controles (funcionar/velocidade/inteligência) e eles se equilibram para somar 100%. | `scoring.ts:31-33` |
| **Decision** | Um modelo de IA barato decide, para cada pedido, qual das quatro estratégias usar. Pinos de modelo fixo ignoram isso. | `scoring.ts:33-34`, `en.json` (`strategies.decisionSettingsHelp`) |

**Como o app decide entre dois modelos?** Ele soma os três critérios
(funcionar × velocidade × inteligência) e depois multiplica por dois
"freios de segurança": um que protege um modelo que está perto de acabar o
limite gratuito, e outro que afasta um modelo que está dando erro de
limite. O resultado final fica entre 0 e 1 — maior vai primeiro.
(`scoring.ts:8-17`, `strategies.scoreTooltip`, `strategies.guardrailsTooltip`)

**Por que às vezes o app "experimenta" um modelo novo?** Modelos sem
histórico de uso têm 10% de chance de serem tentados primeiro, para o app
aprender se eles funcionam. É o que o texto chama de *exploração*
(`strategies.exploreHint`).

**O que são "horas de pico"?** Um ajuste desligado por padrão: em um
horário que você define, 60% da importância da velocidade migra para a
confiabilidade, porque os serviços gratuitos ficam mais lentos e
instáveis nesse horário. Só afeta os modos Balanced e Smartest; Fastest e
Reliable ficam intactos. (`scoring.ts:67-103`, `strategies.peakAdjustHint`)

### Fallback (o que acontece quando o primeiro modelo falha)

- O app tenta o primeiro modelo; se ele falhar (limite estourado, erro do
  servidor, chave ruim), ele tenta o próximo da lista — **até 20 tentativas
  por padrão**, dentro de um **orçamento de 45 segundos** (`FALLBACK_MAX_ATTEMPTS=20`,
  `FALLBACK_TIME_BUDGET_MS=45000` — `.env.example:210-298`).
- Um modelo que falhou fica "de castigo" (cooldown) — os castigos crescem:
  2 min → 10 min → 1 h → 24 h. (`en.json` `strategies.cooldownCeilingHint`)
- Se **menos de 50%** dos provedores estiverem saudáveis, o app entra em
  modo degradado: para de experimentar modelos novos e só usa os que já
  provaram que funcionam. (`server/src/services/degradation.ts:50`)
- Se a resposta estava chegando e o provedor caiu no meio do streaming,
  com **"Keep partial answers"** ligado o app devolve o que já chegou em
  vez de um erro. (`en.json` `settings.keepPartialAnswersHelp`)

**Na prática:** você quase nunca vê erro. O app troca de modelo por baixo
dos panos. O que você sente é que a resposta demorou um pouco mais — e,
no fim do dia, quando os modelos bons acabam o limite, a qualidade cai
para os modelos menores. É o preço de tudo ser gratuito.

---

## 2. Provedores, chaves e modelos

### Os conceitos, sem jargão

| Termo do app | O que é, em português claro |
|---|---|
| **Provedor (platform)** | Um serviço de IA — Google, Groq, Cerebras, OpenRouter… Cada um tem uma conta, uma chave e um limite gratuito próprio. |
| **Chave (key)** | A senha que você cola para o app usar aquela conta. O app guarda as chaves criptografadas (AES-256-GCM) e só descriptografa na memória, na hora do uso. (`docs/en/architecture/00-high-level-index.md:48`) |
| **Modelo (model row)** | Um modelo específico de um provedor (ex.: "Llama 3.3 70B no Groq"). Só é usado se tiver uma chave saudável e dentro do limite. |
| **Pool key** | Vários modelos que dividem o mesmo limite (ex.: o plano gratuito do OpenRouter). Gastar um gasta o outro. |
| **Catálogo** | A lista de modelos que o app conhece, entregue por uma atualização assinada. Não é a lista do que você vai usar — é o que existe. |

### Limites (quota)

Cada provedor tem limites diferentes: **RPM** (pedidos por minuto), **RPD**
(pedidos por dia), **TPM** (palavras/tokens por minuto), **TPD** (tokens
por dia). Quando um modelo chega perto do limite, o app já começa a
desviando o tráfego para outro — antes de estourar. (`docs/en/architecture/02-quota-and-cooldown-engine.md`)

**O que você sente:** no início do dia, os melhores modelos respondem. À
medida que eles esgotam o limite diário, o app desce para modelos menores
e mais fracos. A inteligência efetiva do app **cai durante o dia** e
recupera quando os limites zeram (Google zera à meia-noite do Pacífico;
os limites por provedor zeram à meia-noite UTC). (`docs/en/architecture/00-high-level-index.md:66-67`)

### "Premium agora, grátis depois de 30 dias"

Modelos novos que chegam no catálogo ficam marcados como *premium* por 30
dias e depois viram *free*. Isso não é um bug: é a forma como o app
protege os usuários gratuitos de serem inundados com modelos recém-lançados
que podem não funcionar bem. (`server/src/providers/index.ts:116,157,577-633`)

### Provedores próprios (custom endpoints)

Você pode apontar o app para **qualquer serviço que fale a linguagem da
OpenAI** — inclusive um modelo rodando na sua própria máquina (Ollama,
LM Studio, llama.cpp). A chave é opcional para servidores locais.
(`en.json` `keys.addCustomDescription`)

### O que a tela "Keys" realmente faz

- **Adicionar chave:** você cola a chave do provedor; o app valida na hora.
  Se a validação falhar, a chave **continua salva** — você pode testar de
  novo depois. (`cli/README.md:114-120`)
- **Testar chave:** verifica se a chave ainda funciona. Se falhar, o app
  pode desativá-la automaticamente após falhas repetidas.
- **Escopo de modelos:** você pode restringir uma chave a certos modelos.
  Se marcar todos, o escopo é "limpo" e a chave passa a servir modelos
  novos automaticamente. (`keys.editModelsHint`)
- **Provedores sem teste automático:** alguns provedores não permitem
  testar a chave sem gastar limite. A chave fica marcada como "não testada"
  até a primeira resposta real — **não é sinal de erro**. (`keys.noAutoCheckHint`, `keys.noAutoCheckQuotaHint`)

---

## 3. Compressão de prompt (Settings → Compression)

**O que é?** Antes de enviar seu pedido a um provedor, o app reescreve o
texto para usar menos tokens (o que consome limite mais devagar). Código,
erros, caminhos de arquivo e números são protegidos. (`settings.compressionDescription`)

| Modo | O que muda | Fonte |
|---|---|---|
| **Off** | Nada muda. Pedido enviado intacto. | `settings.compressionModeHelp` |
| **Lossless** | Só remove duplicações e desperdício (espaços repetidos, mensagens duplicadas). | `settings.compressionModeHelp` |
| **Standard** | Também encurta saídas de ferramentas (builds, testes, instalações) e leituras de arquivo já superadas. | `settings.compressionModeHelp` |
| **Aggressive** | Condensa conversas antigas em resumo e remove o que não é relevante. | `settings.compressionModeHelp` |

**Os motores (engines)** — cada um é uma etapa de reescrita:

| Motor | O que faz | Vale a pena? |
|---|---|---|
| Dedup | Substitui um bloco já repetido por uma referência curta. | Sim, sempre seguro. |
| Whitespace cleanup | Remove espaços repetidos e mensagens duplicadas. | Sim, sempre seguro. |
| Superseded file reads | Troca uma leitura antiga de arquivo por uma nota quando o mesmo arquivo foi lido/editado depois. | Sim — economiza muito em sessões longas. |
| Tool output filter | Encurta saídas de comandos; linhas de erro e stack traces **sempre** sobrevivem. | Sim. |
| JSON tables | Converte arrays JSON longos numa tabela compacta reversível. | Sim. |
| Relevance filter | Remove frases pouco relacionadas à última mensagem quando a mensagem passa do tamanho. | Cuidado — pode remover contexto útil. |
| Older turns | Resume conversas antigas mantendo caminhos, erros e decisões. | Útil em sessões longas; pode perder nuances. |
| Token ceiling | Remove as linhas menos valiosas até caber no alvo de tokens. | Última instância. |

**⚠️ Cuidado:** "Trust project filter files" (confiar nos filtros do
projeto) está **desligado por padrão** por segurança: um repositório
malicioso poderia usar esses filtros para esconder saída do modelo.
(`settings.compressionTrustProjectFiltersHelp`) — Ative só em projetos
que você confia.

---

## 4. Ferramentas avançadas (e quando vale a pena)

### Fusion (painel de modelos)

Vários modelos respondem **em paralelo** e um "juiz" (modelo avaliador)
combina as respostas numa resposta única, geralmente melhor.
(`fusion.description`) — **Vale a pena quando:** você quer a melhor
resposta possível e não se importa com o tempo extra. **Custo:** consome
limite de vários modelos de uma vez. Ative chamando a API com `model: "fusion"`.

### Decision routing

Um modelo barato decide, para cada pedido, se vale mais a pena
velocidade, inteligência ou confiabilidade. (`strategies.decisionSettingsHelp`)
— **Vale a pena quando:** você usa o app para tarefas muito variadas.
**Custo:** gasta uma chamada extra por pedido.

### Embeddings

Transformam texto em números (vetores) para busca semântica. O app só
faz fallback **dentro da mesma família** de modelos — vetores de modelos
diferentes são incompatíveis. (`embeddings.description`)

### Busca na web

O app pode buscar na internet antes de responder, usando chaves de busca
(Tavily etc.). As chaves de busca **nunca** são usadas para chat.
(`search.keysSectionHint`)

### Cache de respostas

Se você enviar **exatamente** o mesmo pedido de novo, o app devolve a
resposta guardada sem gastar limite. Desligado por padrão. (`RESPONSE_CACHE`,
`.env.example:300-324`) — **Vale a pena quando:** você re-executa os
mesmos prompts (ex.: testes automatizados). **Não vale quando:** você quer
respostas variadas (temperaturas altas nunca são cacheadas por padrão).

### MCP server

Um servidor que deixa outros agentes (Claude Code, Codex) configurarem o
app sozinhos. Desligado por padrão em instalações novas. (`keys.mcpServerHint`)

---

## 5. O que cada página do app faz

| Página | O que faz em português |
|---|---|
| **Models** | A lista de modelos que o app pode usar, com limites e quem está saudável. Aqui você liga/desliga modelos e ajusta limites por modelo. |
| **Fallback / Chains** | As listas de modelos em ordem de tentativa, chamáveis como `auto:<nome>`. |
| **Keys** | Suas chaves de provedor e a chave única que seus apps usam para entrar. |
| **Analytics** | Volume, latência, tokens e falhas — e quanto você "economizou" versus pagar APIs. |
| **Playground** | Testa uma conversa pelo roteador e vê qual provedor respondeu. |
| **Search** | Busca na web antes de responder. |
| **Embeddings** | Modelos de vetorização. |
| **Fusion** | Painel de modelos + juiz. |
| **Decision** | O roteador que decide a estratégia por pedido. |
| **Logs** | O diário do servidor, ao vivo. |
| **Backups** | Salva e restaura os dados do roteador. |
| **Agents** | Conecta ferramentas de código (Claude Code, Aider…) ao app em um comando. |
| **Premium** | O catálogo ao vivo (modelos novos em horas, não em 30 dias). |
| **Settings** | Tema, idioma, compressão, atualizações, data no prompt. |

**Fontes:** `client/src/i18n/locales/en.json` — `*.description`, `*.pageDescription` de cada seção.

---

## 6. O que NÃO é suportado (e o que é arriscado)

- **Multiusuário / cobrança:** o app é de uso pessoal, para uma pessoa.
  Não exponha para a internet. (`docs/en/architecture/00-high-level-index.md:54-60`)
- **Sem SLA:** nada garante disponibilidade. Se você precisa de garantia,
  use provedor pago com contrato.
- **Termos de serviço:** alguns provedores têm restrições ao uso via
  proxy — Google Gemini e NVIDIA NIM são ⚠️ (uso "profissional", não
  "consumidor" / "avaliação apenas"); Cohere é ❌ (proíbe uso pessoal).
  (`docs/en/architecture/00-high-level-index.md:76-94`)

---

## 7. O que falta verificar (honestidade do censo)

- **Estratégia `decision`**: confirmado que escolhe entre os quatro
  presets e que **precisa de uma chave do Cloudflare ou OpenRouter**
  (`en.json:408`, `strategies.decisionBlurb`), mas o modelo de decisão
  padrão e o custo exato de tokens por pedido **não foram verificados**
  no código.
- **CoolDown ladder**: o texto de UI (`en.json:353`,
  `strategies.cooldownCeilingHint`) confirma a escada 2 min → 10 min →
  1 h → 24 h, que erros de falta de crédito sempre pausam por 1 dia e que
  os tempos de retry declarados pelo provedor nunca são encurtados.
  A fonte autoritativa em código é `server/src/services/ratelimit.ts`
  (confirma o piso de 120 segundos), mas a escada completa não foi lida
  integralmente.
- **Chaves de provedor**: contagem exata de plataformas em
  `shared/types.ts` não foi contada — o README afirma "87 free LLM
  providers" e "1,313 free model endpoints", mas isso é marketing do
  upstream, não contagem verificada.
- **Premium / catálogo ao vivo**: a descrição do feed e o gate de 30 dias
  foram confirmados por comentários em `server/src/providers/index.ts` e
  pela página Premium; o mecanismo de assinatura do feed não foi auditado.
- **pt-BR**: existe tradução (`client/src/i18n/locales/pt-BR.json`), mas
  é uma tradução literal do inglês técnico — **e blocos inteiros estão
  ainda em inglês**: todo o bloco `strategies.decision*`
  (`pt-BR.json:407-421`), `providerMomentAttribution` (`pt-BR.json:405-406`)
  e `models.aliasMergeHint` (`pt-BR.json:312`). São justamente os recursos
  mais novos — o pior ponto para um fork em pt-BR. A camada humana que o
  HoreLLM quer é **nova**, não uma tradução.

---

## 9. A camada de ajuda de verdade (o que o HoreLLM muda na UI)

Achados verificados no código do cliente (`client/src`):

1. **Não existe glossário na UI.** O `GLOSSARY.md` da raiz (122 linhas) e
   `docs/en/glossary/01-glossary.md` (12 linhas) são voltados a
   desenvolvedores — cheios de caminhos de arquivo e nomes de função. O
   usuário comum nunca os vê. O HoreLLM precisaria criar essa camada do zero.
2. **A ajuda já existe — mas explica o mecanismo, não a decisão.** São
   ~130 chaves `*Hint` / `*Help` / `*Tooltip` / `*Blurb` em
   `client/src/i18n/locales/en.json` (1.528 chaves no total). O problema
   não é falta de texto; é que a maioria descreve *como funciona* em vez
   de responder *"vale a pena ativar?"*.
3. **O tooltip tem largura fixa de ~224px** (`client/src/components/tooltip.tsx:8`,
   `w-56`). Texto longo vira parede de texto.
4. **Três mecanismos diferentes para a mesma ideia**: o botão `(i)` →
   `Tooltip` em `settings-dialog.tsx:35` (usado em apenas 11 linhas de
   Settings), texto pequeno visível nas páginas, e `title=` nativo do
   navegador. Inconsistência de UX — e os `title=` e o hover-only do
   tooltip não são acessíveis por teclado da mesma forma.
5. **Termos do glossário sem nenhuma explicação na UI**: degraded mode,
   tombstone/retirement, hard gate vs steering, in-flight leases,
   provider-wide pools, tool-call rescue, Thompson-sampling bandit. Não há
   nenhuma chave de ajuda que os cubra.
6. **Os piores exemplos, com reescrita sugerida** (fontes: `en.json`):

| Chave | Hoje (inglês técnico) | Reescrita humana (pt-BR) |
|---|---|---|
| `strategies.guardrailsTooltip` (en.json:383) | "Always-on guardrails: free-quota headroom × live rate-limit penalty. Below 1.0 means the model is being held back." | "Segurança automática: quando um modelo está perto do limite gratuito, o sistema já reduz a chance de usá-lo, para não esgotar a cota. Valor abaixo de 1,0 = esse modelo está sendo evitado por precaução. Você não precisa mexer nisso." |
| `strategies.scoreTooltip` (en.json:384) | "Final routing score = weighted average of the three axes, multiplied by the guardrails. Higher routes first." | "Nota de cada modelo, de 0 a 100. Quanto maior, mais o sistema o escolhe. A nota mistura velocidade, confiabilidade e inteligência (conforme a estratégia) e é reduzida quando a cota está acabando." |
| `strategies.exploreHint` (en.json:346) | "Give models with no reliability or speed data a 10% chance to go first so they build a track record…" | "Liga um teste automático: modelos novos ganham 10% de chance de responder primeiro para o sistema aprender se são bons. Custo: uma em cada dez requisições pode cair num modelo ainda não testado. Recomendado: desligado para uso diário." |
| `strategies.peakAdjustHint` (en.json:367) | "Off by default. Inside the window below, move 60% of the speed weight onto reliability…" | "Horários de pico: os servidores gratuitos ficam lentos e falham mais. Ligado, o sistema prioriza modelos que 'funcionam' em vez dos mais rápidos. Ative se você usa muito nos horários de pico." |
| `strategies.decisionBlurb` (en.json:408) — **em inglês no pt-BR** | "A decision model reads each request and picks Smartest, Fastest, Balanced or Most reliable for it…" | "Um modelo 'juiz' lê sua pergunta e escolhe a melhor estratégia para ela. Se ele não souber, vai para o modo Equilibrado. Precisa de uma chave gratuita do Cloudflare ou OpenRouter." |
| `models.sizeLabelHint` (en.json:260) | "Frontier/Large/Medium/Small set the intelligence axis: a higher tier always beats a lower one…" | "Define o nível de inteligência do modelo (Fronteira/Grande/Médio/Pequeno). Um nível maior sempre ganha neste critério — mas é só um dos três critérios; um modelo rápido e confiável ainda pode ser escolhido." |
| `premium.snapshotDescription` (en.json:1237) | "Free tier: the catalog refreshes from a monthly snapshot… Premium switches this to the live feed, updated every 2-3 days." | "Versão grátis: o catálogo de modelos atualiza uma vez por mês. Premium recebe modelos novos em 2–3 dias. Os modelos ficam liberados para todos 30 dias depois." |
| `fusion.description` (en.json:1192) | "A panel of models answers in parallel, then a judge synthesizes one stronger answer…" | "Vários modelos respondem a mesma pergunta ao mesmo tempo e um 'juiz' junta as respostas em uma só, geralmente melhor que qualquer uma sozinha. Custa mais cota e demora mais. Ideal para perguntas difíceis." |
| `keys.noAutoCheckHint` (en.json:672) | "This provider doesn't allow automated key checks…" | "Este provedor não permite testar a chave sem gastar cota, então ela aparece como 'não verificada' até a primeira resposta real. Não é problema: a chave está ok." |

**Recomendação arquitetural**: em vez de mais tooltips de 224px, o HoreLLM
deveria ter uma camada de "ajuda que ajuda a decidir": cada controle ganha
**o que é / o que muda para você / vale a pena?** — e o modo "Emergency"
(degraded mode) merecia um banner visível, porque hoje o usuário só
percebe "tudo ficou lento" sem explicação.

---

## 8. Próximos passos propostos para o HoreLLM

1. **Camada de explicação em pt-BR** (o diferencial): reescrever as
   tooltips `*Help` e `*Hint` do locale pt-BR a partir deste guia —
   começando por Settings, Strategies, Models e Keys.
2. **Design próprio**: nova identidade visual do dashboard (a camada
   `client/src/components/` e o tema).
3. **Melhorias próprias**: só depois de decidir qual dor resolver de fato
   (ex.: o gate de 30 dias, a degradação de qualidade ao longo do dia).
4. **Documentação no repo**: este guia deve virar `docs/` no repositório
   HoreLLM, em pt-BR, mantido junto com o código.
