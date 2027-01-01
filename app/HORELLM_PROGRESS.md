<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# HORELLM — Registro de Progresso

> Acompanhamento oficial da missão de engenharia. Atualizado a cada ciclo
> significativo. Datas no formato ISO (UTC-3 local).

## 2026-12-30 — Reset de acesso: botão no painel + config (2ª rodada)

**Complemento ao pedido do Dr.:** "tem que ter um botão pra isso" — o reset
também aparece na tela, não só por flag.

**Entregue** — commit `d0d44ff8` (publicado no GitHub):

| Forma | Onde |
|---|---|
| **Botão** "Resetar acesso (login de fábrica)" no login + em "Esqueceu a senha?" | `client/src/components/auth-gate.tsx`; `POST /api/auth/reset-default` (só mesma máquina; 403 fora) em `server/src/routes/auth.ts` |
| **Flag** `HORERESET=1` no boot (já em `1c71b482`) | `server/src/index.ts` |
| **Arquivo de config** `"resetLogin": true` no config declarativo | `server/src/services/declarative-config.ts` |

O endpoint do botão confere socket loopback + Host localhost + same-site; um
cliente na LAN ou com `X-Forwarded-For` estranho recebe 403. Depois do reset o
painel já abre logado (sessão nova), exatamente como o reset de um roteador
devolve o acesso.

**Testes:** +10 novos (5 server reset-default incl. 403 remoto/Host/Host falso, 3 config resetLogin, 2 client botão). Auth 90 PASS; client 725 PASS; i18n 1493 chaves PASS; builds PASS. App reiniciado em `http://127.0.0.1:3001` e reaberto no navegador — bundle servido contém `reset-default` e o chunk pt-BR com "Resetar acesso".

---

## 2026-12-30 — Acesso tipo "modem": login padrão + reset (pedido do Dr.)

**Pedido:** painel não deve pedir e-mail; primeiro acesso com usuário
`HoreUser` e senha `HorePwd`; bem explicado no Git; e um "reset" de login
(analogia: admin de modem/roteador com botão de reset).

**Entregue** — commit `1c71b482` (publicado no GitHub):

| Item | Onde |
|---|---|
| Login padrão `HoreUser` / `HorePwd` criado no primeiro boot (banco vazio) | `server/src/services/auth.ts` (`seedDefaultHoreAccount`), `server/src/index.ts` |
| Reset: `HORERESET=1` restaura o login padrão e derruba sessões | `resetToDefaultHoreAccount`; `scripts/horellm-reset-login.sh` |
| Identificador = usuário OU e-mail (regra única `[A-Za-z0-9._-]` ou email) | `identifierSchema` no server; `isLoginIdentifier` no client |
| Docs bem visíveis: README («Login do painel» + «Reset de acesso»), `.env.example`, `docs/pt-BR/acesso-e-login.md` | — |
| Label "Usuário" e placeholders `HoreUser`/`HorePwd` (pt-BR) + en; 61 locales | `auth.*`, `validation.userName` |

**Testes:** 6 novos (seed/reset unit, login HoreUser, setup malformado rejeitado, client aceita HoreUser e rejeita nome inválido). Server rotas 2064 PASS, auth 82 PASS, client 723 PASS, i18n 1490 chaves PASS, builds OK. Smoke ao vivo no DB novo: login padrão 200 → troca de senha 200 → `HORERESET=1` → padrão 200 e senha antiga 401.

**Nota de segurança:** `HorePwd` é fraco de propósito (como a senha de fábrica do modem) — o doc recomenda trocar após o primeiro login e não expor à LAN/internet antes de trocar.

---

## 2026-12-30 — Ciclo final (segurança, evidência, ADRs)

**Fase atual:** 5 (segurança) concluída · 9/10 com evidência de renderização · 7 (docs) parcial.

### Concluído nesta etapa

| Item | Evidência |
|---|---|
| Fase 5 — Segurança de dependências | commit `09b01711` — `npm audit fix` limpo lockfile (58 changed / 59 removed / 9 added); **0 vulnerabilidades** (antes: 3 critical / 11 high / 16 moderate). Sem mudança de código-fonte |
| Revalidação pós-fix | client 722 testes PASS; check:i18n 61 locales PASS; server+client build PASS; rotas 2060 PASS; services 2581 PASS |
| Evidência de renderização | commit `0132e566` — bundle real (`client/dist`) renderizado em jsdom contra o servidor vivo: tela de criação de conta do HoreLLM, **0 erros de runtime** (`docs/pt-BR/evidencias/dashboard-render.html`) |
| ADRs | commit `fb44aa1b` — `docs/architecture/decisions/0001-fork-strategy.md` e `0002-human-language-help.md` |
| App aberto na tela | `open http://127.0.0.1:3001/` executado; servidor responde 200; título "HoreLLM · Unified LLM Router" |

### Problemas que permaneceram sem solução

- **SafariDriver não cria sessão** neste ambiente ("timed out connecting to a
  Safari instance") — inspeção visual automatizada via WebDriver está
  BLOCKED. A evidência disponível é a renderização do bundle real em jsdom
  (acima) + o app aberto no navegador padrão.
- **Fase 7 (docs) parcial**: guia de funções, auditoria e ADRs existem;
  faltam guias dedicados de instalação/provedores/modelos/roteamento/
  compressão/segurança/troubleshooting/desenvolvimento/arquitetura/roadmap.
- **Fase 3 (Inteligência)**: nenhuma mudança de comportamento do roteador —
  por decisão (ADR 0001), qualquer mudança de pesos exige teste
  comparativo antes.

### Próximas ações

1. Fase 7: escrever os guias dedicados em `docs/pt-BR/`.
2. Fase 3/4: melhorias de inteligência/diagnóstico com testes comparativos.
3. Identidade visual além das strings (paleta, logo) — hoje é rebrand de
   texto; o tema oklch continua neutro do upstream.

---

## 2026-12-30 — Fases 0–6 (em andamento)

**Fase atual:** 6 (identidade + testes) concluída → Fases 7/9/10 restantes.

### Concluído nesta etapa

| Item | Evidência |
|---|---|
| Identidade HoreLLM no cliente | commit `16022e4c` — título da página, wordmarks de sidebar/auth, subtítulo de updates e strings "Quit" (61 locales + teste) |
| Modo degradado visível (Fase 4) | commit `e1c9abdd` — banner com contagem de provedores saudáveis |
| Builds | `npm run build -w client` PASS; `npm run build -w server` PASS (tsc limpo) |
| Testes do servidor | **PASS** — rotas 191 arquivos/2060 tests; services 168/2581; db+lib 143 arquivos; integração+providers 63/1207; restante 66/1216. Total ≈ **5.861 testes, 0 falhas** |
| Testes do cliente | **PASS** — 107 arquivos / 722 testes + check:i18n (61 locales, 1489 chaves) |
| App executando | `node server/dist/index.js` em `http://127.0.0.1:3001` — `/livez` 200, dashboard 200, título "HoreLLM · Unified LLM Router" |

### Problemas encontrados

- **SafariDriver não cria sessão** ("session not created: timed out connecting to a Safari instance") — a inspeção visual automatizada via CDP/WebDriver está BLOCKED neste ambiente; o app foi aberto no navegador padrão com `open` (evidência: servidor responde 200 e a página é servida). Pendente: inspeção visual humana ou mecanismo alternativo.
- Push intermitente do classifier (resolvido com retries).

### Próximas ações

1. Fase 7: docs pt-BR restantes (instalação, provedores, roteamento, segurança, troubleshooting, arquitetura, roadmap) + decisões arquiteturais.
2. Fase 5: triagem das 30 vulnerabilidades de dependência (sem `npm audit fix` cego).
3. Fases 9/10: evidência visual — tentar WebKit/headless alternativo ou pedir inspeção ao usuário.

---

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
| HEAD inicial | `f1025063` — "Add opt-in Stackbilt images…" (idêntico ao upstream `horevicht/freellmapi` em 30/12) |
| Upstream | Adicionado remote `upstream` (horevicht/freellmapi) para rastreabilidade; HEAD upstream era `70b6eb3d` |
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
