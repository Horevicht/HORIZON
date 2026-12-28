# HoreClaude
HoreCláudio = Claude Desktop + HoreRoute + FreeLLMAPI + Tailscale

O HoreRoute roda no seu Mac. Ele reduz o histórico, as instruções e a lista de ferramentas que acompanham cada mensagem do Claude Desktop. Depois envia o pedido para a rota que você escolheu.

**[Comece pelo guia de instalação](docs/GUIA-LEIGO.md)** · [Baixar HoreRoute 1.0.1 para Mac (.pkg)](https://raw.githubusercontent.com/Horevicht/HoreClaude/main/release/HoreRoute-1.0.1.pkg) · [SHA-256](release/HoreRoute-1.0.1.pkg.sha256)

## Como começar

1. Instale [Python 3.9 ou mais recente](https://www.python.org/downloads/macos/) e [Claude Desktop](https://claude.com/download). Pule o que já tiver.
2. Para começar com **HoreAUTO**, instale o [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/releases/latest), configure um provedor e teste no Playground. Copie a chave unificada. Pode pular Ollama e Tailscale.
3. Abra o pacote. Depois, no Finder, abra **Aplicativos → Configurar HoreRoute**. Cole a chave e pressione Enter. Pressione Enter de novo para pular o HoreBox.
4. O Finder vai mostrar `HoreRoute.json`. [Importe o perfil no Claude](docs/GUIA-LEIGO.md#4-importe-o-perfil-no-claude) e teste uma conversa.

O pacote contém o HoreRoute e o configurador. Cada usuário precisa providenciar os aplicativos externos e as próprias credenciais. **Guarde o perfil em segredo.** As rotas FreeLLM enviam conteúdo aos provedores configurados, sujeitos a limites e eventuais cobranças.

## Qual opção escolher

| No Claude | Destino | Quando usar |
| --- | --- | --- |
| HoreAUTO | FreeLLMAPI · `auto` | Primeiro teste e seleção automática |
| HoreAMD | FreeLLMAPI · `auto:amd` | Quando a rota AMD estiver disponível |
| HoreNVIDIA | FreeLLMAPI · `auto:nvidia` | Quando a rota NVIDIA estiver disponível |
| HoreOLLAMA | Ollama · `gemma4:12b` | Neste Mac ou no HoreBox pela rede privada |

Esses nomes identificam rotas. O modelo efetivo depende do serviço de destino. A compactação pode cortar detalhes e afetar respostas ou ferramentas.

## Compatibilidade e testes

O instalador declara macOS 12 ou superior em Intel de 64 bits e Apple Silicon. Os aplicativos externos podem exigir versões mais recentes. **Pacote sem assinatura Developer ID e sem notarização.** Confira a origem antes de abrir.

A versão 1.0.1 passou nos oito testes automatizados, com servidores simulados. Ainda falta validar a instalação completa e a conversa real em Macs limpos de ambas as arquiteturas.

[Como o contexto é reduzido](docs/ARQUITETURA.md) · [Resolver problemas ou desinstalar](docs/OPERACAO.md) · [Compilar e testar](docs/COMPILACAO.md)
