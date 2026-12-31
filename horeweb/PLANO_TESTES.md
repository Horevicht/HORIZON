# Plano de testes de resiliência — HoreClaudeCore / Supervisor
**Natureza:** separação clara entre simulados, ambiente isolado e reais. Nada destrutivo em produção.

## A. Testes simulados (mockados) — executados
`horeclaude-supervisor/test_supervisor.py` — 7/7 PASS (30/12/2026):
- healthy: estado healthy + listener_ip correto
- mac.json stale (IP antigo) + listener vivo → degraded (não crítico)
- processo vivo sem listener (o bug original) → critical
- Tailscale sem IP + listener vivo → degraded
- Tailscale sem IP + sem listener → critical
- recover dry-run retorna True sem executar launchctl
- (smoke real) `python3 supervisor.py --once --json` → healthy no ambiente atual

## B. Testes em ambiente isolado — executados
- Supervisor rodando contra o sistema real (read-only, `--once`): detecta `healthy`, `100.118.102.1` em utun4 + listener, probe HTTP 403 (socket vivo) vs 127.0.0.1 fechado.
- Checkpoint baseline `.bak-1.0` (mac.json/sessions.json) antes de qualquer implementação.

## C. Testes reais — PENDENTES (requerem autorização + riscos)
| # | Cenário | Como | Critério |
|---|---|---|---|
| R1 | Mudança de IP Tailscale | Renomear/recriar node via Tailscale admin | Supervisor detecta `mac_json_ip_stale`/`listener_on_wrong_ip`; Core rebind via Reparar ou kickstart |
| R2 | Queda temporária da VPN | `tailscale down` no Mac | Supervisor → critical; sem loop; recupera ao `up` |
| R3 | Processo vivo sem listener (regressão) | Fechar o listener de teste (ambiente isolado) | Supervisor detecta e (com --recover) kickstart |
| R4 | Reinicialização do processo | `launchctl kickstart -k` | Serviço volta saudável, sessões intactas |
| R5 | Persistência após reboot | Reboot do Mac | LaunchAgent sobe (RunAtLoad), listener no IP vigente |
| R6 | Indisponibilidade do endpoint | Portas bloqueadas (n/a) | Probe HTTP marca socket morto; não derruba auth |

## D. Testes dependentes da fonte Go — BLOCKED
T1–T10 do `HORECLAUDECORE_RESILIENCE_PHASE2B.md` §8 (rebind atômico, swap, backoff, goroutine órfã, etc.) — só com o repo do gepeto.

## E. Testes de regressão do incidente (pós-recuperação)
- `lsof -nP -iTCP:18766 -sTCP:LISTEN` → `100.118.102.1:18766 (LISTEN)` ✅ (30/12)
- `launchctl print gui/501/local.horeclaude.universal` → runs=1, never exited ✅
- Vídeo iPhone 02:12 → /list, /frame, pareamento funcionais ✅
