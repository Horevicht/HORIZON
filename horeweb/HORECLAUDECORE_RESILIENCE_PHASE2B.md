# HORECLAUDECORE — RESILIENCE AUDIT / PHASE 2B
**Auditoria técnica de resiliência e recuperação automática do bind**
Data: 30/12/2026 · Natureza: **SOMENTE LEITURA** (nada implementado, nada modificado) · Aguarda autorização expressa do Dr.

> Nota de escopo: este documento pertence **exclusivamente** ao projeto HoreClaudeCore. Nada aqui se relaciona a "Wrong Tooling Detection", `fase2b-detector.py`, hooks PostToolUse/Stop ou auditoria de ferramentas — projeto independente, não tocado.

---

## 0. Inventário do ambiente (o que existe hoje)

- Workspace atual: `…/scratch-2026-12-29-fae1c1/` (workspace de sessão Claude).
- Relatórios existentes encontrados:
  - `auditoria-horeclaudecore.md` — auditoria técnica de 29–30/12/2026 (7 perguntas do brief, binário, endpoints, arquitetura, relação com HoreRoute/FreeLLMAPI/slots).
  - `estudo-resiliencia-bind.md` — primeiro estudo de resiliência (30/12).
  - `horeclaude-ui/` — frontend cliente (usado como referência de UX, não tocado).
- Documentos procurados e **NÃO encontrados** (não presumir que existem): `HORECLAUDECORE_RESILIENCE_PHASE2B.md`, `design_draft.md`, documentação formal de `bind_darwin.go`/`tailscale.go`/`server.go`. O único acervo de documentação HoreRoute/HoreClaude é `~/Desktop/HoreRoute/` (`CONTINUIDADE.md`, `historico/HoreRoute-GitHub-Checkpoint-R2.md`, `historico/HoreMaster-Recovery.py`) — **lido como referência, não alterado**.
- **Fonte Go do Core: não existe nesta máquina** (confirmado: `~/Documents/Codex/2026-12-28/dale-quero-dirmir/src/` só tem `HoreRoute-Slots.py`). Logo, toda a análise de `bind_darwin.go`/`tailscale.go`/`server.go` é baseada em strings, pclntab e símbolos do binário — não em código.
- Este relatório é produzido **no workspace atual** (diretório de documentação apropriado disponível); não criei novas estruturas.

---

## 1. Diagnóstico confirmado

**Fato comprovado (29–30/12):** o processo `HoreClaudeCore --serve` ficou ~2 dias em `state = running` no launchd **sem nenhum socket TCP**; `lsof -p 7317` mostrava só `/dev/null` + binários; nada em 18766. Causa: `mac.json` guardava `IP 100.102.23.16` (stale); o IP Tailscale efetivo passou a `100.118.102.1` (interface `utun4`, /32). O bind valida o endereço contra `utun` + CIDR `100.64.0.0/10`; o IP gravado não existia mais em nenhuma interface → `listenPrivate`/`bindTunnel` falhou → processo permaneceu vivo, sem listener.
O `KeepAlive{SuccessfulExit=false}` só reinicia o job quando o processo **exit ≠ 0**; como o processo não saiu, o launchd o manteve como `running` (registro: `runs=2`, `last exit code=1`). Recuperação veio pelo fluxo oficial "Reparar" do app (30/12), que regravou `mac.json` (IP `100.118.102.1`, Owner `2280300176573609`) e relançou o `--serve`: hoje `TCP 100.118.102.1:18766 (LISTEN)`, PID 55247, `runs=1`, `never exited`.

**Cadeia causal resumida:**
1. Mudança do IP Tailscale (node renomeado/recriado na mesma tailnet `taild96bf7.ts.net`).
2. `mac.json` (config persistida) desatualizado.
3. `bind` no IP persistido falha (validação `utun` + `100.64.0.0/10`).
4. O erro de bind **não derruba o processo** (fica vivo, ocioso, sem listener).
5. Launchd não vê exit → `KeepAlive` não age → **falha silenciosa** por dias.

---

## 2. Evidências encontradas (no binário e no runtime — não há código-fonte)

| Evidência | O que prova |
|---|---|
| Strings `100.64.0.0/10`, `^utun[0-9]+$`, `net.Interfaces`, `net.(*Interface).Addrs` | Validação de endereço contra interface VPN Tailscale |
| Strings `syscall.Bind`, `syscall.SetsockoptInt`, `net.(*ListenConfig).Listen` | O bind usa syscall direto + ListenConfig (não `http.ListenAndServe` genérico) |
| Símbolos `main.listenPrivate`, `main.bindTunnel`, `main.bound`, `main.isTail`, `main.acceptable`, `main.tunnel`, `main.currentMac` | Há funções reais de "ouvir no endereço privado", "vincular ao túnel", "estado vinculado", "é endereço Tailscale" |
| Símbolos `main.statusJSON`, `main.health`, `main.readyPath`, `main.readLog`, `main.note`, `main.networkStep` | Já existe infra de status/saúde/log/network-step (insumo para watchdog e telemetria) |
| Símbolos `main.serve`, `main.serve.func1`, `main.listenPrivate.func1/.1` | Servidor e listeners são funções com closures — goroutines/estado encapsulados |
| Strings de erro `O túnel do Tailscale mudou…`, `O endereço privado ainda não está na interface VPN do Mac. Reconecte o Tailscale…`, `O Tailscale ainda não forneceu um IPv4 privado ao Mac (T08)`, `Endereço privado inválido.` | O código já detecta o cenário e sabe nomeá-lo — falta **agir sobre ele por conta própria** |
| `mac.json` (Host/IP/Owner/Instance/Window/StartApps) e `active.json` (`Instance`, `PID`), `sessions.json` | Persistência de config, instância ativa e sessões (não tocar) |
| `setup.lock`, `main.bootstrap`, `main.setup`, `main.stopAgent` | Há fluxo de bootstrap/stop-defined pelo próprio app |
| `main.serve` + `KeepAlive{SuccessfulExit=false}` no plist | Interface com supervisão: só exit code |
| `main.health`, `main.readyPath` | Provável health-check interno/rota de readiness (usar na verificação pós-rebind) |

## 3. Hipóteses ainda NÃO verificadas (marcadas honestamente)

- **H1:** o `listenPrivate` atual tenta um único bind no início e não re-tenta (inferido de "processo vivo sem listener", não lido no código).
- **H2:** existe goroutine de re-scan da utun lendo `net.Interfaces` periodicamente (símbolos `net.Interfaces`/`currentMac` sugerem), mas o re-bind falha porque ainda usa o **IP persistido em mac.json** em vez do IP corrente. Hipótese concorrente: nunca re-tenta.
- **H3:** `main.bound` é o guarda de "já vinculado" — pode estar permanecendo `true` após falha, impedindo retry. Não confirmado.
- **H4:** `health`/`readyPath` já expõem um estado que um watchdog externo poderia ler (não é possível testar sem sessão pareada).
- **H5:** `SO_REUSEPORT`/`SO_REUSEADDR` é ou não setado via `SetsockoptInt` (comum para SO_REUSEADDR; a presença de `SetsockoptInt` é comprovada, a opção exata não).
- **H6:** `tailscale.go` invoca o CLI Tailscale (`/Applications/Tailscale.app/Contents/MacOS/Tailscale`, `TAILSCALE_BE_CLI=1`) apenas no setup, ou também periodicamente — não confirmado.
- **H7:** o behaviour de `net.ListenConfig.Listen` com `Control` sobre `utun` (interface que desaparece/recria) não foi exercitado em teste — ver §4.

---

## 4. Análise das limitações do macOS (comportamento real de bind)

**4.1 `net.ListenConfig.Listen` + `syscall.Bind` no macOS.**
- `ListenConfig.Listen(ctx, "tcp4", "100.x.x.x:18766")` chama `bind(2)` no endereço solicitado. No Darwin, `bind` num IP que **não pertence a nenhuma interface local** falha com `EADDRNOTAVAIL` ("can't assign requested address"). É exatamente o que acontece quando o IP persistido é o antigo: o socket não chega a existir.
- Se o IP **existe** mas está em `utun4` (interface de túnel do Tailscale), o bind funciona localmente — porém o tráfego só é alcançável enquanto a interface estiver UP e com o túnel ativo. Não há forma de o bind "resistir" à queda do túnel: o socket fica vinculado a um endereço que deixa de ser roteável.
- `IP_BIND_ADDRESS_NO_PORT` (Linux) não existe no Darwin; não afeta este caso.
- `syscall.SetsockoptInt` no código é provavelmente `SO_REUSEADDR` (necessário para re-bind rápido após fechamento/rebind). **SO_REUSEPORT é contra-indicado aqui**: permitiria dois listeners na mesma porta, criando ambiguidade no gate de identidade e na contabilidade de sessões; além disso não resolve o problema (o endereço antigo deixa de existir — dois binds no mesmo endereço não é o que se precisa).

**4.2 Interface `utun` e Tailscale no macOS.**
- O Tailscale no macOS (via Network Extension) cria `utunN` (aqui `utun4`) com o IP `100.x` /32 e rota. Quando o tunnel cai, a interface some ou o endereço sai; quando volta, pode voltar **com outro número de utun e/ou outro IP**.
- Portanto: monitorar **IP** sozinho é insuficiente; é preciso também detectar **existência da interface** (`net.Interfaces` com flag `UP` + prefixo `utun` + endereço na `100.64.0.0/10`) e **mudança de nome/índice**.
- Não há garantia de que o macOS notifique mudanças de interface de forma síncrona no processo Go: a estratégia robusta é **polling com debounce** (tick de alguns segundos) + reação a erro do listener, não um event callback do sistema.

**4.3 launchd no macOS.**
- `KeepAlive{SuccessfulExit=false}` observa apenas exit status. Não há, no launchd, mecanismo nativo de "reiniciar se o socket sumir" nem `HealthCheck` que monitore sockets. `WatchPaths`/`QueueDirectories` observam arquivos, não sockets.
- Consequência: a supervisão externa não pode ser o mecanismo principal de recuperação do bind. Só o Core enxerga o estado do socket.

**4.4 Limites de sistema relevantes.**
- Mudanças transitórias de rede (troca de Wi-Fi, sleep/wake, Tailscale reconectando) podem recriar a utun em segundos; um watchdog agressivo causaria thrash. Exige debounce + backoff + "não derrubar o listener bom antes do novo confirmar".

---

## 5. Arquitetura definitiva recomendada (watchdog no Core + KeepAlive como rede)

**Veredito:** a recuperação do bind deve morar **dentro do HoreClaudeCore** (goroutine watchdog em `bind_darwin.go`/`tailscale.go`/`server.go`), com o LaunchAgent existente mantido **sem alteração** como rede de segurança para o caso "processo morto". Wrapper externo (checar `lsof` e reiniciar) é inferior: não faz rebind atômico, adiciona peça fora do binário, e a supervisão de socket no launchd não existe nativamente.

```
launchd gui/501/local.horeclaude.universal
   KeepAlive{SuccessfulExit=false}  ── rede de segurança (processo morto ≠ 0)
              │ spawn
HoreClaudeCore --serve
   ┌─ watchdog goroutine (tick ~5s, debounce, backoff) ─────────────┐
   │  /health interno: listener vivo?                          │
   │  currentTailscaleAddr(): (ip, iface, ok)                 │
   │  → máquina de estados (ver §6)                           │
   │  → rebind atômico com verificação                        │
   │  → log_event(…): auditoria                               │
   └───────────────────────────────────────────────────────────┘
   listener 100.118.102.1:18766
```

**Princípios de segurança (inegociáveis):**
- Bind **somente** em endereço `100.64.0.0/10` cuja interface correspondente seja `utun*` e esteja UP — nunca `0.0.0.0`, nunca interface pública, nunca IP sem checagem de dono.
- `sessions.json`, tickets `X-HC-Session`, pareamento, TTL 30 dias, limite 10 navegadores, uploads (`uploads/outputs/scratch`) **não são tocados** pela recuperação — a recuperação mexe só no socket.
- Um listener por vez; swap fecha o antigo **só depois** do novo confirmar.
- Sem loop de reinício: backoff exponencial com jitter e reset em sucesso.

---

## 6. Máquina de estados do watchdog

```
BINDING ── sucesso ──▶ HEALTHY ── mudança de IP/iface ou listener morto ──▶ DETECTED
   ▲                     │   (periódico)                                        │
   │                     └──── heartbeat ok, nada a fazer                     │
   │                                                                           ▼
   │                                                             VALIDATING (isTail/acceptable)
   │  bind falhou / endereço inválido                                    │ ok        │ inválido
   │                                                                     ▼           ▼
   └──── início ───────────── BINDING ◀── REBINDING ◀── verify ok ─ SWITCHING   WAITING_IFACE
        ▲                                    │  verify falha → fecha novo        │ (utun ausente)
        │                                    ▼                                   │
        │                                BACKOFF ◀──────────── (timer, jitter) ◀┘
        │                                   │  timer expira → BINDING
        └───────────────────────────────────┘
```

- **HEALTHY:** verificação periódica (lista de checagens: socket aberto + `dial` loopback ao próprio endereço + (opcional) GET `/health` interno via localhost se houver rota).
- **DETECTED:** diferença entre IP atual e IP efetivamente em bind (ou listener morto).
- **VALIDATING:** confere CIDR + interface.
- **WAITING_IFACE:** utun ausente/fora — sem bind, espera; não derruba nada (não há o que derrubar). Backoff.
- **REBINDING/SWITCHING:** cria `net.Listener` novo, verifica, troca; fecha o antigo.
- **BACKOFF:** exponencial 5s→10s→30s→…→5min (jitter ±10%), reset a 5s em sucesso.
- **Concorrência/proteção:** uma única goroutine watchdog com `ctx` cancelável; listener guardado em `atomic.Value`/mutex (swap atômico); **nunca** duas goroutines fazendo bind; cancelamento de goroutines antigas no swap (sem órfãs); `sync.Once` para o registro do watchdog.

---

## 7. Estratégia de recuperação (sequência exata)

1. **Observe:** a cada tick (5 s) — `currentTailscaleIP()` e `listenerAlive()`.
2. **Decida:** estado saudável (mesmo IP + socket vivo) → nada. Caso contrário → transição.
3. **Valide:** `isTail(ip)` e `acceptable(ip)` (CIDR + interface `utun` UP). Se inválido → `WAITING_IFACE`/backoff (nunca bind em endereço não-Tailscale).
4. **Crie** listener novo no IP vigente (`ListenConfig.Listen`, `Control`/`syscall.Bind`).
5. **Verifique de verdade** (não confiar em "processo running"): `Addr()` não-nil; `dial` curto ao próprio socket; opcional GET `/health`.
6. **Swap atômico** do listener servidor (fecha antigo com `Close`, `Shutdown` gracioso) — sem janela sem socket quando o antigo ainda está vivo.
7. **Registre** evento (antes/depois, IP, motivo) no log interno para auditoria.
8. **Em falha:** feche o novo, `BACKOFF`, repita. Em sucesso: reset do backoff.
9. **Reconexão do Tailscale:** naturalmente coberta por `WAITING_IFACE` → `DETECTED` no próximo tick que o endereço reaparecer.

---

## 8. Plano de testes (a executar quando houver fonte — hoje impossível)

| # | Cenário | Como simular | Critério de aceite |
|---|---|---|---|
| T1 | IP muda (utun já ativa, outro IP) | Trocar IP de teste/mock | Listener novo assume ≤ 1 ciclo; sem janela |
| T2 | Interface utun some (Tailscale desconecta) | `tailscale down`/desligar | Entra `WAITING_IFACE`, sem crash, sem bind público |
| T3 | Tailscale reconecta | `tailscale up` | Rebind automático no IP correto em ≤ 2 ciclos |
| T4 | Processo vivo sem listener (regressão do bug) | Matar só o listener/fechar fd (teste) | Watchdog detecta e rebinda sozinho |
| T5 | Bind falha 3× seguidas | Forçar erro | Backoff cresce, sem loop agressivo de logs/reinício |
| T6 | Concorrência | Chamar swap/rebind em paralelo | Nunca dois listeners; sem goroutines órfãs (goroutine dump) |
| T7 | Auth preservada | Parear antes/depois da recuperação | Mesmo ticket válido; `sessions.json` intacto |
| T8 | Upload preservado | Upload antes/depois | `uploads/` intacto |
| T9 | LaunchAgent compatível | Reboot / `launchctl kickstart` | Plist atual sem mudança funciona |
| T10 | Rollback | Restaurar binário anterior | Serviço volta ao comportamento anterior |

---

## 9. Arquivos que futuramente precisarão ser alterados (não agora)

- `bind_darwin.go` — `bound()`, `rebind()`, `verifySocket()`, opções de socket (não setar SO_REUSEPORT).
- `tailscale.go` — `currentTailscaleAddr()` com cache + comparação; detecção de utun por flags/índice.
- `server.go` — watchdog goroutine, máquina de estados, swap atômico, `log_event`.
- `common.go` — logging estruturado de eventos (usar `readLog`/`note`).
- `setup.go` — ponto de partida do watchdog (sem mudar o plist).
- **LaunchAgent `local.horeclaude.universal.plist`: NÃO alterar** (KeepAlive atual já serve de rede; mudança de plist é proibida nesta fase).
- Adição de testes (fora do binário) — quando houver o repo.

---

## 10. Critérios de aceite da solução futura

1. Após mudança de IP Tailscale, o serviço volta a escutar no novo IP **sem intervenção manual** em ≤ 2 ciclos de watchdog (≤ ~10–15 s).
2. Nunca existe bind em `0.0.0.0` ou endereço não-Tailscale (verificado por teste).
3. Em nenhum momento há dois listeners simultâneos na mesma porta.
4. `sessions.json`, tickets, pareamento e uploads intactos após qualquer recuperação.
5. Backoff observável e limitado (sem loop de log/reinício).
6. LaunchAgent existente continua funcionando sem alteração (KeepAlive permanece).
7. Log de eventos permite auditar o que aconteceu (IP antes/depois, motivo, horário).
8. Rollback: substituição do binário reverte o comportamento.

---

## 11. Riscos e rollback

- **Risco A:** watchdog rebindar em loop durante instabilidade → mitigado por debounce + backoff + validação.
- **Risco B:** swap derrubar conexões ativas → só ocorre quando o IP mudou (conexões antigas já estão mortas); swap fecha o antigo depois do novo confirmar.
- **Risco C:** goroutine órfã/duplicada → mutex + `atomic.Value` + ctx cancelável + testes T6.
- **Risco D:** binário adhoc-signed e **sem fonte nesta máquina** → implementação exige o repo `horeclaude` (o gepeto). Não há como patchear o binário instalado (proibido: "não modificar o HoreClaudeCore").
- **Rollback:** como nada é implementado, não há o que reverter. Quando houver: preservar binário anterior (`/tmp`), plist idêntico, restaurar em caso de regressão. Nenhuma mudança de LaunchAgent será feita.

---

## 12. Regra final

Nada foi implementado; nenhum componente foi modificado; nenhum script de recuperação/watchdog foi criado; Tailscale/sessões/auth intocados. Este relatório **aguarda autorização expressa do Dr.** antes de qualquer implementação — e a primeira dependência prática é obter o código-fonte Go do HoreClaudeCore (inexistente nesta máquina).
