// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { createContext, useContext } from 'react'

export type Theme = 'system' | 'light' | 'dark' | 'matrix'
export type NavLayout = 'top' | 'sidebar'

export interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
  resolvedDark: boolean
  // 'matrix' always resolves to a dark canvas.
  isMatrix: boolean
  codeRain: boolean
  setCodeRain: (on: boolean) => void
  navLayout: NavLayout
  setNavLayout: (layout: NavLayout) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
