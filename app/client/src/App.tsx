// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { MutationCache, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { ChevronDown, KeyRound, LogOut, Menu, MoreHorizontal, PanelLeft, PanelTop, RefreshCw, Search, Settings, Sparkles } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AuthGate, ChangeCredentialsModal, type AuthStatus } from '@/components/auth-gate'
import { CommandPalette } from '@/components/command-palette'
import { openCommandPalette } from '@/components/command-palette-state'
import { ErrorBoundary } from '@/components/error-boundary'
import { SettingsDialog } from '@/components/settings-dialog'
import { UpdatesDialog } from '@/components/updates-dialog'
import { OPEN_UPDATES_EVENT } from '@/lib/updates'
import { Toaster } from '@/components/toaster'
import { UpdateReminder } from '@/components/update-reminder'
import { NewBuildPrompt } from '@/components/new-build-prompt'
import { usePremium } from '@/hooks/use-premium'
import { I18nProvider, useI18n } from '@/i18n'
import { apiFetch, logout } from '@/lib/api'
import { toast } from '@/lib/toast'
import { ThemeProvider } from '@/theme'
import { useTheme } from '@/theme-context'
import { CodeRain } from '@/components/code-rain'


// Route pages are code-split: each loads on first navigation instead of
// shipping in the entry chunk. Shell, navbar and auth gate stay eager.
const HorizonWelcomePage = lazy(() => import('@/pages/HorizonWelcomePage'))
const KeysPage = lazy(() => import('@/pages/KeysPage'))
const PlaygroundPage = lazy(() => import('@/pages/PlaygroundPage'))
const FallbackPage = lazy(() => import('@/pages/FallbackPage'))
const HoreBridgesPage = lazy(() => import('@/pages/HoreBridgesPage'))
const HoreScalePage = lazy(() => import('@/pages/HoreScalePage'))
const HoreRoutePage = lazy(() => import('@/pages/HoreRoutePage'))
const HoreConfigPage = lazy(() => import('@/pages/HoreConfigPage'))
const ModelDetailPage = lazy(() => import('@/pages/ModelDetailPage'))
const FusionPage = lazy(() => import('@/pages/FusionPage'))
const EmbeddingsPage = lazy(() => import('@/pages/EmbeddingsPage'))
const ImagePage = lazy(() => import('@/pages/ImagePage'))
const VideoPage = lazy(() => import('@/pages/VideoPage'))
const AudioPage = lazy(() => import('@/pages/AudioPage'))
const SearchPage = lazy(() => import('@/pages/SearchPage'))
const DecisionPage = lazy(() => import('@/pages/DecisionPage'))
const MediaDetailPage = lazy(() => import('@/pages/MediaDetailPage'))
const EmbeddingDetailPage = lazy(() => import('@/pages/EmbeddingDetailPage'))
const LogsPage = lazy(() => import('@/pages/LogsPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const ConnectAgentPage = lazy(() => import('@/pages/ConnectAgentPage'))

// Every failed mutation surfaces as an error toast, so no action fails
// silently. A page that already shows the failure inline can opt out with
// `meta: { silenceToast: true }` on the mutation.
const queryClient = new QueryClient({
  // staleTime dedupes the mount storm (#1047) and keeps page-to-page
  // navigation off the network: the Models page alone mounts ~13 queries,
  // several of them the same endpoint from different components, and
  // staleTime 0 refetched every one of them on every navigation and window
  // focus. Cached data renders immediately either way; this only decides
  // whether a background refetch follows. Thirty seconds is shorter than any
  // poller here (refetchInterval still fires on its own clock), and mutations
  // invalidate explicitly, so nothing user-visible goes stale.
  defaultOptions: { queries: { staleTime: 30_000 } },
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.silenceToast) return
      toast.error(error instanceof Error ? error.message : String(error))
    },
  }),
})

const navItems = [
  { to: '/horizon', labelKey: 'nav.horizon' },
  { to: '/horebridges', labelKey: 'nav.horebridges' },
  { to: '/models', labelKey: 'nav.models' },
  { to: '/horeroute', labelKey: 'nav.horeroute' },
  { to: '/horescale', labelKey: 'nav.horescale' },
  { to: '/keys', labelKey: 'nav.keys' },
  { to: '/horeconfig', labelKey: 'nav.horeconfig' },
]

// The modality pages behind "Models"; surfaced in the nav dropdown and
// the mobile submenu so Fusion/Embeddings/Image/Audio are discoverable without
// first landing on the chat table.
const modelItems = [
  { to: '/models/chat', labelKey: 'models.chatModelsTab' },
  { to: '/models/image', labelKey: 'models.imageTab' },
  { to: '/models/video', labelKey: 'models.videoTab' },
  { to: '/models/audio', labelKey: 'models.audioTab' },
  { to: '/models/embeddings', labelKey: 'models.embeddingsTab' },
  { to: '/models/decision', labelKey: 'decision.tab' },
  { to: '/models/search', labelKey: 'search.tab' },
  { to: '/models/fusion', labelKey: 'models.fusionTab' },
  { to: '/models/chat/playground', labelKey: 'nav.playground' },
]

// Nav entries rendered as a split control: the label still navigates, and a
// chevron (desktop) / submenu (mobile) reveals the pages behind it. Keyed by the
// nav entry's `to` so both branches below stay one lookup, not two hardcoded
// special cases.
const navMenus: Record<
  string,
  { ariaKey: string; items: { to: string; labelKey: string }[]; isActive: (pathname: string) => boolean }
> = {
  '/horebridges': {
    ariaKey: 'nav.horebridgesMenu',
    items: [
      { to: '/horebridges', labelKey: 'horebridges.tabBridge' },
      { to: '/horebridges?tab=anthropic', labelKey: 'nav.horeanthropic' },
      { to: '/horebridges?tab=agents', labelKey: 'nav.agents' },
      { to: '/horebridges?tab=analytics', labelKey: 'nav.analytics' },
    ],
    isActive: (pathname) => pathname.startsWith('/horebridges'),
  },
  '/models': {
    ariaKey: 'nav.modelsMenu',
    items: modelItems,
    isActive: (pathname) => pathname.startsWith('/models'),
  },
  '/keys': {
    ariaKey: 'nav.keysMenu',
    items: [
      { to: '/keys', labelKey: 'nav.keys' },
      { to: '/connect', labelKey: 'agentLink.title' },
    ],
    isActive: (pathname) => pathname === '/keys' || pathname === '/connect',
  },
  '/horeroute': {
    ariaKey: 'nav.horerouteMenu',
    items: [
      { to: '/horeroute', labelKey: 'horeroute.tabGateway' },
      { to: '/horeroute?tab=strategy', labelKey: 'horeroute.tabStrategy' },
      { to: '/horeroute?tab=wizard', labelKey: 'horeroute.tabWizard' },
    ],
    isActive: (pathname) => pathname === '/horeroute',
  },
  '/horescale': {
    ariaKey: 'nav.horescaleMenu',
    items: [
      { to: '/horescale', labelKey: 'horescale.overview' },
      { to: '/horescale?tab=remote', labelKey: 'horescale.remoteTab' },
    ],
    isActive: (pathname) => pathname.startsWith('/horescale'),
  },
  '/horeconfig': {
    ariaKey: 'nav.horeconfigMenu',
    items: [
      { to: '/horeconfig', labelKey: 'horeconfig.tabGeneral' },
      { to: '/horeconfig?tab=ota', labelKey: 'nav.horeota' },
      { to: '/horeconfig?tab=memory', labelKey: 'nav.horememory' },
      { to: '/horeconfig?tab=remote', labelKey: 'horeconfig.tabRemote' },
    ],
    isActive: (pathname) => pathname.startsWith('/horeconfig'),
  },
}

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)

function NavItem({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative text-sm px-1 py-4 transition-colors ${
          isActive
            ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-foreground'
            : 'text-muted-foreground hover:text-foreground'
        }`
      }
    >
      {children}
    </NavLink>
  )
}


// True when the dashboard runs inside the desktop shell (Electron preload
// sets this). The navbar then doubles as the window title bar: draggable,
// padded for the macOS traffic lights, and without the web-only Sign out.
const isDesktopApp = typeof window !== 'undefined'
  && (window as Window & { __FREEAPI_DESKTOP__?: boolean }).__FREEAPI_DESKTOP__ === true

const desktopPlatform = typeof window !== 'undefined'
  ? (window as Window & { __FREEAPI_PLATFORM__?: string }).__FREEAPI_PLATFORM__
  : undefined

const isMacDesktop = isDesktopApp && (
  desktopPlatform ? desktopPlatform === 'darwin' : (typeof navigator !== 'undefined' && /Macintosh|Mac OS X/.test(navigator.userAgent))
)

// The preload's own early classList.add can be lost (it may run before this
// document exists), so the client claims the class itself at module load —
// before the first React paint — keeping html.desktop CSS (transparent body,
// glass backdrop on macOS) reliable.
if (isDesktopApp) {
  document.documentElement.classList.add('desktop')
  if (isMacDesktop) {
    document.documentElement.classList.add('desktop-mac')
  }
}

function AccountMenuItems({
  showUpgrade,
  showLocalCredentials,
  upgradeLabel,
  settingsLabel,
  updatesLabel,
  signOutLabel,
  changeEmailLabel,
  changePasswordLabel,
  onUpgrade,
  onOpenSettings,
  onOpenUpdates,
  onChangeEmail,
  onChangePassword,
}: {
  showUpgrade: boolean
  showLocalCredentials: boolean
  upgradeLabel: string
  settingsLabel: string
  updatesLabel: string
  signOutLabel: string
  changeEmailLabel: string
  changePasswordLabel: string
  onUpgrade: () => void
  onOpenSettings: () => void
  onOpenUpdates: () => void
  onChangeEmail: () => void
  onChangePassword: () => void
}) {
  return (
    <>
      {showUpgrade && (
        <DropdownMenuItem onClick={onUpgrade}>
          <Sparkles />
          {upgradeLabel}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={onOpenSettings}>
        <Settings />
        {settingsLabel}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onOpenUpdates}>
        <RefreshCw />
        {updatesLabel}
      </DropdownMenuItem>
      {/* Desktop signs in with a hidden local account, so it has no credentials
          to change and no session to end. */}
      {!isDesktopApp && (
        <>
          <DropdownMenuSeparator />
          {showLocalCredentials && (
            <>
              <DropdownMenuItem onClick={onChangeEmail}>
                <span className="flex size-4 items-center justify-center font-serif text-xs font-bold">@</span>
                {changeEmailLabel}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onChangePassword}>
                <KeyRound />
                {changePasswordLabel}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem onClick={() => logout()}>
            <LogOut />
            {signOutLabel}
          </DropdownMenuItem>
        </>
      )}
    </>
  )
}

// Left rail shown when the user picks "Side bar" navigation. It mirrors the
// top nav's two levels (parent + its sub-tabs) as an always-visible vertical
// list. Active state is computed from the full path+search so the query-bearing
// sub-tabs (?tab=...) highlight correctly — NavLink alone ignores search.
function SidebarNav() {
  const { t } = useI18n()
  const location = useLocation()
  const here = location.pathname + location.search
  return (
    <aside
      className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-border/60 bg-card/40 backdrop-blur md:flex"
      style={isDesktopApp ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined}
    >
      <div
        className="flex items-center px-4 py-3"
        style={isDesktopApp ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
      >
        <span className="text-sm font-semibold tracking-tight">{t('nav.horizon')}</span>
      </div>
      <nav className="flex flex-col gap-0.5 px-2 pb-6" style={isDesktopApp ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}>
        {navItems.map((item) => {
          const menu = navMenus[item.to]
          const parentActive = menu ? menu.isActive(location.pathname) : here === item.to
          return (
            <div key={item.to}>
              <Link
                to={item.to}
                className={`block rounded-lg px-3 py-2 text-sm transition-colors ${
                  parentActive ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {t(item.labelKey)}
              </Link>
              {menu && (
                <div className="mt-0.5 flex flex-col gap-0.5 pl-3">
                  {menu.items.map((entry) => {
                    const active = here === entry.to
                    return (
                      <Link
                        key={entry.to}
                        to={entry.to}
                        className={`block rounded-md px-3 py-1.5 text-xs transition-colors ${
                          active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        {t(entry.labelKey)}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}

function Navbar() {
  const { t } = useI18n()
  const { navLayout, setNavLayout } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [updatesOpen, setUpdatesOpen] = useState(false)
  // The update pill lives outside the navbar; it asks for this dialog by event.
  useEffect(() => {
    const open = () => setUpdatesOpen(true)
    window.addEventListener(OPEN_UPDATES_EVENT, open)
    return () => window.removeEventListener(OPEN_UPDATES_EVENT, open)
  }, [])
  const [credentialsMode, setCredentialsMode] = useState<'password' | 'email' | null>(null)
  const { data: authStatus } = useQuery<AuthStatus>({
    queryKey: ['auth-status'],
    queryFn: () => apiFetch('/api/auth/status'),
    staleTime: 30_000,
  })
  const showLocalCredentials = authStatus?.hasLocalPassword !== false
  usePremium() // Premium tab removed (Fatia 3)
  const showUpgrade = false // Premium tab removed (Fatia 3)

  return (
    <>
      <header
        // In macOS desktop shell the window carries vibrancy blur, so a lighter wash (45%)
        // lets it read as glass. Everywhere else (Windows/Linux/browser), use solid wash (80%)
        // so text and contrast stay sharp and readable.
        className={`sticky top-0 z-40 border-b backdrop-blur ${isMacDesktop ? 'bg-background/45' : 'bg-background/80'}`}
        style={isDesktopApp ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined}
      >
        <div
          // Physical pl: reserves macOS traffic lights only on macOS. On Windows and Linux,
          // standard window controls sit on the top-right, so no left padding is needed.
          className={`mx-auto flex max-w-6xl items-center px-4 sm:px-6 ${isMacDesktop ? 'pl-20 sm:pl-20' : ''}`}
          style={isMacDesktop ? { minHeight: 52 } : undefined}
        >
          <nav
            className={`ms-10 items-center gap-6 ${navLayout === 'top' ? 'hidden md:flex' : 'hidden'}`}
            style={isDesktopApp ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
          >
            {navItems.map((item) => {
              const menu = navMenus[item.to]
              return menu ? (
                // Split control: the label navigates, the chevron reveals the
                // pages hiding behind it.
                <div key={item.to} className="flex items-center gap-0.5">
                  <NavItem to={item.to}>{t(item.labelKey)}</NavItem>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={t(menu.ariaKey)}
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <ChevronDown className="size-3.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-44">
                      {menu.items.map((entry) => (
                        <DropdownMenuItem key={entry.to} onClick={() => navigate(entry.to)}>
                          {t(entry.labelKey)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <NavItem key={item.to} to={item.to}>
                  {t(item.labelKey)}
                </NavItem>
              )
            })}
          </nav>
          <div
            className="ms-auto hidden items-center gap-1 md:flex"
            style={isDesktopApp ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
          >
            <button
              type="button"
              onClick={() => setNavLayout(navLayout === 'sidebar' ? 'top' : 'sidebar')}
              aria-label={navLayout === 'sidebar' ? t('settings.navLayoutTop') : t('settings.navLayoutSidebar')}
              title={navLayout === 'sidebar' ? t('settings.navLayoutTop') : t('settings.navLayoutSidebar')}
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              {navLayout === 'sidebar' ? <PanelTop className="size-4" /> : <PanelLeft className="size-4" />}
            </button>
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label={t('palette.title')}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              <Search className="size-3.5" />
              <kbd className="text-[10px] text-muted-foreground">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger
                className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                aria-label={t('nav.openMenu')}
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <AccountMenuItems
                  showUpgrade={showUpgrade}
                  showLocalCredentials={showLocalCredentials}
                  upgradeLabel={t('nav.upgrade')}
                  settingsLabel={t('nav.settings')}
                  updatesLabel={t('settings.checkForUpdates')}
                  signOutLabel={t('nav.signOut')}
                  changeEmailLabel={t('auth.changeEmail')}
                  changePasswordLabel={t('auth.changePassword')}
                  onUpgrade={() => navigate('/premium')}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenUpdates={() => setUpdatesOpen(true)}
                  onChangeEmail={() => setCredentialsMode('email')}
                  onChangePassword={() => setCredentialsMode('password')}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="ms-auto md:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                aria-label={t('nav.openMenu')}
              >
                <Menu />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuGroup>
                  {navItems.map((item) => {
                    const menu = navMenus[item.to]
                    return menu ? (
                      <DropdownMenuSub key={item.to}>
                        <DropdownMenuSubTrigger
                          className={menu.isActive(location.pathname) ? 'bg-accent text-accent-foreground font-medium' : undefined}
                        >
                          {t(item.labelKey)}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {menu.items.map((entry) => (
                            <DropdownMenuItem key={entry.to} onClick={() => navigate(entry.to)}>
                              {t(entry.labelKey)}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    ) : (
                      <DropdownMenuItem
                        key={item.to}
                        onClick={() => navigate(item.to)}
                        className={location.pathname === item.to ? 'bg-accent text-accent-foreground font-medium' : undefined}
                      >
                        {t(item.labelKey)}
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <AccountMenuItems
                  showUpgrade={showUpgrade}
                  showLocalCredentials={showLocalCredentials}
                  upgradeLabel={t('nav.upgrade')}
                  settingsLabel={t('nav.settings')}
                  updatesLabel={t('settings.checkForUpdates')}
                  signOutLabel={t('nav.signOut')}
                  changeEmailLabel={t('auth.changeEmail')}
                  changePasswordLabel={t('auth.changePassword')}
                  onUpgrade={() => navigate('/premium')}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenUpdates={() => setUpdatesOpen(true)}
                  onChangeEmail={() => setCredentialsMode('email')}
                  onChangePassword={() => setCredentialsMode('password')}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <UpdatesDialog open={updatesOpen} onOpenChange={setUpdatesOpen} />
      {credentialsMode && (
        <ChangeCredentialsModal mode={credentialsMode} onClose={() => setCredentialsMode(null)} />
      )}
    </>
  )
}

// Neutral placeholder while a lazily loaded route chunk arrives.
function RouteFallback() {
  const { t } = useI18n()
  return <div className="min-h-[40vh]" role="status" aria-busy="true" aria-label={t('common.loading')} />
}

// Keyed by pathname so navigating away from a crashed page resets the boundary.
function PageBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  return <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>
}

// Routes that own the whole viewport instead of sitting in the shell's centred,
// padded column. Only the Playground so far: its three columns run edge to edge
// and the transcript scrolls inside its own pane, so the page must be exactly
// as tall as what is left under the navbar — not a centred card with margins.
// It now lives inside HoreLLM as a sub-tab (/models/chat/playground), and the
// segment matches every modality page too: with a definite viewport height the
// document never scrolls, so the padded container itself scrolls instead.
function isPlaygroundPath(pathname: string): boolean {
  return pathname === '/playground' || pathname === '/models/chat/playground'
}

// The shell's content container. A full-bleed route drops the max-width and the
// padding and becomes a flex child that fills the rest of the screen; every
// other route gets a centred column that is always exactly max-w-6xl wide.
//
// `w-full` is load-bearing, not decoration. This <main> is an item of a COLUMN
// flex container, so its cross axis is the horizontal one — and flexbox only
// stretches an item across the cross axis when neither cross-axis margin is
// auto (CSS Flexbox §9.6). `mx-auto` sets both, so without an explicit width
// the column shrink-to-fits its content instead: the page is only ever as wide
// as the widest thing that has finished rendering. On a page that fills in from
// several independent queries — Analytics fires ten — that turns every arriving
// response into a visible horizontal jump as the column re-fits, and pages
// whose content never reaches 72rem (Analytics, Premium) settle narrower than
// they were designed to be. A definite width makes the column 72rem from the
// first paint, and `mx-auto` goes back to only centring it.
function PageContainer({ children }: { children: ReactNode }) {
  const location = useLocation()
  const fullBleed = isPlaygroundPath(location.pathname)
  return (
    <main className={fullBleed ? 'flex min-h-0 flex-1 flex-col overflow-y-auto' : 'mx-auto w-full max-w-6xl px-6 py-8'}>
      {children}
    </main>
  )
}

// The shell column. Padded routes keep `min-h-screen` and scroll as a document;
// a full-bleed route pins the shell to the dynamic viewport instead, because
// min-height alone is a floor, not a ceiling: with an indefinite shell height
// every flex-1 container below grows with its content and the document scrolls
// rather than the one pane (the Playground transcript) that means to.
//
// In sidebar mode the shell becomes a row: the SidebarNav rail sits on the left
// and the existing navbar + content column fill the rest. The CodeRain canvas
// is mounted here once — it is fixed/position-inset-0 so it sits behind both
// layouts identically, and it is unmounted entirely when the user turns the
// rain off (the provider reads the same matrix+codeRain state).
function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { navLayout } = useTheme()
  const fullBleed = isPlaygroundPath(location.pathname)
  const shellClass = `flex ${navLayout === 'sidebar' ? 'flex-row' : 'flex-col'} ${fullBleed ? 'h-dvh overflow-hidden' : 'min-h-screen'} ${isMacDesktop ? 'desktop-backdrop' : 'bg-background'}`
  return (
    <div className={shellClass}>
      <CodeRain />
      {navLayout === 'sidebar' && <SidebarNav />}
      <div className={`flex min-w-0 flex-1 flex-col ${fullBleed ? 'h-dvh overflow-hidden' : 'min-h-screen'}`}>
        {children}
      </div>
    </div>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <AuthGate>
              {/* Column, so a full-bleed route can claim the height the navbar
                  leaves without anyone having to know how tall the navbar is.
                  Fixed-position children (toaster, palette, reminder) are out of
                  flow, and a padded route stretches to nothing it can show. */}
              <AppShell>
                <Navbar />
                <PageContainer>
                  <PageBoundary>
                    <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<Navigate to="/horizon" replace />} />
                      <Route path="/horizon" element={<HorizonWelcomePage />} />
                      <Route path="/models" element={<Navigate to="/models/chat" replace />} />
                      <Route path="/models/chat" element={<FallbackPage />} />
                      <Route path="/models/chat/:id" element={<ModelDetailPage />} />
                      <Route path="/models/fusion" element={<FusionPage />} />
                      <Route path="/models/embeddings" element={<EmbeddingsPage />} />
                      <Route path="/models/embeddings/:id" element={<EmbeddingDetailPage />} />
                      <Route path="/models/image" element={<ImagePage />} />
                      <Route path="/models/image/:id" element={<MediaDetailPage modality="image" />} />
                      <Route path="/models/video" element={<VideoPage />} />
                      <Route path="/models/video/:id" element={<MediaDetailPage modality="video" />} />
                      <Route path="/models/audio" element={<AudioPage />} />
                      <Route path="/models/audio/:id" element={<MediaDetailPage modality="audio" />} />
                      <Route path="/models/transcription/:id" element={<MediaDetailPage modality="transcription" />} />
                      <Route path="/models/search" element={<SearchPage />} />
                      <Route path="/models/decision" element={<DecisionPage />} />
                      <Route path="/models/chat/playground" element={<PlaygroundPage />} />
                      <Route path="/playground" element={<Navigate to="/models/chat/playground" replace />} />
                      <Route path="/keys" element={<KeysPage />} />
                      <Route path="/agents" element={<Navigate to="/horebridges?tab=agents" replace />} />
                      <Route path="/connect" element={<ConnectAgentPage />} />
                      <Route path="/horeroute" element={<HoreRoutePage />} />
                      <Route path="/horememory" element={<Navigate to="/horeconfig?tab=memory" replace />} />
                      <Route path="/horeconfig" element={<HoreConfigPage />} />
                      <Route path="/horeota" element={<Navigate to="/horeconfig?tab=ota" replace />} />
                      <Route path="/horebridges" element={<HoreBridgesPage />} />
                      <Route path="/horescale" element={<HoreScalePage />} />
                      <Route path="/horeanthropic" element={<Navigate to="/horebridges?tab=anthropic" replace />} />
                      <Route path="/fallback" element={<Navigate to="/horeroute" replace />} />
                      <Route path="/analytics" element={<Navigate to="/horebridges?tab=analytics" replace />} />
                      <Route path="/logs" element={<LogsPage />} />
                      <Route path="/test" element={<Navigate to="/models/chat/playground" replace />} />
                      <Route path="/health" element={<Navigate to="/keys" replace />} />
                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                    </Suspense>
                  </PageBoundary>
                </PageContainer>
                <Toaster />
                <CommandPalette />
                <UpdateReminder />
                <NewBuildPrompt />
              </AppShell>
            </AuthGate>
          </BrowserRouter>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
