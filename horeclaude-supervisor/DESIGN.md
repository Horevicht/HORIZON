# HoreClaude Supervisor — Design (Frente D)
**Status:** implementado em workspace isolado (`horeclaude-supervisor/`), não instalado como serviço, não altera produção. Python stdlib apenas.

## Problema
O Core Go ficou `running` sem listener por ~2 dias: o `KeepAlive{SuccessfulExit=false}` só reinicia processo que **exit**; o processo vivo sem socket é cego para o launchd. Sem fonte Go, a recuperação do bind não pode ser interna — precisa de um supervisor externo.

## O que o supervisor faz (e o que NÃO faz)
- **Faz:** a cada 30s (configurável), avalia 5 sinais independentes: IP Tailscale (CLI), IP em `utun*` (ifconfig), processo `--serve` (pgrep), listener TCP efetivo na porta 18766 (lsof), IP persistido em `mac.json` (leitura).
- Classifica: `healthy` (nada errado) · `degraded` (mac.json stale ou CLI sem IP, mas socket vivo) · `critical` (processo vivo sem listener, ou sem listener e sem Tailscale).
- Recupera **somente** no estado `critical` e **somente** com `--recover`: `launchctl kickstart -k gui/501/local.horeclaude.universal` (reinicia o serviço pelo caminho oficial; não edita plist, binário ou config).
- **Não faz:** nunca edita `mac.json`/`sessions.json`, nunca toca em binário/`app.asar`/LaunchAgent, nunca invalida sessões, nunca reinicia por degradação (evita loop quando o IP muda mas o socket ainda está ok).

## Por que externo e não interno
- O Core não tem fonte disponível (BLOCKED — `PHASE2B_ETAPA1_BLOQUEIO.md`); um watchdog interno exigiria recompilar o binário.
- O supervisor externo usa apenas interfaces estáveis do sistema (lsof, ifconfig, CLI Tailscale, launchctl) — nada acoplado ao formato interno do Core.
- Quando a fonte chegar, o watchdog interno (ver `HORECLAUDECORE_RESILIENCE_PHASE2B.md` §6) pode substituir o supervisor; até lá, ele é a única defesa viável.

## Máquina de estados
```
HEALTHY ── issue transitória ──▶ DEGRADED ── resolve ──▶ HEALTHY
   │                                  │
   │                                  └── persiste > N ciclos ──▶ CRITICAL ──(kickstart)──▶ HEALTHY?
   └── processo vivo sem listener ────▶ CRITICAL (kickstart imediato)
```
Backoff simples: kickstart no máximo a cada ciclo (30s) e só em `critical`; em `degraded` o supervisor apenas registra — o IP stale em `mac.json` é corrigido pelo próximo ciclo do Core (se o Reparar rodar) ou pelo próprio kickstart quando virar crítico.

## Segurança
- Leitura apenas; escrita apenas via `launchctl kickstart` (caminho oficial do launchd).
- `sessions.json` nunca lido além de existência; auth/tickets intocados.
- Não cria listeners, não faz bind, não expõe portas.

## Como usar (apenas em ambiente isolado/teste)
```bash
python3 supervisor.py --once            # avaliação única (read-only)
python3 supervisor.py --once --json     # saída JSON para scripts
python3 supervisor.py --interval 30     # loop contínuo (sem --recover: só loga)
python3 supervisor.py --interval 30 --recover --dry-run   # simula recuperação
python3 test_supervisor.py              # testes simulados (mockados) + smoke
```
**Instalação como serviço (LaunchAgent próprio) NÃO foi feita** — requer autorização expressa, pois criaria um novo LaunchAgent no Mac.
