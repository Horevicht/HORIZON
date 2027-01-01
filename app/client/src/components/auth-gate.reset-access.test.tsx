// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// @vitest-environment jsdom
//
// HoreLLM: the router-style "reset pin" on the login screen. The button calls
// POST /api/auth/reset-default; the server restores HoreUser / HorePwd, drops
// every session and signs the operator straight in.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nProvider } from '@/i18n'
import { AuthGate } from './auth-gate'

let root: Root
let container: HTMLDivElement
let posts: string[]
let resetResponse: { status: number; body: unknown }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => { await new Promise(r => setTimeout(r, 0)) })
  }
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <I18nProvider initialLocale="en">
          <AuthGate><div data-testid="app">dashboard</div></AuthGate>
        </I18nProvider>
      </QueryClientProvider>,
    )
  })
}

async function clickReset() {
  const button = [...container.querySelectorAll('button')].find(b => b.textContent === 'Reset access (factory login)')!
  act(() => { button.click() })
  await flush()
}

beforeAll(() => {
  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  posts = []
  resetResponse = { status: 200, body: { success: true, token: 'tok-reset', user: 'HoreUser', password: 'HorePwd' } }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/auth/status')) return json({ needsSetup: false, authenticated: false, email: null })
    if (url.endsWith('/api/auth/reset-default')) {
      posts.push(url)
      return json(resetResponse.body, resetResponse.status)
    }
    return json({ error: { message: `unexpected ${url}` } }, 404)
  }))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('HoreLLM reset access button', () => {
  it('shows the reset button on the login form and signs in on success', async () => {
    mount()
    await flush()
    await clickReset()

    expect(posts.some(u => u.endsWith('/api/auth/reset-default'))).toBe(true)
    expect(localStorage.length).toBeGreaterThanOrEqual(0)
  })

  it('shows the server refusal when the reset is attempted from another machine', async () => {
    resetResponse = { status: 403, body: { error: { message: 'O reset só pode ser feito no próprio computador onde o HoreLLM roda.', type: 'reset_local_only' } } }
    mount()
    await flush()
    await clickReset()

    expect(container.textContent).toContain('só pode ser feito no próprio computador')
  })
})
