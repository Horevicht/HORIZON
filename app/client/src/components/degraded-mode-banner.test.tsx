// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nProvider } from '@/i18n'
import { apiFetch } from '@/lib/api'
import { DegradedModeBanner } from './degraded-mode-banner'

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }))

function health(degradation: unknown) {
  return { platforms: [], keys: [], quotaStates: [], degradation }
}

describe('DegradedModeBanner', () => {
  let root: Root
  let container: HTMLDivElement
  let client: QueryClient

  beforeAll(() => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  })

  beforeEach(() => {
    vi.mocked(apiFetch).mockReset()
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    client.clear()
    container.remove()
  })

  async function mount(degradation: unknown) {
    vi.mocked(apiFetch).mockResolvedValue(health(degradation))
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          <I18nProvider initialLocale="en">
            <DegradedModeBanner />
          </I18nProvider>
        </QueryClientProvider>,
      )
    })
    for (let i = 0; i < 6; i++) {
      await act(async () => { await new Promise(r => setTimeout(r, 0)) })
    }
  }

  it('renders nothing while the router is healthy', async () => {
    await mount({ state: 'normal', ratio: 0.9, healthyProviders: 40, totalProviders: 44, degradedAt: null })
    expect(container.querySelector('[role="status"]')).toBeNull()
  })

  it('names the state and the healthy-provider count when degraded', async () => {
    await mount({ state: 'degraded', ratio: 0.2, healthyProviders: 8, totalProviders: 40, degradedAt: 1 })
    const status = container.querySelector('[role="status"]')
    expect(status).not.toBeNull()
    expect(status?.textContent).toContain('8/40')
  })

  it('stays quiet when the server has not reported degradation yet', async () => {
    await mount(undefined)
    expect(container.querySelector('[role="status"]')).toBeNull()
  })
})
