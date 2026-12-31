# Estudo de resiliência — recuperação automática do bind no HoreClaudeCore

**Data:** 30/12/2026 · **Natureza:** somente leitura, sem implementação · **Escopo:** arquitetura + plano, aguarda autorização expressa antes de modificar qualquer componente.

## Contexto verificado (auditoria read-only 29–30/12/2026)

- Binário Go single-file (`horeclaude` v0.13, go1.26.6, CGO, zero dependências externas, symbols stripados), executado pelo LaunchAgent `local.horeclaude.universal` como `HoreClaudeCore --serve` (RunAtLoad + KeepAlive{SuccessfulExit=false}).
- Bind exclusivo no IPv4 privado Tailscale: strings `100.64.0.0/10`, `^utun[0-9]+$`, `net.Interfaces`, `net.(*Interface).Addrs`, `syscall.Bind`, `syscall.SetsockoptInt`, `net.(*ListenConfig).Listen`.
- Símbolos `main.*` relevantes: `serve`, `listenPrivate`, `bindTunnel`, `bound`, `isTail`, `acceptable`, `tunnel`, `currentMac`, `statusJSON`, `health`, `bootstrap`, `setup`, `disable`, `stopAgent`, `manage`, `readLog`, `note`.
- Arquivos-fonte: `server.go`, `reader.go`, `send.go`, `uploads.go`, `bridge_darwin.go`, `bind_darwin.go`, `tailscale.go`, `setup.go`, `private.go`, `common.go`, `HoreClaude.go`, `HoreClaude.json`.

## 1. Causa técnica raiz

**O bug:** o processo `--serve` ficou ~2 dias `state = running` no launchd mas **sem nenhum socket TCP aberto** (`lsof` mostrava só `/dev/null`; nada em 18766). Causa: `mac.json` guardava `IP: 100.102.23.16` (Tailscale antigo); o IP efetivo mudou para `100.118.102.1` (utun4). O `listenPrivate`/`bindTunnel` valida o endereço contra a interface `utun` + CIDR `100.64.0.0/10`; como o IP gravado não existia em nenhuma interface, o bind falhou — **mas o processo não saiu**.

**Por que o launchd não recuperou:** `KeepAlive{SuccessfulExit=false}` só reinicia quando o processo **exit** com código ≠ 0. O processo ficou vivo (bloqueado/ocioso, sem listener), então launchd o considerou saudável e não reiniciou. `last exit code = 1` com `runs = 2` indica que houve ao menos um start anterior que saiu com erro — o processo atual é um retry que subiu e ficou sem listener. Em suma: **falta um watchdog que observe o estado real do listener, não o exit code.**

## 2. Arquitetura recomendada (combinação Core + supervisão)

Nem só Core, nem só supervisão — **os dois, com papéis separados**:

```
┌─────────────────────────────────────────────────────────────┐
│ launchd gui/501/local.horeclaude.universal                  │
│  KeepAlive{SuccessfulExit=false}  ← rede de segurança       │
│  (reinicia se o processo morrer/exitar ≠ 0)                 │
└───────────────┬─────────────────────────────────────────────┘
                │ spawn
┌───────────────▼─────────────────────────────────────────────┐
│ HoreClaudeCore --serve                                      │
│                                                             │
│  [watchdog goroutine]  tick 5s                              │
│    1. lê IP Tailscale atual (utun + 100.64.0.0/10)          │
│    2. compara com IP efetivamente em bind (bound)           │
│    3. se igual e listener vivo → ok                         │
│    4. se IP mudou / interface sumiu / listener morto:       │
│         a. valida novo endereço (isTail/acceptable)         │
│         b. bind NOVO socket no endereço vigente             │
│         c. se bind ok → swap atômico (fecha listener antigo│
│            só depois do novo confirmar)                     │
│         d. se falhou → backoff exponencial (5s→10s→30s→…)   │
│         e. loga evento (readLog/note)                       │
│                                                             │
│  [listener atual]  100.118.102.1:18766                      │
└─────────────────────────────────────────────────────────────┘
```

**Por que combinação:** o watchdog dentro do Go é quem enxerga o estado real (socket aberto? em qual IP?) e consegue fazer rebind atômico sem derrubar o serviço. A supervisão externa (launchd) só observa exit code — cega para "vivo sem listener" —, mas é a rede de segurança barata para o caso oposto (processo morre). O wrapper externo (ex.: um script que checa `lsof` e reinicia) é possível, mas adiciona uma peça nova fora do binário e não resolve o rebind elegante; o caminho oficial é o Core.

## 3. Componentes e arquivos a alterar

| Arquivo | Mudança proposta |
|---|---|
| `bind_darwin.go` | Expor `bound()` (IP efetivo do listener) e um `rebind(newIP)` que faz bind do novo socket antes de fechar o velho; adicionar verificação pós-bind (`net.Listener.Addr()` + dial de loopback localhost). |
| `tailscale.go` | Função `currentTailscaleIP()` já existe conceitualmente (strings de erro); adicionar cache + comparação e detecção de mudança (vs. estado interno). |
| `server.go` | A watchdog goroutine que chama `listenPrivate`/`bindTunnel` periodicamente, com debounce e backoff; trocar o listener global de forma atômica. |
| `common.go` | Helper de logging estruturado (evento, IP antes/depois, motivo) usando `readLog`/`note`. |
| `setup.go` | (opcional) registrar o watchdog como parte do bootstrap; nenhum plist novo. |
| LaunchAgent | **Sem mudança** — KeepAlive já é a rede de segurança externa. |

## 4. Pseudo-código do watchdog

```go
// bind_darwin.go / server.go — pseudocódigo, NÃO é implementação
func watchdog(ctx context.Context, srv *Server) {
    tick := 5 * time.Second
    backoff := 5 * time.Second
    const maxBackoff = 5 * time.Minute
    lastGoodIP := srv.bound() // IP efetivo hoje

    for {
        select {
        case <-ctx.Done(): return
        case <-time.After(tick):
        }

        curIP, iface, err := currentTailscaleIP() // utun + 100.64.0.0/10
        if err != nil || iface == "" {
            logEvent("tailscale_interface_lost", err) // ponto 4
            backoff = grow(backoff, maxBackoff)        // ponto 8
            continue
        }
        if curIP == lastGoodIP && srv.listenerAlive() {
            backoff = 5 * time.Second // reset em sucesso
            continue
        }

        // ponto 2/3: IP mudou ou listener caiu
        logEvent("bind_change_detected", map[string]any{"from": lastGoodIP, "to": curIP})
        if !isTail(curIP) || !acceptable(curIP) { // ponto 3: revalidação
            logEvent("address_rejected", curIP)
            backoff = grow(backoff, maxBackoff)
            continue
        }

        // ponto 6/7: bind novo + verificação efetiva
        newLn, err := listenPrivate(curIP) // syscall.Bind na utun
        if err != nil {
            logEvent("bind_failed", err)
            backoff = grow(backoff, maxBackoff) // ponto 8: backoff, sem loop
            continue
        }
        if !verifySocket(newLn) { // ponto 7: dial loopback / Addr() != nil
            newLn.Close()
            backoff = grow(backoff, maxBackoff)
            continue
        }

        srv.swapListener(newLn) // ponto 5: fecha o velho só depois do novo ok
        lastGoodIP = curIP
        backoff = 5 * time.Second
        logEvent("bind_recovered", map[string]any{"ip": curIP}) // ponto 10
    }
}

func grow(b, max time.Duration) time.Duration {
    b *= 2
    if b > max { b = max }
    return b
}
```

Destaques que cobrem os requisitos:
- **Debounce:** o tick de 5 s + comparação `curIP == lastGoodIP` evita rebind em flutuação transitória (Tailscale reconectando, utun recriada). Ponto 9.
- **Swap atômico:** o listener novo só substitui o velho depois de `verifySocket` passar — nunca fica sem listener durante a troca (requisito "não comprometer disponibilidade"). Ponto 5/6.
- **Backoff exponencial** (5s→10s→30s→…→5min) com reset em sucesso — sem ciclo agressivo de reinicialização. Ponto 8.
- **Sem `0.0.0.0`/interface pública:** `listenPrivate`/`isTail`/`acceptable` já restringem a `100.64.0.0/10` + `utun`.
- **Sem listener duplicado:** swap fecha o velho após o novo confirmar; `SO_REUSEPORT` **não** é usado (dois listeners na mesma porta/endpoint confundiriam o gate de identidade e a contabilidade de sessões — o modelo é um listener por vez).
- **Auth/tickets intactos:** o watchdog só mexe no socket; `sessions.json`, tokens `X-HC-Session`, TTL 30d e limite 10 navegadores não são tocados. Sessões sobrevivem à recuperação (ponto 6 do requisito).
- **Logging:** `logEvent` grava em `readLog`/`note` para auditoria. Ponto 10.

## 5. Riscos, limitações e rollback

| Risco | Mitigação |
|---|---|
| Watchdog fazer rebind em loop durante instabilidade de rede | Backoff exponencial + debounce + `acceptable()` rejeitando endereço fora da CIDR. |
| Swap derrubar conexões ativas no instante da troca | Aceitável: troca só ocorre quando o IP **mudou** (conexões antigas já estavam mortas). During-IP-change não há escolha senão rebind. |
| Binário é adhoc-signed e **sem fonte nesta máquina** | Qualquer alteração exige o gepeto recompilar/assinar; não há como patchear o binário instalado (restrição absoluta: não modificar HoreClaudeCore). |
| LaunchAgent continua como está | OK — KeepAlive{SuccessfulExit=false} segue como rede de segurança para o caso de o processo morrer. |
| Rollback | Como nada é implementado agora, não há rollback. Se um dia for implementado: manter o binário anterior em `/tmp` + plist idêntico, e restaurar só se o watchdog piorar a disponibilidade. |

**Limitação honesta:** sem o código-fonte Go (não existe nesta máquina — confirmado por mdfind/find/grep), este estudo é **arquitetural**: mapeia os arquivos e símbolos reais e propõe o desenho, mas a implementação real dependerá de quem tem o repositório `horeclaude` (o gepeto). O que **não** muda: a recomendação de onde implementar e os requisitos de segurança.

## 6. Estimativa de complexidade

| Abordagem | Esforço | Condição |
|---|---|---|
| Watchdog dentro do Core (recomendada) | **2–4 dias-homem** | Precisa do repositório Go `horeclaude` (não está nesta máquina). Inclui testes de rebind sob mudança de IP simulada. |
| Wrapper externo (script que observa `lsof`/exit e reinicia) | **0,5–1 dia-homem** | Não resolve rebind elegante nem swap atômico; só evita "vivo sem listener" de forma bruta. Adiciona peça fora do binário. |
| Combinação (Core + KeepAlive já existente) | incluída na primeira | KeepAlive já é a supervisão externa; não há custo extra. |

**Veredito de onde implementar:** **dentro do Core** (watchdog goroutine em `bind_darwin.go`/`tailscale.go`/`server.go`), porque só o processo consegue fazer rebind atômico com verificação efetiva do socket. O launchd/KeepAlive já cobre a supervisão externa e **não precisa de mudança**. Wrapper externo só se o acesso ao código-fonte for impossível — e mesmo assim é inferior.

## 7. Plano de implementação proposto (aguarda autorização)

1. **Obter a fonte** `horeclaude` (repo do gepeto) — pré-requisito absoluto. *Aceite:* repositório clonado e build local reproduzindo o binário atual (SHA/versão 0.13).
2. **Implementar `currentTailscaleIP()` + cache + comparação** em `tailscale.go`. *Aceite:* teste unitário com IP mockado detecta mudança.
3. **Implementar `rebind()` + `verifySocket()`** em `bind_darwin.go` (bind novo → verificação → swap). *Aceite:* teste que muda o IP e comprova que o listener novo assume sem janela sem socket.
4. **Adicionar watchdog goroutine** em `server.go` com tick 5 s, debounce, backoff e `logEvent`. *Aceite:* teste de integração simulando queda/reconexão da interface.
5. **Testes de resiliência** (cenários: IP muda, utun some, Tailscale desconecta/reconecta, bind falha 3× seguidas → backoff). *Aceite:* nenhum cenário deixa o processo "vivo sem listener" por mais de um ciclo de backoff.
6. **Build + substituição controlada** (assinatura adhoc idêntica, mesmo caminho, plist intacto) — **somente com autorização expressa**. *Aceite:* `lsof` mostra listener no IP novo, `/` responde, pareamento no iPhone continua funcionando, `sessions.json` intacto.

**Restrições mantidas em todas as etapas:** nunca bind em `0.0.0.0`/interface pública; auth/tickets/pareamento intactos; sessões não apagadas na recuperação; sem listeners duplicados; sem loops de reinicialização; disponibilidade preservada em mudanças transitórias.

---
*Estudo somente-leitura. Nenhum componente foi modificado. Aguarda autorização expressa do Dr. antes de qualquer implementação.*