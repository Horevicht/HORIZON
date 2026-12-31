# Solicitação técnica ao gepeto — fonte Go do HoreClaudeCore (v0.13+)
**De:** Dr. Horevicht (via auditoria/resiliência 29–30/12/2026) · **Para:** gepeto (autor do código) · **Assunto:** recuperação da fonte do HoreClaudeCore para implementar watchdog de bind

## Contexto em uma frase
O HoreClaudeCore v0.13 ficou ~2 dias `running` sem listener TCP porque o IP Tailscale mudou (`100.102.23.16` → `100.118.102.1`) e o bind não se recuperou; queremos implementar um watchdog de recuperação automática do bind e precisamos do código-fonte.

## Artefatos necessários (exatamente estes)
1. **Repositório Go** do módulo `horeclaude` (v0.13 ou superior), com:
   - `server.go`, `reader.go`, `send.go`, `uploads.go`
   - `bridge_darwin.go`, `bind_darwin.go`, `tailscale.go`, `setup.go`, `private.go`, `common.go`
   - `HoreClaude.go` e `HoreClaude.json`
   - `go.mod` / `go.sum` (se houver)
2. **HoreClaudeKit.dylib** (fonte Objective-C, classe `HCPermissions`, função `_hc_bridge`) e seu build.
3. **`Info.plist`** do bundle e o ícone.
4. **Script de build/assinatura** atual: `go build` (go1.26.6, CGO_ENABLED=1, `-tags netgo,osusergo -trimpath`), `codesign` adhoc, empacotamento do `.app` e geração do LaunchAgent.
5. **Fluxo de publicação** (como o `.app` chega a /Applications e como o `setup.go` gera o plist).

## O que vamos fazer com a fonte
Implementar o watchdog de bind (ver `HORECLAUDECORE_RESILIENCE_PHASE2B.md`): detecção de mudança de IP Tailscale, revalidação `utun` + `100.64.0.0/10`, rebind atômico com verificação efetiva do socket, backoff exponencial, log de eventos — **sem tocar** em auth/tickets/sessões, sem bind em `0.0.0.0`, LaunchAgent intacto.

## O que já fizemos sem a fonte
- Auditoria completa do binário (7 perguntas) e recuperação operacional pelo Reparar oficial (serviço saudável hoje).
- Supervisor externo isolado (`horeclaude-supervisor/`) que detecta "processo vivo sem listener" e recupera via `launchctl kickstart` — testes simulados 7/7, smoke real saudável. É uma defesa intermediária; o watchdog interno é a solução definitiva.

## Forma de entrega preferida
Push para um repo (ex.: `Horevicht/HoreClaude-Core` privado ou branch no `Horevicht/HoreClaude`) ou envio do tarball com o build. Qualquer formato serve — o que importa é ter o código + o processo de build/assinatura.

*Assinatura: Dr. Horevicht — via Claude (auditoria/resiliência Phase 2B, 30/12/2026).*
