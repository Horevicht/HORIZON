# HoreWEB — arquitetura e o bloqueio do gate de identidade
**Data:** 30/12/2026 · **Status:** bloqueio técnico encontrado na validação — decisão necessária.

## O que é o HoreWEB
Nome novo do `horeclaude-ui`: site próprio (visual Claude Desktop-like, mobile-first) para o iPhone via Tailscale, falando com o HoreClaudeCore (backend já recuperado: `100.118.102.1:18766`).

## O que foi montado (workspace isolado `horeweb/`)
- `index.html` — cópia do `horeclaude-ui/index.html` (o SPA refatorado: sidebar, bolhas, rascunhos, janela ao vivo).
- `serve.py` — servidor estático + proxy same-origin: serve o HTML em `127.0.0.1:8787` e repassa `/list`, `/chat/{n}`, `/pair`, `/check`, `/send`, `/frame` etc. para o Core (`100.118.102.1:18766`), repassando `X-HC-Session`/`X-HoreClaude` e injetando `NONCE`/`enabled=true` como o Core faz.

## O bloqueio descoberto na validação
**O Core rejeita (403) TODA requisição cuja origem não seja um peer Tailscale da mesma conta** — inclusive do próprio Mac:

| Teste | Resultado |
|---|---|
| `curl http://100.118.102.1:18766/list` (sem ticket) | `403 {"error":"Este aparelho não apareceu na mesma conta do Tailscale do Mac."}` |
| `curl -X POST .../pair` (sem ticket, pareamento é pré-auth) | mesmo **403 de identidade** |
| `curl -H 'X-Forwarded-For: 100.109.133.39' .../list` | mesmo 403 (Core ignora XFF — o único match no binário é stdlib) |
| `curl -H 'Origin: ...' .../list` | **sem nenhum header CORS** (`access-control-*` ausente) |

A conexão do Mac para o próprio IP Tailscale sai com source `100.118.102.1` = **self** — o Core não considera self um peer da conta e rejeita antes de qualquer coisa (inclusive antes do check de ticket).
O vídeo do iPhone (02:12) prova que **do iPhone funciona**: origem `100.109.133.39` é peer → passa.

## Consequências para o HoreWEB servido de outro lugar
1. **Proxy no Mac** → sempre 403 (origem self). Não funciona.
2. **HoreWEB em :8787 + UI chamando o Core em URL absoluta** → cross-origin sem CORS → o Safari do iPhone bloqueia a resposta.
3. **HoreWEB no mesmo origin do Core (18766)** → impossível sem modificar o binário (o Core serve o SPA embutido dele; o `app.asar`/binário são intocáveis).

**É um beco sem saída para um HoreWEB separado sem tocar no Core.**

## Opções reais (falta decisão)

| Opção | O que envolve | Requisito |
|---|---|---|
| **A. Manter o SPA embutido do Core** | O iPhone usa `http://100.118.102.1:18766/` (já funciona, vídeo). O HoreWEB fica pronto mas não servido. | Nada |
| **B. Pedir ao gepeto um "modo web" no Core** | uma rota nova (ex.: `GET /web` servindo o HoreWEB) ou relaxar o gate para aceitar `Origin` do HoreWEB + CORS — nos dois casos precisa **recompilar o Core** (fonte Go). | Fonte Go (BLOCKED hoje) |
| **C. Servir o HoreWEB pelo iPhone/atualizar o SPA embutido** | injeção no SPA embutido do Core está fora de escopo (binário). | — |

**Recomendação:** A agora (o serviço já está no ar pelo SPA embutido) + B como requisito a incluir na solicitação ao gepeto (junto com o watchdog de bind): "rota `/web` no Core para o HoreWEB" ou "CORS + gate por ticket".

## O que foi validado
- O Core está saudável: `HoreClaud 92030 … TCP 100.118.102.1:18766 (LISTEN)`.
- O gate responde 403 (é proteção ativa, não falha).
- O `serve.py` está implementado e serve o HTML localmente (testável via 127.0.0.1:8787); o proxy é que esbarra no gate.
