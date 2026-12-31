import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Grep-gate do rebrand HORIZON (Fatia 0): a UI não pode mais exibir
// "FreeLLMAPI". Identificadores preservados de propósito (URL do catálogo
// upstream, chaves de localStorage, env, fixtures de build) ficam numa
// allowlist explícita — assim um rename futuro não quebra dados do usuário.
const here = path.dirname(fileURLToPath(import.meta.url))

const ROOT = here
const SKIP_DIRS = new Set(['__tests__', 'node_modules', '.git'])

// 1) Não-visíveis: URL de terceiro, chaves persistidas, env e fixtures de release.
const ALLOWED_PATTERNS: RegExp[] = [
  /freellmapi\.co/i, // site/catálogo upstream
  /freellmapi\.(locale|setup\.|routingMoreOptions)/i, // localStorage keys
  /FREEAPI_|FREELLMAPI_UPDATE_CHECK/, // env
  /freeapi\.db|freeapi\.log/i,
]

// 2) UI-copy: nomes visíveis de produto em texto/JSX/i18n.
const COPY_TOKEN = /FreeLLMAPI/g

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const p = path.join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|json|css|html)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}

function isAllowed(line: string): boolean {
  return ALLOWED_PATTERNS.some((re) => re.test(line))
}

describe('brand gate: no user-visible "FreeLLMAPI" copy', () => {
  const files = walk(ROOT)

  it('has no surviving FreeLLMAPI copy strings in client source', () => {
    const hits: string[] = []
    for (const f of files) {
      const rel = path.relative(ROOT, f)
      const lines = readFileSync(f, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (COPY_TOKEN.test(line) && !isAllowed(line)) {
          hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`)
        }
        COPY_TOKEN.lastIndex = 0
      })
    }
    expect(hits, `FreeLLMAPI copy left in UI:\n${hits.join('\n')}`).toEqual([])
  })
})
