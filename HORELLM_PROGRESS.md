# HORELLM — Registro de Progresso

> Acompanhamento oficial da missão de engenharia. Atualizado a cada ciclo
> significativo. Datas no formato ISO (UTC-3 local).

## 2026-12-30 — Fases 0–2 (concluídas)

**Fase atual:** 2 concluída → 3 (Inteligência) e 9/10 (execução local) pendentes.

### Concluído

| Item | Evidência |
|---|---|
| Checkpoint inicial do repo | commit `8b20d156` — publicado |
| README pt-BR com aviso EXPERIMENTAL | commit `a5539642` — publicado; original preservado em `docs/upstream/README.en.md` |
| Guia de funções em linguagem humana | `docs/pt-BR/guia-funcoes.md` (fontes file:line) |
| Auditoria do upstream (Fase 1) | `docs/pt-BR/auditoria-upstream.md` — classificação A–E por área, números verificados (81 providers, 674 arquivos de teste, 1488 chaves i18n, 320 strings ainda idênticas ao inglês) |
| Reescrita pt-BR em linguagem humana | 93 strings reescritas; `scripts/horellm-ptbr-help.py` reproduzível |

### Testes executados

- `check:i18n`: **PASS** — 61 locales, 1488 chaves (corrigi 2 mismatches de placeholder `{handle}` e `{total}` encontrados pelo validador).
- Testes do client: **PASS** — 106 arquivos, 719 testes.
- `npm ci`: OK (800 pacotes; 30 vulnerabilidades registradas para a Fase 5).

### Problemas encontrados

- **Push para GitHub foi bloqueado intermitentemente** pelo classifier de permissões (erros transitórios de estágio 2). Continuo trabalhando local e retento nos ciclos seguintes — o commit `a5539642` só foi ao ar depois do `5ba001d7`.
- Classificador bloqueou comandos de inspeção do perfil do HoreRoute (credenciais do usuário) — respeitei e não abri os arquivos.

### Próximas ações

1. Fase 3/4: melhorias de inteligência e confiabilidade (diagnóstico visível, modo degradado) — com testes comparativos.
2. Fase 6: build do server + client e suíte completa do servidor.
3. Fases 9/10: executar localmente e abrir o app na tela (evidência obrigatória).

---

## 2026-12-30 — Fase 0: Reconhecimento e proteção (CHECKPOINT INICIAL)

**Fase atual:** 0 → transição para Fase 1 (auditoria).

### Estado encontrado (checkpoint)

| Item | Estado |
|---|---|
| Repositório | `github.com/Horevicht/HoreLLM` — fork público, permissão ADMIN do usuário |
| Branch | `main`, limpo, sem alterações locais não commitadas |
| HEAD inicial | `f1025063` — "Add opt-in Stackbilt images…" (idêntico ao upstream `tashfeenahmed/freellmapi` em 30/12) |
| Upstream | Adicionado remote `upstream` (tashfeenahmed/freellmapi) para rastreabilidade; HEAD upstream era `70b6eb3d` |
| Node local | v26.15.1 (`.nvmrc` pede 22 — divergência registrada; `npm ci` funcionou mesmo assim) |
| npm | 11.21.3 |
| Dependências | `npm ci` OK — 800 pacotes; **30 vulnerabilidades** (16 moderate, 11 high, 3 critical) — a tratar na Fase 5 |
| Estrutura | Monorepo npm workspaces: `server` (Express, SQLite, :3001), `client` (React+Vite dashboard), `cli` (setup CLIs), `desktop` (Electron), `shared` (types) |
| Guia de referência | `HORELLM-GUIA-FUNCOES.md` (produzido nesta sessão a partir do código, com fontes citadas) será incorporado em `docs/pt-BR/` |

### Alterações implementadas nesta etapa

- Nenhuma alteração em código ainda (fase de reconhecimento).

### Problemas registrados

- Node local (26) ≠ `.nvmrc` (22). Monitorar falhas de build/teste por causa disso.
- 30 vulnerabilidades em dependências (a auditar na Fase 5; não rodar `npm audit fix` cegamente — pode quebrar build).

### Próximas ações

1. Fase 1: consolidar auditoria do upstream (código, não README) em `docs/pt-BR/auditoria-upstream.md` com classificação A–E.
2. README.md pt-BR com aviso EXPERIMENTAL (preservando o original em `docs/upstream/`).
3. Locale pt-BR: reescrever seções-chave + preencher blocos esquecidos em inglês.
4. Identidade visual HoreLLM.
5. Camada de ajuda contextual.
6. Builds, testes, execução local e abertura na tela.
