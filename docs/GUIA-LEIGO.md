# Instalar o HoreClaude no Mac

Se é a primeira vez, escolha **HoreAUTO**. Dá para começar sem HoreBox e sem Tailscale. Você precisa poder instalar aplicativos no Mac.

## 1. Prepare os aplicativos

- [Baixe o Python para macOS](https://www.python.org/downloads/macos/). Escolha o instalador **macOS 64-bit universal2** compatível com seu Mac. Abra e conclua a instalação. Pule se já tem Python 3.9 ou mais recente.
- [Baixe o Claude Desktop](https://claude.com/download) e coloque em Aplicativos, caso ainda não esteja lá. É preciso ter acesso à configuração de inferência de terceiros.
- [Baixe o FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/releases/latest) para macOS. Em ** → Sobre Este Mac**, se aparecer “Chip Apple”, use arm64. Se aparecer “Processador Intel”, procure x64 ou x86_64. Uma versão universal atende aos dois. Se só vai usar Ollama, pule o FreeLLMAPI e veja a etapa 5.

### Entenda as duas chaves do FreeLLMAPI

1. Abra o FreeLLMAPI. Em **Keys**, escolha um provedor disponível para você. Crie sua conta no site desse provedor, gere uma chave de API e cadastre-a na ficha dele no FreeLLMAPI. Confira a cota e o preço do provedor antes de usar.
2. Abra o **Playground** do FreeLLMAPI e mande “Responda apenas OK”. Se já funciona, pule o cadastro. Deixe o aplicativo aberto.
3. No painel do FreeLLMAPI, copie a **Unified API Key** (chave unificada). É essa que você vai colar no configurador. A chave do provedor fica no FreeLLMAPI. [Veja o guia do FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/clients/01-agent-clients.md).

## 2. Instale o HoreRoute

[Baixar HoreRoute 1.0.1.pkg](https://raw.githubusercontent.com/Horevicht/HoreClaude/main/release/HoreRoute-1.0.1.pkg)

1. Entre na conta do Mac em que vai usar o Claude. Feche conversas em andamento antes de atualizar.
2. Em **Downloads**, abra o arquivo com dois cliques. Siga **Continuar → Instalar** e autorize com a senha de administrador.
3. Se aparecer um aviso de desenvolvedor não identificado, o pacote ainda não tem assinatura Apple. Só continue se confiar no projeto e tiver conferido o arquivo. Veja [como conferir o download](OPERACAO.md) e a [orientação da Apple](https://support.apple.com/pt-br/102445). Não desative as proteções do Mac.
4. Quando terminar, feche o instalador. O HoreRoute vai iniciar junto com sua conta. O FreeLLMAPI precisa estar aberto para as três rotas dele.

## 3. Conecte o FreeLLMAPI

1. No **Finder → Aplicativos**, dê dois cliques em **Configurar HoreRoute**. O nome pode terminar em `.command`. Vai abrir uma janela do Terminal.
2. Cole a chave unificada com **⌘ V** e aperte **Enter**. A chave fica invisível, inclusive enquanto você cola. Se já configurou ou usa só Ollama, aperte **Enter** para pular.
3. Quando pedir o endereço do HoreBox, pressione **Enter** para pular. Se tiver um servidor, veja a etapa 5. Ao refazer a configuração, um campo vazio mantém o valor anterior.
4. Aguarde a mensagem **HoreRoute ativo**. O Finder vai selecionar o arquivo **HoreRoute.json**. Deixe a janela aberta. O arquivo contém a chave local deste Mac. Não compartilhe nem apague.

## 4. Importe o perfil no Claude

1. Abra o Claude Desktop. Na barra de menus no alto da tela, procure **Developer**. Se estiver oculto, vá a **Help → Troubleshooting → Enable Developer Mode**.
2. Selecione **Developer → Configure Third-Party Inference…**.
3. Abra o seletor de configurações no canto superior direito e escolha **Import configuration…**.
4. Pressione **⇧ ⌘ G**, cole o caminho abaixo e pressione **Enter**. Selecione **HoreRoute.json** e clique em **Abrir**.

   ```text
   ~/Library/Application Support/HoreRoute/Perfis/
   ```

5. Clique em **Apply Changes** e depois **Relaunch now**. Se as opções estiverem bloqueadas, consulte a [documentação do Claude](https://claude.com/docs/third-party/claude-desktop/in-app-configuration). Um Mac gerenciado pode impedir mudanças.
6. Abra uma nova conversa, escolha **HoreAUTO** e envie “Responda apenas OK”. Se só usa Ollama, escolha **HoreOLLAMA**. Receber uma resposta confirma o caminho completo. Ver os quatro nomes confirma apenas o catálogo local.

Se funcionou, já pode conversar. Na próxima vez basta abrir o FreeLLMAPI e o Claude. Se trocou apenas a chave unificada, repita a etapa 3.

## 5. Opcional — Ollama e HoreBox

- **Ollama no mesmo Mac** — instale o [Ollama](https://ollama.com/download/mac), abra o aplicativo e confirme que o modelo `gemma4:12b` está disponível. Para baixar o modelo, execute `ollama pull gemma4:12b` no Terminal do servidor. Confira espaço e memória antes. Use `127.0.0.1` na etapa 3.
- **HoreBox em outra máquina** — instale o [Tailscale](https://tailscale.com/download/mac), entre na rede privada autorizada e confirme com o administrador que o servidor permite acesso ao Ollama na porta 11434. Na etapa 3, digite o nome do servidor ou o IPv4 fornecido, sem porta e sem `http://`. O link público não concede acesso à rede. Mantenha o Ollama restrito à rede de confiança.

Depois, escolha **HoreOLLAMA** no Claude e faça o teste da etapa 4. As mensagens dessa rota vão para a máquina escolhida.

[Algo deu errado? Veja o diagnóstico por sintoma.](OPERACAO.md) · [Voltar ao início](../README.md)
