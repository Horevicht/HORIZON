<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# HoreLLM

> ⚠️ **EXPERIMENTAL — AINDA EM DESENVOLVIMENTO** ⚠️
>
> O HoreLLM é um projeto experimental, em desenvolvimento ativo. Funcionalidades, configurações, integrações e comportamentos podem sofrer alterações sem aviso prévio.
>
> Não é recomendado utilizá-lo como infraestrutura crítica ou depender dele para operações que exijam disponibilidade garantida.
>
> **Utilize por sua conta e risco.**

**Um único endpoint OpenAI-compatível para dezenas de provedores de LLM.** O HoreLLM é um **fork independente e experimental** do [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/) de Tashfeen Ahmed (licença MIT, ver [`LICENSE`](LICENSE)), baixado do `main` do upstream (commit `70b6eb3d`) e das releases — **não** é um produto oficial do projeto upstream. A infraestrutura do gateway (roteamento, fallback, cotas, criptografia) é herdada do upstream e mantida compatível; o que é próprio do HoreLLM está listado em [O que é do HoreLLM](#o-que-é-do-horellm).

---

## O que é o HoreLLM

Um programa que você deixa rodando na sua máquina e que empilha as versões gratuitas de dezenas de serviços de inteligência artificial atrás de **uma única porta** (`http://localhost:3001`). Você aponta seus apps (Claude Code, Aider, Open WebUI, qualquer ferramenta que fale a linguagem da OpenAI) para essa porta — e o HoreLLM escolhe, a cada pedido, qual serviço gratuito vai responder, com o que sobra de limite, e troca para o próximo se um falhar.

A diferença do HoreLLM: **explicar cada função em linguagem que uma pessoa comum entende**, para que ela saiba se vale a pena ativar ou não. O guia completo está em [`docs/pt-BR/guia-funcoes.md`](docs/pt-BR/guia-funcoes.md).

## O que é do HoreLLM

| Área | O que o HoreLLM adiciona |
|---|---|
| Documentação | Guia de funções em linguagem humana, guias em pt-BR, decisões arquiteturais |
| Interface | Locale pt-BR revisado em linguagem natural (sem tradução literal) |
| Ajuda | Explicações contextuais legíveis, sem paredes de texto |
| Identidade | Identidade visual própria do HoreLLM |
| Progresso | `HORELLM_PROGRESS.md` com o registro contínuo da missão |

O restante — roteador, fallback, cotas, compressão, Fusion, Decision, embeddings, busca, cache, MCP, analytics, logs, backups, agents — é **herança do upstream**, preservada sem remoção de funcionalidades.

## Requisitos

- Node.js >= 20.18 (o `.nvmrc` do repositório pede `22`; o Node 26 local foi testado e funcionou)
- npm >= 10
- Nada de banco externo: SQLite embutido (better-sqlite3 / node:sqlite)

## Instalar e rodar

```bash
git clone https://github.com/Horevicht/HORIZON
cd HORIZON/app
npm ci
cp .env.example .env          # opcional: o servidor gera a chave de criptografia sozinho fora de produção
npm run dev -w server         # gateway em http://localhost:3001
npm run dev -w client         # dashboard em http://localhost:5173
```

Para build de produção:

```bash
npm run build                 # server + cli + client
node server/dist/index.js
```

O dashboard fica em `http://localhost:3001` quando o client é servido pelo server (`CLIENT_DIST` / build). Em desenvolvimento, o Vite serve o dashboard em `:5173` e fala com o gateway em `:3001`.

### Login do painel (primeiro acesso)

O painel do HoreLLM usa **usuário e senha** — como o admin de um modem/roteador (Huawei, Intelbras etc.). Não precisa de e-mail.

| Campo | Valor |
|---|---|
| **Usuário** | `HoreUser` |
| **Senha** | `HorePwd` |

- O servidor cria essa conta **sozinho** na primeira vez que inicia com o banco vazio e imprime `[HoreLLM] First-run login: HoreUser / HorePwd` no log.
- **Troque a senha** depois de entrar (Configurações → Segurança / Alterar senha). O usuário também pode ser trocado (Alterar usuário).
- Se o banco já tiver uma conta sua, o HoreLLM **não sobrescreve** nada.

### Reset de acesso (o "botão de reset" do modem)

Esqueceu o usuário ou a senha? São **três** jeitos — todos devolvem o login para **HoreUser / HorePwd** e **derrubam todas as sessões abertas**, como o reset de um roteador:

**1. Botão no próprio painel (o mais fácil).** Na tela de login, clique em
**"Resetar acesso (login de fábrica)"** — ou em *Esqueceu a senha?* e use o mesmo
botão. Só funciona no computador onde o HoreLLM roda (quem está na rede/internet
recebe "só pode ser feito no próprio computador"). Depois do reset você já entra
logado; troque a senha.

**2. Flag no servidor (o "furinho do reset").** Reinicie o servidor com `HORERESET=1`
uma vez:

```bash
# pasta do HoreLLM
HORERESET=1 node server/dist/index.js
```

No Docker: `docker compose run --rm -e HORERESET=1 freellmapi` — ou use o script
pronto: `bash scripts/horellm-reset-login.sh`.

**3. Arquivo de configuração.** No config declarativo (`FREEAPI_CONFIG_PATH` /
`FREEAPI_CONFIG_JSON`), coloque `"resetLogin": true` — o servidor aplica o reset
no boot em que o campo estiver presente. Remova (ou ponha `false`) depois de um
boot:

```json
{ "resetLogin": true }
```

> Depois de subir com `HORERESET=1` ou `"resetLogin": true`, entre com **HoreUser / HorePwd**, troque a senha e reinicie o servidor **sem** a flag (deixando a flag no ambiente, ele reseta de novo a cada boot).
>
> O reset só é possível **localmente** (quem tem o servidor). Ele está sempre no código: `server/src/services/auth.ts` (`HORELLM_DEFAULT_USER`, `HORELLM_DEFAULT_PASSWORD`, `seedDefaultHoreAccount`, `resetToDefaultHoreAccount`), `server/src/index.ts`, `server/src/routes/auth.ts` (`POST /api/auth/reset-default`) e `server/src/services/declarative-config.ts` (`resetLogin`).

## Estrutura

```
server/    Express + SQLite: gateway, roteador, cotas, providers, rotas
client/    React + Vite: dashboard (pt-BR, i18n)
shared/    Tipos compartilhados (Platform, etc.)
cli/       CLIs de setup de agentes (setup-*, keys, mcp)
desktop/   App Electron
docs/      Documentação (pt-BR própria + upstream preservado)
```

## Documentação

- [Guia de funções em linguagem humana](docs/pt-BR/guia-funcoes.md) — o que cada recurso faz, em português
- [Acesso ao painel e reset de login](docs/pt-BR/acesso-e-login.md) — HoreUser / HorePwd e o reset
- [Auditoria do upstream](docs/pt-BR/auditoria-upstream.md) — o que está funcional, testado, parcial
- [Decisões arquiteturais](docs/architecture/decisions/)
- [Documentação original do upstream](docs/upstream/README.en.md) e [docs/en/](docs/en/README.md)
- [Progresso da missão](HORELLM_PROGRESS.md)

## Licença

MIT — herdada do upstream. O HoreLLM é um fork independente; consulte [LICENSE](LICENSE).
