// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The Playground only scrolls inside its transcript pane if every ancestor
// between <body> and that pane carries a definite height. One unconditional
// `min-h-screen` on the shell breaks it: min-height is a floor, not a ceiling,
// so the shell grows with the chat and the document scrolls instead. The
// contract lives in a couple of class strings in App.tsx
// and regresses silently, so it is pinned here like the chain manager pins
// its routing.
const here = path.dirname(fileURLToPath(import.meta.url))
const app = readFileSync(path.join(here, 'App.tsx'), 'utf8')
const playground = readFileSync(path.join(here, 'pages/PlaygroundPage.tsx'), 'utf8')

describe('app shell heights', () => {
  it('pins full-bleed routes to the viewport, padded routes to the document', () => {
    // h-dvh gives the shell a definite height so the flex chain below can
    // constrain the transcript; overflow-hidden stops the document itself
    // from scrolling. Padded routes keep plain min-height and scroll as a
    // document — clipping them under h-dvh would leave long pages with no
    // scrollbar at all.
    expect(app).toMatch(/fullBleed \? 'h-dvh overflow-hidden' : 'min-h-screen'/)
  })

  it('passes a definite height down the flex chain to the page', () => {
    // Dropping min-h-0/flex-1 anywhere between the shell and the page lets
    // the content size its ancestors again, which is the original bug by
    // another route.
    // The padded <main> still has an explicit width (mx-auto w-full max-w-6xl)
    // and the full-bleed <main> is the definite-height column (with its own
    // scroll now that the Playground lives under /models/*).
    expect(app).toContain("'flex min-h-0 flex-1 flex-col overflow-y-auto'")
    expect(app).toContain("'mx-auto w-full max-w-6xl px-6 py-8'")
    // Playground now wraps its three columns in a column root (tabs strip +
    // full-height row), so the definite-height row class is the nested one.
    expect(playground).toContain('flex min-h-0 flex-1 overflow-hidden')
    expect(playground).toContain('flex min-h-0 flex-1 flex-col overflow-hidden')
  })

  it('keeps the Playground in the full-bleed set (now a HoreLLM sub-tab)', () => {
    // The Playground moved from /playground to /models/chat/playground when the
    // tabs were reorganised; isPlaygroundPath must still detect it (and the
    // legacy /playground alias), and the shell must still use it.
    expect(app).toContain("pathname === '/models/chat/playground'")
    expect(app).toContain("pathname === '/playground'")
    expect(app).toMatch(/fullBleed \? 'h-dvh overflow-hidden' : 'min-h-screen'/)
  })
})
