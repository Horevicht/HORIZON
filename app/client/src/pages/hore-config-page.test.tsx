// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n'
import { ThemeProvider } from '@/theme'
import HoreConfigPage from './HoreConfigPage'

describe('HoreConfigPage', () => {
  let root: Root
  let container: HTMLDivElement

  beforeAll(() => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  })

  beforeEach(() => {
    window.matchMedia = window.matchMedia ?? (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  it('renders the settings in place instead of a dialog', () => {
    act(() => root.render(
      <ThemeProvider>
        <I18nProvider initialLocale="en">
          <MemoryRouter initialEntries={['/horeconfig']}>
            <HoreConfigPage />
          </MemoryRouter>
        </I18nProvider>
      </ThemeProvider>,
    ))

    expect(container.querySelector('h1')?.textContent).toBe('HoreConfig')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.querySelector('[role="radiogroup"][aria-label="System date in prompt"]')).not.toBeNull()
  })
})
