<!--
  HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
  código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
  Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
-->
# Acesso ao painel e reset de login (HoreLLM)

> Leia isto antes de começar. São 2 minutos.

## 1. Primeiro acesso — usuário e senha prontos

O painel do HoreLLM não pede e-mail. Ele tem uma **conta padrão**, como o admin
de um modem/roteador (Huawei, Intelbras etc.):

| Campo | Valor |
|---|---|
| **Usuário** | `HoreUser` |
| **Senha** | `HorePwd` |

Isso está no código em `server/src/services/auth.ts`:

```ts
export const HORELLM_DEFAULT_USER = 'HoreUser';
export const HORELLM_DEFAULT_PASSWORD = 'HorePwd';
```

**Como funciona:** na primeira vez que o servidor sobe com o banco vazio, ele
cria essa conta sozinho (`seedDefaultHoreAccount`) e imprime no log:

```
[HoreLLM] First-run login: HoreUser / HorePwd
```

Se o banco já tem uma conta sua, o HoreLLM **não sobrescreve** nada.

### Trocar depois

Depois de entrar, você pode trocar a senha e o usuário no próprio painel
(Configurações → Segurança → Alterar senha / Alterar usuário). O campo que o
upstream chamava de "e-mail" agora é **Usuário** — qualquer nome serve (não
precisa ter `@`).

## 2. Esqueceu o usuário/senha? — o "botão de reset"

É a mesma ideia do **furinho do reset** do modem: você precisa de acesso ao
computador onde o HoreLLM roda, e um reinício especial devolve o acesso.

**O que o reset faz:**

1. Zera o login para `HoreUser` / `HorePwd`.
2. **Derruba todas as sessões abertas** (todo mundo precisa entrar de novo).
3. **Não mexe** em chaves de provedor, modelos, cotas, configurações nem
   histórico.

**Como fazer** — três jeitos, todos com o mesmo efeito:

**1. Botão no painel (o mais fácil).** Na tela de login, clique em
**"Resetar acesso (login de fábrica)"**. Ele também aparece dentro de
*Esqueceu a senha?*. Só funciona no computador onde o HoreLLM roda: quem chega
pela rede/internet recebe "só pode ser feito no próprio computador". Depois do
reset, o painel já abre logado — troque a senha.

**2. Flag no servidor (o "furinho do reset").**

```bash
HORERESET=1 node server/dist/index.js
```

Ou, mais simples:

```bash
bash scripts/horellm-reset-login.sh
```

No Docker:

```bash
docker compose run --rm -e HORERESET=1 freellmapi
```

**3. Arquivo de configuração.** No config declarativo (`FREEAPI_CONFIG_PATH` /
`FREEAPI_CONFIG_JSON`), ponha `"resetLogin": true` — o reset vai no boot em
que o campo estiver presente. Remova (ou ponha `false`) depois de um boot.

```json
{ "resetLogin": true }
```

Depois entre com **HoreUser / HorePwd**, troque a senha e reinicie o servidor
**sem** `HORERESET=1` / sem `resetLogin` (deixando a flag no ambiente, reseta a
cada boot).

### Onde o reset está no código

| Arquivo | O que faz |
|---|---|
| `server/src/services/auth.ts` | `HORELLM_DEFAULT_USER`, `HORELLM_DEFAULT_PASSWORD`, `seedDefaultHoreAccount()`, `resetToDefaultHoreAccount()` |
| `server/src/index.ts` | No boot: `HORERESET=1` chama o reset; senão, na primeira vez, chama o seed e loga o login |
| `server/src/routes/auth.ts` | `POST /api/auth/reset-default` — o botão do painel (só mesma máquina → 403 fora) |
| `server/src/services/declarative-config.ts` | `resetLogin: true` no config declarativo |
| `client/src/components/auth-gate.tsx` | Botões "Resetar acesso" no login e em "Esqueceu a senha?" |
| `scripts/horellm-reset-login.sh` | Atalho que sobe o servidor com a flag, espera o reset e encerra |

## 3. Por que não é um risco?

- O reset e o login padrão são **locais**: só quem está no computador do
  servidor consegue rodar `HORERESET=1` ou ler o banco.
- A conta continua protegida pelo bloqueio por tentativas repetidas
  (5 erros → bloqueio de 15 minutos) e as sessões são tokens opacos.
- **Recomendação:** troque `HorePwd` depois de entrar. Se alguém acessar o
  painel antes de você trocar a senha, é só rodar o reset de novo.
- Este é o mesmo modelo de ameaça do upstream (single-user, local-first):
  o app não deveria ficar exposto à internet sem proteção extra.

## 4. Relay / Docker / desktop

- **Desktop (Electron):** entra sozinho (`desktop-session`), o formulário não
  aparece. O login `HoreUser`/`HorePwd` é para o dashboard no navegador.
- **Docker:** o reset é `docker compose run --rm -e HORERESET=1 freellmapi`.
- **LAN:** se você expôs o painel para a rede (`HOST_BIND=0.0.0.0`), um
  terceiro na lan pode tentar `HoreUser`/`HorePwd`. Troque a senha **antes**
  de expor, ou restrinja a `127.0.0.1`.
