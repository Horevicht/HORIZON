# HORECLAUDECORE — PHASE 2B / ETAPA 1 — BLOQUEIO DE FONTE
**Data:** 30/12/2026 · **Status:** Etapa 1 bloqueada — fonte Go do HoreClaudeCore não localizada.

## O que foi procurado (30/12/2026, somente leitura)

| Local | Resultado |
|---|---|
| Repo local `~/Documents/Codex/2026-12-28/dale-quero-dirmir` (remote `git@github.com:Horevicht/HoreClaude.git`) | Só HoreRoute Python: `src/HoreRoute-Slots.py`, `installer/`, `release/HoreRoute-1.0.1.pkg`. Branches: `main`, `wake-on-lan-horebox`. |
| GitHub `Horevicht/HoreClaude` (via `gh`) | Mesma árvore (só HoreRoute). `gh search code 'listenPrivate'` → nenhum resultado. |
| Tarball `outputs/horeclaude-1.0.1-source.tar.gz` | É o **HoreRoute** 1.0.1 (nome enganoso), não o Core Go. |
| Transcrições Claude Code (`~/.claude/projects/`) | Só citações do próprio audit e do brief. Nenhum código Go do Core (nenhum `bind_darwin.go`, `listenPrivate`, `hc_bridge` como código). |
| `mdfind`/`find` por `*.go`, `go.mod`, `bind_darwin.go`, `HoreClaude.go` | Nada. |
| Outros repos do GitHub (`Horevicht/*`) | `HORE-SKILLS`, `HoreLLM` (fornecedor de modelos), `echo-dot-assist-C78MP8`, `Mini-Me`, `HoreScan` — nenhum contém o Go do HoreClaudeCore. |
| Horebox-1 (máquina Windows, `100.67.156.66`, tailnet) | SSH rejeitado: `Permission denied (publickey,password,keyboard-interactive)` — não há chave autorizada. |
| Disco local (Downloads, Desktop, Documents) | Nada de fonte Go. |

## Conclusão

A fonte Go do HoreClaudeCore (módulo `horeclaude`, `bind_darwin.go`, `tailscale.go`, `server.go` etc.) **não está nesta máquina nem no GitHub público**. O binário instalado é a única cópia — e a única via de recuperação é o repo `horeclaude` do **gepeto** (quem o compilou).

## O que precisa chegar do gepeto (pedido pronto)

- O repositório Go completo do módulo `horeclaude` (v0.13 ou superior), com os arquivos: `server.go`, `reader.go`, `send.go`, `uploads.go`, `bridge_darwin.go`, `bind_darwin.go`, `tailscale.go`, `setup.go`, `private.go`, `common.go`, `HoreClaude.go`, `HoreClaude.json`, o `HoreClaudeKit.dylib` (Objective-C) e o `Info.plist`.
- Como ele compila/assina o bundle hoje (script de build, `codesign` adhoc, `go build` com `-tags netgo,osusergo -trimpath`, go1.26.6, CGO_ENABLED=1).
- Como ele publica/atualiza (`HoreClaude.app` em /Applications, LaunchAgent gerado por `setup.go`).

## Próximo passo (após receber a fonte)

1. Clonar em workspace isolado e reproduzir o build da v0.13 (critério de aceite da Etapa 1).
2. Etapas 2–6 do plano em `HORECLAUDECORE_RESILIENCE_PHASE2B.md` §7/§8.

**Nada foi implementado; nenhum componente foi modificado. Esta nota é apenas o registro do bloqueio da Etapa 1.**
