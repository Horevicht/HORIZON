# Diagnóstico e recuperação

## Confira o download

Abra o Terminal e cole o comando abaixo se o pacote estiver em Downloads.

```sh
shasum -a 256 "$HOME/Downloads/HoreRoute-1.0.1.pkg"
```

Compare os 64 caracteres com o [SHA-256 publicado](../release/HoreRoute-1.0.1.pkg.sha256). Se houver diferença, descarte o arquivo. A comparação confirma que os arquivos coincidem. O pacote ainda não tem assinatura Developer ID nem notarização. Se o Mac avisar sobre software malicioso ou arquivo danificado, pare.

## Encontre o sintoma

| Sintoma | O que fazer |
| --- | --- |
| Instalador falhou | Confirme que a conta está conectada à tela do Mac e que instalou Python 3.9+ do python.org. Reabra o pacote. |
| Configurador fecha ou não acha o Python | Instale o Python para macOS e abra o configurador novamente. |
| Não vejo as quatro opções | [Refaça a importação](GUIA-LEIGO.md#4-importe-o-perfil-no-claude) e confirme que o endereço no Claude é `http://127.0.0.1:31416/`. |
| Erro 401 | Se o catálogo não abre, reimporte o perfil atual. Se só a conversa falha, atualize a chave unificada em **Configurar HoreRoute** e confira a chave do provedor no FreeLLMAPI. |
| Erro 503 pedindo configuração | Abra **Configurar HoreRoute** e cole a chave unificada. Enter sozinho preserva a configuração anterior. |
| Erro 502 em HoreAUTO | Abra o FreeLLMAPI neste Mac e teste o Playground. A porta dele é 31415. |
| HoreAUTO funciona, AMD ou NVIDIA falha | Confirme se o FreeLLMAPI aceita a rota e se há credenciais, modelos e cota para esse provedor. |
| HoreOLLAMA falha | Confira o endereço, o Tailscale quando necessário, a porta 11434 e a presença de `gemma4:12b` no servidor. |
| A conversa esqueceu um detalhe | Repita o requisito na última mensagem e divida textos longos em pedidos menores. |

## Reiniciar e conferir o serviço

A maneira simples de reconfigurar e reiniciar é abrir **Configurar HoreRoute** e pressionar Enter duas vezes. Para ver o estado técnico, use o Terminal.

```sh
launchctl print "gui/$(id -u)/local.horeroute.slots" | grep -E 'state =|pid ='
lsof -nP -iTCP:31416 -sTCP:LISTEN
tail -n 20 "$HOME/Library/Application Support/HoreRoute/gateway.log"
```

Procure `running`, `127.0.0.1:31416` e o código HTTP. Outra instância na mesma porta impede a partida. O registro `DIAG IN` mostra bytes após o ajuste, mensagens e ferramentas. `DIAG OUT` pode exibir os tokens informados pelo provedor no fluxo de resposta. Um campo vazio significa ausência dessa medição. Nunca publique os arquivos de configuração.

## Atualização e recuperação

Instale por cima e abra o configurador. O perfil e o serviço antigos recebem o sufixo `.backup-...` quando precisam ser substituídos. A chave do FreeLLMAPI é substituída sem cópia. Para recuperá-la, copie a chave atual do painel. Se já tinha uma versão que usava a mesma chave no Claude e no FreeLLMAPI, reimporte o perfil após configurar e guarde ou remova a exportação antiga de Downloads.

Para voltar à conexão anterior, selecione a configuração anterior no mesmo menu do Claude e aplique a mudança. Para restaurar um perfil local, salve uma cópia do atual, recoloque a cópia desejada como `HoreRoute.json` na pasta `Perfis`, reinicie o serviço e reimporte o perfil.

## Remover

1. Volte à configuração anterior no Claude. Feche o Claude.
2. No Terminal, execute `launchctl bootout "gui/$(id -u)/local.horeroute.slots"`. Se o serviço já estava parado, siga em frente.
3. No Finder, use **⇧ ⌘ G** para localizar cada item. Mova para a Lixeira o arquivo `~/Library/LaunchAgents/local.horeroute.slots.plist`. Se quiser apagar perfil, chave e cópias de segurança, remova também a pasta `~/Library/Application Support/HoreRoute`.
4. Se ninguém mais usa o HoreRoute neste Mac, remova `/Applications/Configurar HoreRoute.command` e `/Library/Application Support/HoreRoute`. O Mac pode pedir a senha de administrador. Preserve as pastas que contêm esses itens.

[Voltar à instalação](GUIA-LEIGO.md)
