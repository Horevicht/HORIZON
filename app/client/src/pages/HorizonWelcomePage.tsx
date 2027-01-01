import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Cpu, Network, ShieldCheck, Terminal, Zap } from 'lucide-react'
import { useI18n } from '@/i18n'

// HORIZON — The v1.0.0 welcome tab: portfolio + general manual. Explains the
// unified execution environment, the strategy branches and how the modules
// integrate (local gateway, fallback routing, Tailscale, Claude Desktop).
export default function HorizonWelcomePage() {
  const { t } = useI18n()

  const branches = [
    { key: 'bridge', to: '/horebridges', icon: Network },
    { key: 'llm', to: '/models/chat', icon: Cpu },
    { key: 'route', to: '/horeroute', icon: Terminal },
    { key: 'scale', to: '/horescale', icon: Zap },
    { key: 'api', to: '/keys', icon: ShieldCheck },
  ] as const

  return (
    <div className="space-y-8 pb-12">
      <PageHeader title={t('horizon.title')} description={t('horizon.tagline')} />

      {/* Hero / Portfolio Banner */}
      <div className="relative overflow-hidden rounded-3xl border bg-card p-8 shadow-sm">
        <div className="relative z-10 max-w-2xl space-y-4">
          <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 font-mono text-xs text-emerald-500">
            unified-runtime://v1.0.0
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight">{t('horizon.headline')}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{t('horizon.description')}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link to="/models/chat" className={buttonVariants({ variant: 'default', size: 'sm' })}>{t('horizon.openLlm')}</Link>
            <Link to="/horeroute?tab=wizard" className={buttonVariants({ variant: 'outline', size: 'sm' })}>{t('horizon.openWizard')}</Link>
          </div>
        </div>
      </div>

      {/* Strategy Branches Grid */}
      <div>
        <h2 className="mb-4 text-base font-semibold">{t('horizon.branchesTitle')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {branches.map(({ key, to, icon: Icon }) => (
            <Link
              key={key}
              to={to}
              className="group relative flex flex-col justify-between rounded-2xl border bg-card p-5 transition-all hover:border-foreground/30 hover:shadow-md"
            >
              <div>
                <div className="mb-3 inline-flex size-10 items-center justify-center rounded-xl border bg-muted/50 text-foreground transition-colors group-hover:bg-foreground group-hover:text-background">
                  <Icon className="size-5" />
                </div>
                <h3 className="text-sm font-semibold">{t(`horizon.branch.${key}.title`)}</h3>
                <p className="mt-1.5 text-xs leading-normal text-muted-foreground">{t(`horizon.branch.${key}.desc`)}</p>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs font-medium text-foreground">
                <span>{t('horizon.explore')}</span>
                <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Manual / Architecture Overview */}
      <div className="space-y-4 rounded-2xl border bg-card p-6">
        <h2 className="text-sm font-semibold">{t('horizon.manualTitle')}</h2>
        <div className="grid gap-6 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
          <div className="space-y-2">
            <p className="font-medium text-foreground">{t('horizon.manual.local.title')}</p>
            <p>{t('horizon.manual.local.desc')}</p>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-foreground">{t('horizon.manual.fallback.title')}</p>
            <p>{t('horizon.manual.fallback.desc')}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
