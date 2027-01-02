# Fatia 1 — baseline reproduzida no clone

**Data:** 2027-01-01 · **Base:** `778bd9e2136acfabcfe00d1ff671107759c0ae79` (branch `monorepo`)
**Clone:** `~/Desktop/HORIZON-git` (real, com `.git`) · **ZIP de origem preservado:** `~/Downloads/HORIZON-monorepo.zip` (sha256 `7723dc62ab43f12ef44dec883e0d936a8e47d58dedf791334183f2acd73acbfe`, confere em `HORIZON-monorepo.zip.sha256`)

## Estado verificado

- `git rev-parse HEAD` = `778bd9e2136acfabcfe00d1ff671107759c0ae79` · `git status` limpo antes dos docs.
- O conteúdo do clone corresponde ao ZIP (16.791 arquivos rastreados; entradas do ZIP = 16.791).
- `appId` do app instalado continua `com.horebridges.desktop`; nada de nome técnico foi alterado.

## Baseline reproduzida no clone (mesmos números da Fase 0)

| Suíte | Resultado |
|---|---|
| client (`npm run test -w client`) | **110 arquivos / 725 testes ✓** + `check:i18n`: 61 locales × 1664 chaves |
| server (`npm run test -w server`) | **573 arquivos / 7733 ✓ + 6 skip** (exige paciência: serial) |
| desktop (`vitest run`) | **31 arquivos / 199 ✓ + 1 skip** |
| cli (`vitest run`) | **10 arquivos / 302 ✓ + 1 skip** |
| `tsc` (server `--noEmit` e client `-b --noEmit`) | **0 erros** |

## Regra desta fatia

- Sem mudança de comportamento, sem renomear arquivos/rotas, sem trocar AppId,
  sem podar locales, sem remover pastas de terceiros, sem alterar licenças.
- Os próximos passos (fora desta fatia): FATIA 2 (busca + i18n), Fase 3
  (HoreMODELS), Fase 4 (HoreROUTE, incluindo cooldown/fallback).
