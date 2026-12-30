# Auditoria técnica — HoreClaudeCore v0.13
**Data:** 30/12/2026 · **Natureza:** somente leitura · **Mandato:** brief do gepeto (7 perguntas)
**Restrições cumpridas:** nada modificado (app.asar, HoreClaudeCore, LaunchAgents, HoreRoute intocados; serviço não interrompido; nenhum LaunchAgent alterado). Nenhum segredo impresso (freellmapi-keys.json não lido; hashes de sessão truncados).
**Método:** 4 dimensões — análise estática do binário (REA/otool/nm/strings), forense ao vivo (ps/lsof/launchctl print/probes/log show), inventário de docs/config, busca de fonte. Fatos marcados `[PROVADO]` (evidência direta) ou `[DEDUZIDO]` (inferência plausível).

---

## 1. Qual é exatamente a função do HoreClaudeCore?

`[PROVADO]` É um **assistente de acesso remoto pessoal**: um servidor HTTP single-binary em Go (módulo `horeclaude`, v0.13, go1.26.6, arm64/darwin, CGO, **zero dependências externas** — SHA-256 `7ab7c64e…08ca97`, 13,6 MB) que:

1. **Serve uma interface web própria** (SPA PWA mobile-first pt-BR embutido no binário, servido em `/`) para um iPhone pareado;
2. **Espiona/operá o Claude Desktop** no Mac via API de Acessibilidade + captura de tela (leitura de conversas, envio de mensagens, tap/scroll, upload de arquivos);
3. **Faz o bind exclusivamente no IPv4 da Tailscale** do Mac (CGNAT `100.64.0.0/10`, interface `utun[0-9]+`) — `[DEDUZIDO]` por não haver `0.0.0.0`/`127.0.0.1` como bind nas strings e pelas mensagens de erro do túnel; porta **18766** confirmada só por `mac.json` (não está hardcoded no binário — `[DEDUZIDO]`).

`[PROVADO]` O Info.plist declara `NSAccessibilityUsageDescription` ("Permita ao iPhone pareado interagir com a janela do Claude…") e `NSScreenCaptureUsageDescription` ("Compartilhe a janela do Claude com o navegador autorizado pelo Mac"). Não é proxy de inferência nem gateway de API — é uma **ponte de UI remota** entre navegador/iPhone e o Claude Desktop.

## 2. Arquitetura e comunicação com o Claude Desktop

```
[iPhone Safari/PWA] --HTTP/JSON (Tailscale)--> [HoreClaudeCore :18766, bind 100.x]
                                                     |  cgo: main._Cfunc_hc_bridge
                                                     v
                                            [HoreClaudeKit.dylib  _hc_bridge]
                                                     |  classe ObjC HCPermissions
                                                     |   -[HCPermissions access:]  → AXUIElement* (ler/escrever janela do Claude)
                                                     |   -[HCPermissions screen:]  → ScreenCaptureKit (frames JPEG)
                                                     v
                                            [Claude Desktop]  ← pbcopy + osascript ⌘V (paste), AX set value (direct)
```

- `[PROVADO]` **Uma única ponte cgo**: o Core só chama `_Cfunc_hc_bridge` → `_hc_bridge` exportado por `HoreClaudeKit.dylib` (ligado via `@executable_path/../Frameworks/`). O dylib (460 KB) importa o set completo de `AXUIElement*` (CreateApplication, CopyAttributeValue, PerformAction, SetAttributeValue…), `CGPreflightScreenCaptureAccess`, `NSAlert` e o framework ScreenCaptureKit.
- `[PROVADO]` Atributos AX lidos no Claude: AXFocusedWindow, AXChildren, AXRole, AXSelectedText(Range), AXFocusedUIElement, AXButton, AXPress etc. — leitura da árvore da conversa e injeção de texto.
- `[PROVADO]` Injeção em 2 métodos: `paste` (pbcopy + AppleScript ⌘V) e `direct` (AX set value); `/write` retorna `verified` e a UI exige confirmação.
- `[PROVADO]` O diálogo de aprovação no Mac usa AppleScript `display dialog` embutido no Core (botões "Autorizar"/"Recusar").
- `[DEDUZIDO]` Papéis por arquivo (pclntab lista os 10 `.go`): server.go (HTTP+rotas), reader.go (leitura AX), send.go (envio), uploads.go (staging `uploads/outputs/scratch` + `<uploaded_files>`), bridge_darwin.go (cgo), bind_darwin.go (bind utun), tailscale.go (detecção/CLI), setup.go (gera o próprio LaunchAgent), private.go (armazenamento sensível), common.go. Symbols `main.*` confirmam: `serve`, `listenPrivate`, `bindTunnel`, `isTail`, `acceptable`, `authorize`, `token`, `hash`, `store`, `save`, `expireUploads`, `statusJSON`, `bootstrap`, `disable`, `stopAgent`, `launchApps`…
- `[PROVADO]` Símbolos Go stripados (nm vazio) — por isso a análise é por strings/pclntab, não por descompilação de funções.

## 3. Portas, endpoints e protocolos

- `[PROVADO]` **Protocolo:** HTTP/1.1 JSON puro. **Sem SSE, sem WebSocket, sem streaming** (grep vazio por event-stream/websocket; o "ao vivo" da janela é poll de JPEG a cada ~1,8–3 s). Headers de cliente: `X-HoreClaude: 2`, `X-HC-Session: <ticket>`, `Content-Type: application/json`; `credentials:'omit'`, timeout 18 s (88 s com arquivos).
- `[PROVADO]` **Rotas** (extraídas do SPA embutido servido pelo próprio binário — o registro no servidor é `[DEDUZIDO]`): `/` (index), `/list`, `/chat/{n}`, `/pair`, `/check`, `/logout`, `/new`, `/open`, `/send`, `/frame`, `/write`, `/tap`, `/scroll`, `/activate`, `/projects`, `/plugins` (+ estáticos `/site.webmanifest`, `/apple-touch-icon.png`).
- `[PROVADO]` **Auth/pareamento:** `POST /pair` → `{key, code}` (código exibido para comparar no Mac); `POST /check` polla `{state: waiting|approved|denied, ticket}`; aprovado → ticket vira `X-HC-Session` em tudo. Tokens `crypto/rand` + validação `subtle.ConstantTimeCompare`; TTL "até 30 dias" por navegador, limite 10 navegadores (texto de UI `[PROVADO]`; se hardcoded ou config `[DEDUZIDO]` — `HoreClaude.json` não existe em disco).
- `[PROVADO]` **Porta:** 18766 aparece só em `mac.json` (`Host:"100.102.23.16:18766"`, IP Tailscale **antigo**); o binário não contém a string "18766" — porta vem de config/runtime `[DEDUZIDO]`. Bind: `main.listenPrivate`/`main.bindTunnel` + `syscall.Bind` na interface utun validada contra `100.64.0.0/10`.
- `[PROVADO]` **Segurança HTTP:** CSP (`connect-src 'self'`), X-Frame-Options, nosniff, verificação de `Sec-Fetch-Site` (anti-CSRF). Sem TLS — a criptografia é a do túnel Tailscale (WireGuard).
- `[PROVADO]` **Estados do protocolo /send:** review → staged → manual → pressed (máquina humano-no-loop com preview de imagem e anti-replay via token `frame`).

## 4. Relação com HoreRoute, FreeLLMAPI e slots HoreAMD/HoreNVIDIA/HoreAUTO

- `[PROVADO]` **Sem integração técnica direta.** Zero ocorrências de "HoreRoute", "HoreAMD", "HoreNVIDIA", "HoreAUTO" nos dois binários. O Core **não fala** com 127.0.0.1:31416 (bridge) nem :31415 (FreeLLMAPI).
- `[PROVADO]` A relação é de **pré-requisito operacional, não de código**: as mensagens de setup do Core dizem "Instale o Claude Desktop em Aplicativos, configure o FreeLLMAPI e teste uma conversa no Mac", "Não encontrei o FreeLLMAPI em Aplicativos…", "Nenhuma chave ou configuração dos aplicativos serão alteradas", "O FreeLLMAPI continua usando os provedores que você configurou". Há também strings `--hc-bridge`, `active.json`, `isSidechain` (estado de sessão do próprio Claude) e a pergunta "Quer que o HoreClaude abra o FreeLLMAPI e o Claude em segundo plano ao iniciar a sessão no Mac?" (`main.launchApps`) — ou seja, o Core **verifica/lança** os apps, mas não roteia inferência.
- `[PROVADO]` O slots HoreAMD/HoreNVIDIA/HoreAUTO pertencem à **cadeia HoreRoute** (Claude Desktop 3P → bridge 31416 → FreeLLMAPI 31415 → provedores), documentada em CONTINUIDADE.md. O HoreClaudeCore está **acima** dessa cadeia: ele opera a UI do Claude Desktop, que por sua vez já usa os slots — o Core não sabe que eles existem.
- Conclusão: **independentes e complementares**. HoreRoute resolve *de onde vem* a resposta; HoreClaude resolve *como o iPhone enxerga/controla* a conversa no Mac.

## 5. Interface própria, API ou serviço intermediário?

- `[PROVADO]` **Sim, aos três:** (a) UI própria — SPA PWA embutido (pt-BR, mobile-first, "Conversa no Mac", janela ao vivo, pareamento com código, "Revogar acessos"/"Desativar"); (b) API HTTP JSON documentada apenas pelo próprio cliente embutido (lista acima); (c) serviço intermediário — LaunchAgent `local.horeclaude.universal` (`HoreClaudeCore --serve`, RunAtLoad, KeepAlive, gerado pelo próprio `setup.go`).
- `[PROVADO]` O serviço **não expõe log** (stdout/stderr → /dev/null) e não tem modo API-headless documentado fora do SPA. A "API" é estável o bastante para um cliente de terceira parte (o horeclaude-ui atual) falar com ela.

## 6. Arquivos, configurações e dependências da instalação

| Item | Estado verificado |
|---|---|
| `/Applications/HoreClaude.app/Contents/MacOS/HoreClaudeCore` | 13,0 MB, adhoc-signed (`local.horeclaude.assistente`), minOS 12.0, mtimes 23/12 20:08 |
| `Contents/Frameworks/HoreClaudeKit.dylib` | 460 KB, exporta `_hc_bridge` + `HCPermissions`, liga ScreenCaptureKit |
| `Contents/Info.plist` | v0.13 (build 13), pt-BR, LSUIElement, strings de permissão AX+ScreenCapture |
| `~/Library/LaunchAgents/local.horeclaude.universal.plist` | rodando, `runs = 2`, **last exit code = 1**, state=running |
| `~/Library/Application Support/HoreClaude/mac.json` | `{Host:"100.102.23.16:18766", User, Node, Owner, IP, Instance, Window:true, StartApps:false}` — **IP stale** (atual: 100.118.102.1) |
| `…/sessions.json` | 2 entradas: hash → expiração epoch (formato: token hasheado + TTL) |
| `…/HoreMaster-Catalogo-7de12xm8.json` | catálogo HoreMaster (inference/models/plugins/workspace/claudeAiImport) — sem ligação com o Core |
| `…/setup.lock` (0 B), `Transferencias/` (vazio) | artefatos de setup/staging |
| `HoreClaude.json` | referenciado no binário ("proteger a pasta privada do HoreClaude.json") mas **não existe em disco** `[PROVADO]` |
| Dependências de runtime | Claude Desktop instalado (pré-requisito validado pelo setup), Tailscale.app (CLI invocado com `TAILSCALE_BE_CLI=1`), permissões macOS (Acessibilidade + Gravação de Tela) |
| Fonte Go | **não existe nesta máquina** (mdfind/find/grep exaustivos; o tarball `horeclaude-1.0.1-source.tar.gz` é do HoreRoute Python). Sem caminho de build embutido (`-trimpath`). `[PROVADO]` |

## 7. Reaproveitamento no novo HoreClaude (web no iPhone via Tailscale)

**Não recrie — o Core já é o backend.** Ele já serve: pareamento com código no Mac, tickets de 30 dias, leitura de conversas (`/list`, `/chat/{n}`), janela ao vivo (`/frame`), envio com revisão humana (`/send`), uploads (`/write` com files), tap/scroll, e a UI mobile pronta. O horeclaude-ui atual já fala esse protocolo.

**O achado crítico: por que o iPhone não está funcionando hoje.** `[PROVADO]` O processo (PID 7317, up desde 27/12 18:17) está vivo mas **não tem nenhum socket TCP aberto** — `lsof` mostra só `/dev/null` e os binários; probes em 127.0.0.1:18766, 100.118.102.1:18766 e 100.102.23.16:18766 falham; `log show` vazio; `last exit code = 1` no launchctl. Causa `[DEDUZIDO, alta confiança]`: o bind (bindTunnel/listenPrivate) exige o IP Tailscale atual; o IP do Mac mudou (100.102.23.16 → 100.118.102.1) e o servidor nunca re-escutou — ou o bind falhou no boot e o KeepAlive não recovery por SuccessfulExit=false. **A correção NÃO requer modificar nada**: basta o usuário religar o Tailscale / reiniciar o serviço pelo painel do próprio Mac (ou re-rodar o setup do app, que regrava mac.json) — fora do escopo desta auditoria read-only.

**Proposta de integração (sem modificar o app original):**
1. **Backend:** HoreClaudeCore como está (LaunchAgent existente). Corrigir o IP stale re-executando o fluxo de setup do app (o próprio Core reescreve mac.json) — decisão do Dr., não da auditoria.
2. **Frontend:** manter o horeclaude-ui como cliente fino do protocolo real — já usa /list, /chat, /pair, /check, /send, /frame, /write. **Streaming real é impossível hoje** (não há SSE/WS no Core): o "ao vivo" viável é poll de `/frame` (já existe) ou polling de `/chat/{n}`; um streaming token-a-token exigiria o FreeLLMAPI por fora (31415) — rota separada, com as mesmas restrições de credencial.
3. **Segurança:** tudo via Tailscale (WireGuard, sem exposição à internet, coerente com o checkpoint R2 "evitar Cloudflare/exposição de gateway"); tickets hasheados em sessions.json; LGPD: `/frame` e `/chat` expõem conteúdo clínico — manter pareamento estrito e revogar navegadores órfãos.
4. **Riscos/limitações:** binário adhoc-signed (mudou de máquina → re-check de permissões AX/ScreenCapture); sem fonte na máquina (qualquer correção no Core = pedir ao gepeto); dependência do Claude Desktop em GUI (LaunchAgent em gui/501 exige login); `runs=2` + exit 1 sugerem instabilidade já vista; se o IP Tailscale mudar de novo, o mesmo bug reaparece — vale automatizar heartbeat/check no Mac.

---
*Gerado pela auditoria read-only de 29–30/12/2026. Nenhuma mudança foi feita no sistema; artefatos de trabalho apenas em /tmp.*