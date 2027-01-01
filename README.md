# HORIZON

**HORIZON** é uma infraestrutura operacional unificada para roteamento inteligente de modelos de IA, bridges de compatibilidade Anthropic/OpenAI, gestão de memória persistente e acesso remoto seguro via Tailscale — tudo empacotado em um ecossistema nativo moderno (Electron, React, Express, Python).

---

## 🚀 O que é o HORIZON?

O **HoreBRIDGES** é o aplicativo desktop central do ecossistema HORIZON. Ele centraliza em uma única interface limpa:
- **HoreBRIDGES**: Hub de pontes e provedores (Anthropic, agentes, análise).
- **HoreLLM**: Playground em tempo real e roteamento de modelos (Chat, Imagem, Vídeo, Áudio, Embeddings, Busca, Decisão, Fusão).
- **HoreAPI**: Gestão centralizada de chaves e provedores com failover automático.
- **HoreRoute**: Gateway local (HoreBridge) com status ao vivo, histórico de requisições, perfis de roteamento para o Claude Desktop e ferramentas de configuração guiada.
- **HoreScale**: Integração nativa para acesso remoto seguro via **Tailscale** (descoberta de nós, URLs de endpoint OpenAI/Anthropic/Dashboard e suporte a LAN remota).
- **HoreConfig**: Configurações gerais, atualizações automáticas OTA (Over-The-Air) e salvamento/restauração via Memory Card ("Save Supremo").

---

## 🛠️ Guia de Instalação e Passo a Passo

### 1. Requisitos
- **macOS 12+** (Intel ou Apple Silicon - arm64)
- **Claude Desktop** (com o modo de desenvolvedor habilitado para inferência de terceiros)
- **Node.js 18+** e **Python 3.9+** (para desenvolvimento local)

### 2. Executando o HORIZON Desktop
Você pode baixar a versão mais recente diretamente na aba de [Releases](https://github.com/Horevicht/HORIZON/releases/latest) (dmg/zip para macOS arm64).

Para rodar a partir do código-fonte (monorepo):
```bash
# Clone o repositório
git clone https://github.com/Horevicht/HORIZON.git
cd HORIZON/app

# Instale as dependências
npm install
cd desktop && npm install
cd ../server && npm install
cd ../client && npm install

# Inicie o modo de desenvolvimento
npm run dev
```

### 3. Configurando o Claude Desktop (HoreRoute)
1. No Claude Desktop, vá em **Help → Troubleshooting → Enable Developer Mode**.
2. Abra **Developer → Configure Third-Party Inference…**.
3. Escolha **Import configuration…** e selecione o arquivo gerado pelo HORIZON (`HoreRoute.json`, localizado em `~/Library/Application Support/HoreBRIDGES/`).
4. Clique em **Apply Changes** e **Relaunch now**.

---

## 📦 Estrutura do Repositório

- `app/` — Aplicação principal (Electron desktop, servidor Express, cliente React)
- `bridge/` — `HoreBridge.py` (gateway proxy supervisionado em `127.0.0.1:31416`)
- `horeclaude/` — Utilitários e documentação de roteamento herdados
- `horeweb/` — Módulos web e supervisores de suporte
- `horedot/` — Satélite de voz (referência)
- `pet/` — Pet neural (referência)
- `horbrain/` — Memória e observações (referência)
- `docs/` — Documentação técnica e decisões de arquitetura (ADRs)

---

## 🛡️ Licença
Copyright © 2026 Horevicht. Todos os direitos reservados.

Distribuído sob a **PolyForm Noncommercial License 1.0.0** — uso pessoal, educacional e de pesquisa é permitido; uso comercial não. Veja [`LICENSE`](LICENSE) para os termos completos.

### Base upstream (FreeLLMAPI)

O `app/` (HoreBRIDGES) foi construído sobre o [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/) de Tashfeen Ahmed, a partir do `main` do upstream no commit `70b6eb3d` (o mesmo ponto de partida registrado em `app/HORELLM_PROGRESS.md`) e das releases dele, sob a licença **MIT** — cujo aviso está preservado em [`app/LICENSE`](app/LICENSE). O inventário do que é herdado vs. o que é adição do HORIZON, com os cabeçalhos nos arquivos herdados, está em [`app/NOTICE`](app/NOTICE). O texto do MIT é permissivo: qualquer pessoa pode buscar diretamente a fonte original no repositório do autor e fazer o mesmo uso que o HORIZON fez (obter cópia, modificar, distribuir, sublicenciar, vender).

O que o **HORIZON** adiciona sobre essa base é obra de Horevicht e fica sob a PolyForm Noncommercial 1.0.0: o produto HORIZON (HoreRoute, HoreScale, HoreMemoryCard, configuração guiada, ícones, bandeja, i18n, abas e roteamento próprio) e os demais módulos do monorepo (`bridge/`, `horeweb/`, `horedot/`, `pet/`, `horeclaude/`, `horbrain/` — ressalvadas as licenças de origem de cada fork).
