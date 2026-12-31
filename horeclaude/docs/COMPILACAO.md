# Gerar o instalador

Use um Mac com Python 3.9 ou mais recente e as ferramentas de desenvolvimento da Apple. Execute na raiz do projeto.

```sh
./scripts/test.sh
./scripts/build-pkg.sh
pkgutil --expand-full dist/HoreRoute-1.0.1.pkg dist/inspecao-1.0.1
cmp src/HoreRoute-Slots.py "dist/inspecao-1.0.1/HoreRouteCore.pkg/Payload/Library/Application Support/HoreRoute/HoreRoute-Slots.py"
shasum -a 256 dist/HoreRoute-1.0.1.pkg
```

Use um destino vazio e ainda inexistente para cada expansão. O build lê `VERSION`, copia a fonte de `src/` para uma pasta temporária, gera um componente com `pkgbuild` e junta as telas em português com `productbuild`. A distribuição declara `x86_64,arm64` e macOS 12+. O pacote é gerado sem assinatura. Metadados e horários de compilação podem alterar o SHA-256 entre compilações.

## Antes de publicar uma versão

1. Atualize `VERSION` e os links nos guias. Os testes usam um diretório temporário e servidores HTTP locais. Eles verificam compactação, mapeamento, credenciais, permissões, reinstalação e erros de autenticação.
2. Confira os arquivos expandidos, permissões dos executáveis e ausência de chaves, IPs privados, logs e perfis reais.
3. Para validar em hardware, instale em contas de teste Intel e Apple Silicon. Verifique o catálogo após novo login, importe o perfil, teste as rotas com provedores configurados e faça uma reinstalação. Registre quais ambientes foram verificados.
4. Copie o pacote validado para `release/`. Nessa pasta, rode `shasum -a 256 HoreRoute-1.0.1.pkg > HoreRoute-1.0.1.pkg.sha256`, adaptando a versão. Publique o pacote e o resumo juntos. Confira o download público com `shasum -a 256 -c HoreRoute-1.0.1.pkg.sha256`.

[Arquitetura](ARQUITETURA.md) · [Guia do usuário](GUIA-LEIGO.md)
