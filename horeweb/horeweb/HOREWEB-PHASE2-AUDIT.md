# HoreWEB — PHASE 2: ARCHITECTURE, IDENTITY & REAL-TIME DESKTOP SYNCHRONIZATION
**Data:** 30/12/2026 · **Natureza:** investigação técnica + padronização documental · **Implementação:** NÃO autorizada
**Nomenclatura:** HoreCORE (backend, antes HoreClaudeCore) · HoreWEB (frontend, antes horeclaude-ui) · Claude Desktop. Ver `HORECORE-NAMING.md`.
**Método:** somente leitura — strings/pclntab do binário, SPA embutido extraído, testes HTTP contra o HoreCORE em `100.118.102.1:18766`, arquivos de config. Nada modificado; sem novas rotas/proxy/WebSocket.

---

## 1. Arquitetura atual

```
┌─────────────────┐        Accessibility (AXUIElement) + ScreenCaptureKit        ┌─────────────┐
│  Claude Desktop │◀──────────────────────────────────────────────────────────────│  HoreCORE   │
│  (app original) │─────────── estado visível da janela (texto, botões) ─────────▶│ (Go, v0.13) │
└─────────────────┘                                                               └──────┬──────┘
                                                                                         │ HTTP/JSON
                                                                                   ┌─────▼──────┐
                                                                                   │ SpA embutido│
                                                                                   │ (servido em /│
                                                                                   │ 100.x:18766)│
                                                                                   └─────┬──────┘
                                                                                         │ Tailscale
                                                                                   ┌─────▼──────┐
                                                                                   │   iPhone    │
                                                                                   │ (Safari/PWA)│
                                                                                   └────────────┘
```

- **HoreCORE** = servidor HTTP single-binary Go, bind exclusivo no IPv4 Tailscale (`100.64.0.0/10`, `utun*`). Serve: (a) o SPA PWA embutido em `/`; (b) API JSON; (c) captura JPEG da janela do Claude; (d) leitura/escrita na UI do Claude via `HoreClaudeKit.dylib` (AX + ScreenCaptureKit).
- **Estado real:** HoreCORE ve o Claude Desktop pela janela (não por API/DB). "Conversas" = a árvore AX da janela do Claude; o texto é lido e classificado em mensagens.
- **HoreWEB** (intenção): frontend independente com UX Claude-Desktop-like para o iPhone.

## 2. Arquitetura pretendida

HoreWEB como **segunda interface para o mesmo ambiente de conversação** do Claude Desktop:
```
Claude Desktop ⇄(AX/ScreenCapture)⇄ HoreCORE ⇄(API HTTP)⇄ [spa HoreCORE | HoreWEB]
```
O HoreCORE continua backend central. HoreWEB deve refletir o estado lido do Claude Desktop (mesmas conversas), e enviar mensagens que cheguem à mesma sessão no Claude Desktop.

## 3. Diagrama de comunicação Desktop → HoreCORE → HoreWEB

```
Claude Desktop                         HoreCORE                                    HoreWEB
  │  janela (AX tree + pixels)            │                                           │
  │◀─────── HoreClaudeKit (access:) ──────│                                           │
  │──────── AX: título, texto, botões ───▶│ /list      → rows (n,title,brief,count…)  │
  │◀─ AXUIElement set/press (direct) ─────│ /chat/{n}  → [{role, body}]               │
  │◀─ pbcopy+⌘V (paste) ──────────────────│ /send      → dispatches to Claude        │
  │◀─ ScreenCaptureKit ───────────────────│ /frame     → {image(jpeg b64),frame,view} │
  │                                       │◀────── fetch (X-HC-Session, X-HoreClaude:2)│
  │                                       │                                           │
```
**Somente-leitura:** a HoreCORE não acessa modelos/ferramentas/raciocínio do Claude Desktop — só a UI (AX) e pixels.

## 4. Mapeamento do protocolo (evidência: SPA embutido extraído + binário + probes)

| Endpoint | Método | Corpo / resposta | Papel |
|---|---|---|---|
| `/` (e `/index.html`) | GET | HTML do SPA (injetado `NONCE`+`enabled=true`) | interface |
| `/site.webmanifest`, `/apple-touch-icon.png` | GET | estáticos | PWA |
| `/list` | GET (POST tbm aceito) | → `rows[]` com `n`, `title`, `brief`, `count`, `revision`, `updated`, `link`, `record` | lista conversas da janela do Claude |
| `/chat/{n}` | GET | → `[{role, body, …}]` | mensagens da conversa `n` (texto extraído do AX) |
| `/pair` | POST (pré-auth) | `{key, code}` | inicia pareamento pelo código no Mac |
| `/check` | POST | `{key}` → `{state: waiting\|approved\|denied, ticket?}` | poll do pareamento → ticket |
| `/logout` | POST | encerra sessão | revoga ticket |
| `/new` | POST | nova conversa | abre nova sessão no Claude |
| `/open` | POST | `{n, record}` | abre conversa existente no Claude |
| `/send` | POST | `{text, n, record, method, frame}` + `review`, `files` | envia ao Claude (humano-no-loop) |
| `/frame` | POST/GET | → `{image: data-url JPEG, frame, view}` | screenshot da janela (poll ~3 s) |
| `/write` | POST | `{text, method: direct\|paste}` → `{verified}` | insere texto |
| `/tap`, `/scroll`, `/activate`, `/projects`, `/plugins` | POST (via `api('/'+cmd)`) | — | controle da janela / navegação |

**Headers:** `X-HoreClaude: 2`, `Content-Type: application/json`, `X-HC-Session: <ticket>` (mesmos no cliente). `credentials:'omit'`, `redirect:'error'`.
**Auth:** ticket opaco `crypto/rand`, validado com `subtle.ConstantTimeCompare`; TTL "até 30 dias" por navegador; limite 10 navegadores; armazenado como hash em `sessions.json` (2 entradas ativas).

### Streaming / tempo real
- **NÃO existe SSE nem WebSocket** (0 hits dos termos exatos `event-stream`/`websocket`/`eventsource` no binário e no SPA; "stream" no SPA é só `scrollTop` do #stream; "upgrade" tem 14 hits no binário, todos do stdlib `net/http` http2 — não são SSE/WS de aplicação).
- **Mecanismo real = polling do cliente** sobre HTTP/JSON:
  - `/list` e `/chat/{n}`: intervalo `pollLater()` = **1100 ms** (waiting), **2300 ms** (conversa selecionada), **5200 ms** (ocioso);
  - `/frame`: **3000 ms** (janela ao vivo; `schedule(delay=3000)`).
- Não há eventos de início/fim de geração, mensagens parciais nem cancelamento no protocolo. **Deduplicação: não existe no servidor**; o cliente faz mitigação best-effort por linha (`stamp = n|count|revision`, `lastStamp`) e uma janela "waiting" que compara o texto enviado com a 1ª linha das novas mensagens — não é garantia de dedupe por conteúdo (o SPA não tem `seen/uniq/dedup`).

### Persistência
- O HoreCORE **não tem banco próprio de conversas**: lê o estado da janela do Claude via AX. `sessions.json` guarda tickets (hash→TTL); `mac.json` config; `active.json` instância/PID.
- **Relação com as sessões do Claude Desktop:** as "conversas" são as da UI do Claude — mesmo ambiente; a HoreCORE só enxerga a janela em primeiro plano/AX.

## 5. Análise de sincronização em tempo real

| Cenário | Suporte atual | Limitação |
|---|---|---|
| **A — Desktop → Web** | ✅ via polling `/list`+`/chat` (1.1–5.2 s) e `/frame` (3 s) | latência de até ~5 s (ocioso); "tempo real" = polling, não eventos |
| **B — Web → Desktop** | ✅ `/send` escreve na janela do Claude (direct/paste/files) | exige janela do Claude acessível; humano-no-loop (review/staged/manual) |
| **C — Geração simultânea** | parcial: ver estado via polling | sem streaming de tokens, sem eventos de início/fim, sem cancelamento; mensagens parciais só aparecem se o AX mudar; reconexão = novo poll; duplicata: cliente compara `n|count|revision` (stamp) — mitigação best-effort, não garantia do servidor; consistência do histórico depende do AX |
| **D — Recursos do ambiente** | modelos/roteamento/ferramentas/raciocínio/anexos **não** são expostos pelo protocolo | o HoreCORE vê só a UI; anexos vão pelo `/send` (campo `files`, método `files`/`paste`) e texto via `/write`; integrações do Claude não acessíveis |

**Veredito:** o HoreCORE **não possui** os recursos de sincronização em tempo real (SSE/WS/eventos); tem polling + AX. Lacunas arquiteturais abaixo.

## 6. Análise de identidade e proxy

**Gate de identidade (evidência):**
- O HoreCORE rejeita (HTTP **403**, body `{"error":"Este aparelho não apareceu na mesma conta do Tailscale do Mac."}`) **toda requisição cuja origem não seja um peer Tailscale da mesma conta** — verificado em `/`, `/list`, `/pair` (pré-auth!).
- O IP de origem vem do `RemoteAddr` (net/http `conn.RemoteAddr`, presente no binário); há `UserID` no binário (comparação com o próprio) e símbolos `main.identify`, `main.peerMap`, `main.isTail`, `main.identity`, `main.authorize`, `main.acceptable`.
- **Por que o Mac recebe 403:** conexão local para `100.118.102.1` sai com source `100.118.102.1` (self; confirmado: `socket.getsockname()`). **Hipótese consistente com a evidência** (não observada diretamente): o gate procura o IP de origem na lista de *peers* (chaves `Peer`/`TailscaleIPs`/`UserID` e símbolos `main.identify`/`peerMap` presentes no binário); o self não aparece como peer → "não apareceu na mesma conta" → 403.
- O iPhone (`100.109.133.39`) é peer com o mesmo `UserID 2280300176573609` → passa (prova: vídeo do iPhone).
- **X-Forwarded-For / X-Real-IP:** ignorados — testado e continuou 403. (Há 1 ocorrência literal de `x-forwarded-for` no binário, em contexto do stdlib; não há `httputil`/`ReverseProxy` no binário.)
- **CORS:** o HoreCORE **não envia** nenhum header `access-control-*`; preflight OPTIONS → 403. Cross-origin do Safari é bloqueado.
- **Tickets encaminhados por proxy:** técnica e conceitualmente sim (são opacos), mas o gate de IP mata o proxy antes do ticket.
- **Mecanismo oficial para autorizar proxies:** **não existe** (0 hits de funnel/relay; "proxy" só stdlib). Nenhuma rota/opção no binário para registrar proxy.

**Por que NÃO é só CORS:** mesmo com CORS o gate 403 barra; e mesmo sem gate, o HoreCORE só escuta em 100.118.102.1 (não loopback).

## 7. Comparação das alternativas

| Alternativa | Como | Viável hoje? | Bloqueio |
|---|---|---|---|
| **A — HoreWEB servido pelo próprio iPhone** | arquivo/PWA local | ❌ | fetch cross-origin para `100.x:18766` sem CORS; e origem local ≠ peer |
| **B — Proxy em outro peer autorizado (ex. HoreBox, IP tailnet `100.67.156.66` — valor lido do `tailscale status` desta máquina em 30/12)** | peer faz proxy das chamadas | ⚠️ teoricamente | o peer precisa de acesso ao HoreCORE (ele é peer da conta → passaria o gate) e de servir o HoreWEB; mas: proxy exige código no peer + o HoreCORE não tem CORS; o Origin do browser (peer do HoreWEB) ≠ origem da conexão do proxy — o gate olha RemoteAddr do proxy (peer ok!). **É a única alternativa que o gate não bloqueia**, porém exige um novo componente (proxy) rodando no outro peer. |
| **C — Proxy no Mac** | serve.py local (já montado) | ❌ | source = 100.118.102.1 (self) → 403 |
| **D — Rota `/web` nativa no HoreCORE** | HoreCORE serve o HoreWEB em `/` ou `/web` | ❌ hoje | precisa recompilar o HoreCORE (fonte Go BLOCKED); depois seria same-origin e o gate já aceita peer → funciona |
| **E — Frontend distribuído com auth preservada e same-origin** | bundle do HoreWEB servido no mesmo origin do HoreCORE (`100.x:18766`) | ❌ hoje | o HoreCORE só serve o SPA embutido; trocar exige mudar o binário |

**Recomendação:** **D** (rota `/web` no HoreCORE, same-origin, sem mexer no gate). Alternativa temporária: **B** (proxy num peer autorizado, ex. HoreBox) — **teoricamente (⚠️, não testado)** a única que passaria no gate sem tocar no HoreCORE; adiciona um componente e superfície de rede. C é inviável (403 comprovado); A e E idem sem mudar o HoreCORE.

## 8. Lacunas técnicas (para a sincronização "tempo real")

1. Sem SSE/WebSocket → não há push de eventos (início/fim de geração, delta de tokens).
2. Sem endpoint de estado de geração (`/generating`/`/status`) nem cancelamento (`/stop`).
3. Sem versionamento/ETag de conversa (só `count`/`revision` na linha; `/chat` não tem cursor nem delta).
4. Sem WebSocket/stream de `/frame` (poll 3 s; tamanho do JPEG não medido — estimativa deve ser medida antes de citar).
5. Sem CORS / sem origem alternativa → HoreWEB externo impossível por design.
6. Gate de identidade só por peer Tailscale (self rejeitado) → bloqueia proxy local.
7. Sem API para modelos/ferramentas/raciocínio/anexos do Claude (só UI/AX).
8. Persistência de conversas = só a janela do Claude (nada no HoreCORE); estado perdido se a janela fechar/mudar.
9. Concorrência: envio e leitura disparam no mesmo timer — não há lock/ordem garantida no servidor; cliente usa `waiting`/`stamp`.

## 9. Arquitetura recomendada

```
Claude Desktop ⇄(AX/ScreenCapture)⇄ HoreCORE (backend central; gate de peer mantido)
                                          ├─ /  SPA embutido (atual)
                                          └─ /web  → HoreWEB (servido pelo próprio HoreCORE, same-origin)
                                                + opcional: /events (SSE) p/ geração, /chat?since= (delta)
```
- **HoreWEB servido pelo HoreCORE (rota `/web`)** → same-origin, ticket `X-HC-Session` como hoje, gate intacto (iPhone peer continua sendo o único que acessa).
- **Tempo real:** adicionar SSE (`GET /events`) com eventos `generation:start|delta|end`, e `/stop` para cancelar; `GET /chat/{n}?since=<revision>` para delta. Enquanto não existir: polling como hoje (já funciona a 1.1–5.2 s).
- **Sem proxy externo** (C/B deixam de ser necessários). Gate de identidade preservado — nenhuma desativação.

## 10. Etapas necessárias para implementação futura (aguardam autorização)

1. **Obter a fonte Go do HoreCORE** (BLOCKED — `PHASE2B_ETAPA1_BLOQUEIO.md`; pedido em `SOLICITACAO_GEPETO.md`, agora acrescido de: rota `/web` + SSE `/events` + `/stop` + `since=`).
2. **Rota `/web`** no HoreCORE servindo os estáticos do HoreWEB (mesmo origin, nonce/enabled injection como o SPA atual). Aceite: `GET http://100.118.102.1:18766/web` do iPhone retorna o HoreWEB.
3. **SSE `/events`** (opcional): `generation:start|delta|end`, reconexão `Last-Event-ID`. Aceite: iPhone recebe deltas durante uma resposta.
4. **Delta de histórico** `GET /chat/{n}?since=`; **`/stop`** para cancelar geração.
5. **HoreWEB consome** as rotas novas (fetch same-origin); fallback para polling.
6. **Testes** em ambiente isolado (mock do gate/proxy) antes de produção.

**Estado atual (30/12):** nenhuma dessas implementações foi feita; HoreCORE íntegro (`PID 92030`, listando em `100.118.102.1:18766`), gate funcionando (403 para non-peers), `sessions.json` com 2 tickets ativos, `mac.json` com IP atual.

---
*Somente leitura. Nada implementado. Aguarda autorização expressa para a próxima fase.*
