# HORECLAUDECORE — QUADRO DE PROGRESSO (PHASE 2B)
**Atualizado:** 30/12/2026 · **Mandato:** execução autônoma contínua (bloqueio de fonte ≠ encerramento) · **Restrições:** só leitura no diagnóstico; nada de produção modificado; implementações só em workspace isolado.

## Legenda de estados
- **DONE** — concluído e comprovado.
- **IN PROGRESS** — execução em andamento.
- **BLOCKED** — impedimento externo específico (não encerra as demais frentes).
- **PENDING** — ainda não executado.

## Quadro

| Frente / Etapa | Estado | Evidência / Observação |
|---|---|---|
| Diagnóstico do incidente (processo vivo sem socket, IP stale) | **DONE** | `lsof` sem socket, `mac.json` IP antigo, launchd `last exit code=1`, runs=2 — auditado em 29–30/12 |
| Recuperação operacional via Reparar oficial | **DONE** | Listener `100.118.102.1:18766` confirmado; `/list`, `/frame`, pareamento validados pelo vídeo do iPhone |
| Auditoria técnica do binário (7 perguntas) | **DONE** | `auditoria-horeclaudecore.md` |
| Estudo de resiliência do bind (v1) | **DONE** | `estudo-resiliencia-bind.md` |
| Relatório Phase 2B (resiliência) | **DONE** | `HORECLAUDECORE_RESILIENCE_PHASE2B.md` (12 seções) |
| Etapa 1 — reprodução do build (fonte Go) | **BLOCKED** | Fonte inexistente local/GitHub/transcrições; SSH Horebox-1 rejeitado. Ver `PHASE2B_ETAPA1_BLOQUEIO.md` |
| Frente A — LaunchAgent e ciclo de vida | **DONE** | Plist: KeepAlive{SuccessfulExit=false}, RunAtLoad, ThrottleInterval=10, minimum runtime=10. Ciclo de vida auditado (launchd só observa exit) |
| Frente B — Tailscale e recuperação do bind (mecanismo externo) | **DONE** | Mecanismo externo implementado e validado: `horeclaude-supervisor/supervisor.py` (7/7 testes simulados, smoke real healthy) |
| Frente C — Mecanismos oficiais e frontend | **DONE** | Reparar oficial, endpoints/pareamento, frontend mapeados; nenhum `app.asar` tocado |
| Frente D — Arquitetura do supervisor externo | **DONE** | `horeclaude-supervisor/DESIGN.md` + implementação isolada (não instalada como serviço) |
| Frente E — Testes reproduzíveis | **DONE** | `PLANO_TESTES.md` (simulados executados; reais R1–R6 pendentes de autorização; T1–T10 dependem da fonte) |
| Solicitação formal ao gepeto | **DONE** | `SOLICITACAO_GEPETO.md` pronto para enviar |
| Watchdog interno (no Core) | **BLOCKED** | Depende da fonte Go do gepeto |

## Bloqueio principal (não encerra as frentes)

- **Problema:** fonte Go do `horeclaude` (v0.13) indisponível.
- **Dependência necessária:** repositório do gepeto (código + build/assinatura).
- **Tentativas:** repo local, GitHub (`gh` + `search code`), tarball (é HoreRoute), transcrições, `mdfind`/`find`, caches de build, Time Machine (indisponível), backups locais (nenhum), SSH ao Horebox-1 (chave rejeitada), outros repos do usuário.
- **Alternativas:** supervisor externo (Frentes B/D) — recupera o bind sem a fonte; solicitação formal ao gepeto.
- **Etapas que continuam sem a fonte:** todas as Frentes A–E.

## Regras do mandato
- Diagnóstico inicialmente somente leitura; implementações só em workspace isolado.
- Checkpoints antes de qualquer implementação autorizada.
- Nada de produção modificado (app.asar, binário, LaunchAgent, auth, sessões, VPN).
- Condição de encerramento: todas as frentes independentes concluídas + limitações restantes documentadas + fonte recuperada ou indisponibilidade formalmente registrada.
