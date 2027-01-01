// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  ThemeContext,
  type NavLayout,
  type Theme,
} from '@/theme-context'

const THEME_KEYS = ['system', 'light', 'dark', 'matrix'] as const

function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'system'
  const stored = window.localStorage.getItem('theme')
  return (THEME_KEYS as readonly string[]).includes(stored ?? '') ? (stored as Theme) : 'system'
}

function getSystemDark(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-color-scheme: dark)').matches
}

// The code rain defaults ON (it is the v1.0.0 signature) so a fresh install
// shows it; the only way to clear it is explicitly turning it off. Low-spec
// machines opt out via Settings.
function getStoredCodeRain(): boolean {
  if (typeof window === 'undefined') return true
  return window.localStorage.getItem('codeRain') !== 'off'
}

// Navigation layout is a client-only preference (no IPC, no desktop config):
// default 'top' matches the current shell.
function getStoredNavLayout(): NavLayout {
  if (typeof window === 'undefined') return 'top'
  return window.localStorage.getItem('navLayout') === 'sidebar' ? 'sidebar' : 'top'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getStoredTheme)
  const [systemDark, setSystemDark] = useState(getSystemDark)
  const [codeRain, setCodeRainState] = useState<boolean>(getStoredCodeRain)
  const [navLayout, setNavLayoutState] = useState<NavLayout>(getStoredNavLayout)

  const isMatrix = theme === 'matrix'
  // matrix forces a dark canvas regardless of the system preference.
  const resolvedDark = theme === 'system' ? systemDark : theme === 'dark' || theme === 'matrix'

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const syncSystemTheme = (event: MediaQueryListEvent) => setSystemDark(event.matches)

    media.addEventListener('change', syncSystemTheme)
    return () => media.removeEventListener('change', syncSystemTheme)
  }, [])

  useEffect(() => {
    window.localStorage.setItem('theme', theme)
    // The desktop preload mirrors these attributes to the Electron main process
    // so nativeTheme.themeSource and the tray popover can follow. The choice
    // attribute carries the real value ('matrix') so the popover can detect it;
    // nativeTheme itself only ever receives dark/light (mapped in the main proc).
    document.documentElement.dataset.themeChoice = theme
    document.documentElement.dataset.codeRain = codeRain ? 'on' : 'off'
  }, [theme, codeRain])

  useEffect(() => {
    window.localStorage.setItem('navLayout', navLayout)
  }, [navLayout])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedDark)
    document.documentElement.classList.toggle('matrix', isMatrix)
    document.documentElement.style.colorScheme = resolvedDark ? 'dark' : 'light'
  }, [resolvedDark, isMatrix])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
  }, [])

  const setCodeRain = useCallback((on: boolean) => {
    setCodeRainState(on)
  }, [])

  const setNavLayout = useCallback((next: NavLayout) => {
    setNavLayoutState(next)
  }, [])

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      resolvedDark,
      isMatrix,
      codeRain,
      setCodeRain,
      navLayout,
      setNavLayout,
    }),
    [resolvedDark, setTheme, theme, isMatrix, codeRain, setCodeRain, navLayout, setNavLayout],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
