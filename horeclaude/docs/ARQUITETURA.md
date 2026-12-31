# Por que até um “oi” podia ficar caro?

Uma mensagem curta na tela pode acompanhar um pedido grande na rede. Neste fluxo, o Claude Desktop monta uma chamada com instruções de sistema, histórico, descrição das ferramentas disponíveis e texto novo. O serviço de destino recebe esse conjunto a cada chamada. O custo efetivo depende da contagem do provedor, do cache e do preço de cada modelo.

O tamanho pode crescer já no cliente, antes do HoreRoute. A simples inclusão de um intermediário que repassa o corpo inteiro mantém o problema. Para atribuir um gasto específico a uma camada, é preciso comparar o pedido antes e depois dela e os dados de uso do provedor. O log atual mede a saída do HoreRoute. Sozinho, ele não identifica a origem exata de uma cobrança passada.

## Caminho de uma mensagem

```text
Claude Desktop
  └─ HoreRoute em 127.0.0.1:31416
       ├─ HoreAUTO, HoreAMD, HoreNVIDIA → FreeLLMAPI em 127.0.0.1:31415 → provedor
       └─ HoreOLLAMA → Ollama em <máquina configurada>:11434 → gemma4:12b
```

O perfil identifica quatro opções no Claude. O adaptador traduz seus identificadores em `auto`, `auto:amd`, `auto:nvidia` ou `gemma4:12b`. O catálogo é local. Cada destino ainda precisa estar disponível. O endpoint de contagem de tokens da rota Ollama retorna 404.

## O que pode mudar na resposta

- **Instruções** — quando o texto excede o orçamento, o gateway guarda o começo e o fim. Inclui uma orientação para tratar referências incompletas como hipóteses. O modelo decide o que responder.
- **Histórico** — prioriza as oito mensagens recentes e tenta incluir trechos das anteriores. Pedidos muito longos também podem perder conteúdo.
- **Ferramentas** — procura palavras de ação em português, escolhas explícitas e interações anteriores com ferramentas. Sem esses sinais, remove a lista. Com eles, prioriza até oito ferramentas por coincidência de palavras. Essa seleção pode errar e pode deixar uma ação indisponível.

| Orçamento aproximado, em caracteres | Sistema | Mensagens | Corpo total |
| --- | ---: | ---: | ---: |
| Ollama | 14.000 | 24.000 | 52.000 |
| FreeLLMAPI | 36.000 | 24.000 | 90.000 |

Esses valores orientam cortes no texto. Esquemas, anexos e blocos estruturados podem ultrapassá-los. Caracteres, bytes e tokens medem coisas diferentes. Não existe garantia de economia fixa nem de resposta idêntica à do cliente oficial. Os testes preservam, por exemplo, a frase “o sapo não...” durante a transformação. A interpretação cultural depende do modelo.

## Dados e credenciais

O serviço escuta apenas no próprio Mac. O instalador cria uma credencial local no perfil em `~/Library/Application Support/HoreRoute/Perfis/HoreRoute.json`. O configurador salva a chave unificada em `~/Library/Application Support/HoreRoute/freellm.key`. Ambos são arquivos de texto com permissão 600, legíveis pelo usuário. A chave unificada é enviada apenas ao FreeLLMAPI no modo instalado. O Ollama recebe o pedido sem essas chaves.

Use apenas máquinas de confiança para o Ollama. A comunicação com ele usa HTTP e depende da rede privada para proteger o tráfego remoto. O serviço mantém registros de rota, volume, duração e códigos HTTP em `gateway.log`. O programa executado manualmente sem `--service` mantém o modo legado de chave compartilhada e exportação em Downloads.

[Código do gateway](../src/HoreRoute-Slots.py) · [Diagnóstico](OPERACAO.md)
