import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, RefreshCw, CheckCircle2, XCircle, Info } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { RoutingStrategyCard } from '@/components/routing-strategy'
import { HoreRouteWizard } from '@/components/hore-route-wizard'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// HoreRoute — o gateway local (HoreBridge) como a interface antiga do
// HoreRoute: status ao vivo, log de entrada (requests/DIAG), o perfil JSON que o
// Claude Desktop importa (HoreRoute.json) editável e salvável, e o download do
// arquivo. Dados: /api/horizon/gateway{,/log,/profile} atrás de requireAuth.
interface GatewayStatus {
  bridgePort: number
  dataDir: string
  reachable: boolean
  health: { ok: boolean; status: string; bridge?: string; version?: string; upstream_port?: number } | null
  ready: { ok: boolean; status: string; upstream?: string } | null
}

interface LogLine {
  ts: string
  tag?: string
  kind: 'request' | 'result' | 'diag' | 'info' | 'raw'
  text: string
  model?: string
  route?: string
  status?: number
}

interface LogResponse { path: string | null; lines: LogLine[] }

interface ProfileResponse {
  path: string
  exists: boolean
  profile: { inference?: { baseUrl?: string; credential?: { apiKey?: string } } }
}

function KindBadge({ kind, status }: { kind: LogLine['kind']; status?: number }) {
  if (kind === 'diag') return <Badge variant="outline">DIAG</Badge>
  if (kind === 'result') {
    const ok = status !== undefined && status > 0 && status < 400
    return <Badge variant="outline" className={ok ? 'text-emerald-600' : 'text-destructive'}>{status ? status : 'ERR'}</Badge>
  }
  if (kind === 'request') return <Badge variant="outline">→</Badge>
  return <Badge variant="outline">info</Badge>
}

// HoreRoute Clássico — o que o repositório antigo (Horevicht/HoreClaude)
// ensinava como configuração: as rotas e orçamentos de contexto que o gateway
// aplica, e o guia de importação do perfil no Claude Desktop. O instalador
// .pkg e o configurador de terminal daquele repo não existem mais aqui: o
// HoreBridge já sobe com o app e grava o perfil sozinho.
const CLASSIC_ROUTES = [
  { slot: 'HoreAUTO', claude: 'claude-haiku-5-5', route: 'auto', tier: 'haiku', note: 'primeiro teste e seleção automática' },
  { slot: 'HoreAMD', claude: 'claude-opus-5-6', route: 'auto:amd', tier: 'opus', note: 'quando a rota AMD estiver disponível' },
  { slot: 'HoreNVIDIA', claude: 'claude-sonnet-4-6', route: 'auto:nvidia', tier: 'sonnet', note: 'quando a rota NVIDIA estiver disponível' },
  { slot: 'HoreOLLAMA', claude: 'claude-3-5-haiku-20241022', route: 'gemma4:12b', tier: 'ollama', note: 'Ollama local ou no HoreBox' },
] as const

const CONTEXT_BUDGETS = [
  { route: 'Ollama (HoreOLLAMA)', system: '14.000', messages: '24.000', total: '52.000' },
  { route: 'FreeLLM / HORIZON (amda, nvidia, auto)', system: '36.000', messages: '24.000', total: '90.000' },
] as const

function HoreRouteClassic() {
  const { t } = useI18n()
  return (
    <section className="mt-10 space-y-4">
      <div>
        <h2 className="text-base font-semibold">{t('horeroute.classicTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('horeroute.classicSubtitle')}</p>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="p-2">{t('horebridges.colLabel')}</th>
              <th className="p-2">{t('horebridges.colModel')}</th>
              <th className="p-2">{t('horebridges.colRoute')}</th>
              <th className="p-2">{t('horebridges.colTier')}</th>
              <th className="p-2">{t('horeroute.classicWhen')}</th>
            </tr>
          </thead>
          <tbody>
            {CLASSIC_ROUTES.map(r => (
              <tr key={r.slot} className="border-b last:border-0">
                <td className="p-2 font-medium">{r.slot}</td>
                <td className="p-2 font-mono text-xs">{r.claude}</td>
                <td className="p-2 font-mono text-xs">{r.route}</td>
                <td className="p-2">{r.tier}</td>
                <td className="p-2 text-xs text-muted-foreground">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border p-4">
        <h3 className="text-sm font-medium">{t('horeroute.compactionTitle')}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t('horeroute.compactionBody')}</p>
        <table className="mt-3 w-full text-xs">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="p-1.5">{t('horeroute.compactionRoute')}</th>
              <th className="p-1.5">{t('horeroute.compactionSystem')}</th>
              <th className="p-1.5">{t('horeroute.compactionMessages')}</th>
              <th className="p-1.5">{t('horeroute.compactionTotal')}</th>
            </tr>
          </thead>
          <tbody>
            {CONTEXT_BUDGETS.map(b => (
              <tr key={b.route} className="border-b last:border-0">
                <td className="p-1.5">{b.route}</td>
                <td className="p-1.5 font-mono">{b.system}</td>
                <td className="p-1.5 font-mono">{b.messages}</td>
                <td className="p-1.5 font-mono">{b.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Info className="size-3.5" />
          {t('horeroute.guideTitle')}
        </h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
          <li>{t('horeroute.guide1')}</li>
          <li>{t('horeroute.guide2')}</li>
          <li>{t('horeroute.guide3')}</li>
          <li>{t('horeroute.guide4')}</li>
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">{t('horeroute.guideNote')}</p>
      </div>
    </section>
  )
}

function GatewayTab({ tabs }: { tabs?: React.ReactNode }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const status = useQuery<GatewayStatus>({
    queryKey: ['horizon', 'gateway'],
    queryFn: () => apiFetch('/api/horizon/gateway'),
    refetchInterval: 5000,
  })
  const log = useQuery<LogResponse>({
    queryKey: ['horizon', 'gateway-log'],
    queryFn: () => apiFetch('/api/horizon/gateway/log?limit=300'),
    refetchInterval: 4000,
  })
  const profile = useQuery<ProfileResponse>({
    queryKey: ['horizon', 'gateway-profile'],
    queryFn: () => apiFetch('/api/horizon/gateway/profile'),
  })

  const [draft, setDraft] = useState<{ baseUrl: string; apiKey: string } | null>(null)
  const current = draft ?? (profile.data ? {
    baseUrl: profile.data.profile.inference?.baseUrl ?? 'http://127.0.0.1:31416/',
    apiKey: profile.data.profile.inference?.credential?.apiKey ?? '',
  } : null)

  const save = useMutation({
    mutationFn: (body: { inference: { baseUrl: string; credential: { apiKey: string } } }) =>
      apiFetch('/api/horizon/gateway/profile', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => {
      setDraft(null)
      queryClient.invalidateQueries({ queryKey: ['horizon', 'gateway-profile'] })
      queryClient.invalidateQueries({ queryKey: ['horizon', 'anthropic-profile'] })
    },
  })

  const download = () => {
    if (!profile.data) return
    const blob = new Blob([JSON.stringify(profile.data.profile, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'HoreRoute.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const ready = status.data?.ready?.ok === true
  const lines = log.data?.lines ?? []

  return (
    <div>
      <PageHeader
        title={t('horeroute.title')}
        description={t('horeroute.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tabs}
            <Button variant="outline" size="sm" onClick={() => { void status.refetch(); void log.refetch() }}>
              <RefreshCw className="size-3.5" />
              {t('horeroute.refresh')}
            </Button>
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">HoreBridge · 127.0.0.1:{status.data?.bridgePort ?? 31416}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
            {status.data?.reachable
              ? <><CheckCircle2 className="size-4 text-emerald-600" />{status.data.health?.status ?? 'ok'}{status.data.health?.version ? ` v${status.data.health.version}` : ''}</>
              : <><XCircle className="size-4 text-destructive" />{t('horeroute.unreachable')}</>}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">{t('horeroute.upstream')}</p>
          <p className="mt-1 text-sm font-medium">{ready ? t('horeroute.upstreamReady') : t('horeroute.upstreamDown')}</p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">{t('horeroute.profileCard')}</p>
          <p className="mt-1 break-all font-mono text-xs">{profile.data?.path ?? '—'}</p>
        </div>
      </div>

      <h2 className="mb-2 text-base font-semibold">{t('horeroute.logTitle')}</h2>
      <div className="mb-6 overflow-x-auto rounded-lg border">
        {log.isPending ? <Skeleton className="h-40 w-full" /> : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-2">{t('horeroute.colTime')}</th>
                <th className="p-2">{t('horeroute.colKind')}</th>
                <th className="p-2">{t('horeroute.colDetail')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && (
                <tr><td colSpan={3} className="p-4 text-muted-foreground">{t('horeroute.logEmpty')}</td></tr>
              )}
              {lines.slice().reverse().map((l, i) => (
                <tr key={`${l.ts}-${l.tag ?? ''}-${i}`} className="border-b last:border-0">
                  <td className="whitespace-nowrap p-2 font-mono text-muted-foreground">{l.ts.slice(11, 19)}</td>
                  <td className="p-2"><KindBadge kind={l.kind} status={l.status} /></td>
                  <td className="p-2 font-mono">
                    {l.kind === 'request'
                      ? <span>{l.model} → <b>{l.route}</b> <span className="text-muted-foreground">#{l.tag}</span></span>
                      : <span className="text-muted-foreground">{l.text}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <h2 className="mb-2 text-base font-semibold">{t('horeroute.profileTitle')}</h2>
      <div className="space-y-3 rounded-lg border p-4">
        {!current && <Skeleton className="h-20 w-full" />}
        {current && (
          <>
            <label className="block text-xs">
              <span className="text-muted-foreground">inference.baseUrl</span>
              <input
                value={current.baseUrl}
                onChange={e => setDraft({ ...current, baseUrl: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-3 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </label>
            <label className="block text-xs">
              <span className="text-muted-foreground">inference.credential.apiKey</span>
              <input
                type="password"
                value={current.apiKey}
                onChange={e => setDraft({ ...current, apiKey: e.target.value })}
                autoComplete="off"
                className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-3 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={!draft || save.isPending}
                onClick={() => draft && save.mutate({ inference: { baseUrl: draft.baseUrl, credential: { apiKey: draft.apiKey } } })}
              >
                <Save className="size-3.5" />
                {save.isPending ? t('common.saving') : t('horeroute.saveProfile')}
              </Button>
              <Button size="sm" variant="outline" onClick={download}>
                {t('horeanthropic.download')}
              </Button>
              {save.isError && <span className="text-xs text-destructive">{save.error instanceof Error ? save.error.message : t('common.unknownError')}</span>}
              {save.isSuccess && <span className="text-xs text-emerald-600">{t('horeroute.profileSaved')}</span>}
            </div>
          </>
        )}
      </div>

      <HoreRouteClassic />
    </div>
  )
}

type RouteTab = 'gateway' | 'strategy' | 'wizard'

const TABS: { value: RouteTab; labelKey: string }[] = [
  { value: 'gateway', labelKey: 'horeroute.tabGateway' },
  { value: 'strategy', labelKey: 'horeroute.tabStrategy' },
  { value: 'wizard', labelKey: 'horeroute.tabWizard' },
]

// HoreRoute — top-level tab (Fatia 8). Sub-tabs via ?tab=: gateway (default,
// live status + log + profile + HoreRoute Clássico), routing strategy (moved
// here from HoreLLM) and the guided setup wizard.
export default function HoreRoutePage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('tab')
  const tab: RouteTab = TABS.some(tb => tb.value === requested) ? (requested as RouteTab) : 'gateway'

  const setTab = (next: RouteTab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'gateway') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  const segmented = (
    <SegmentedControl
      value={tab}
      onValueChange={setTab}
      options={TABS.map(tb => ({ value: tb.value, label: t(tb.labelKey) }))}
      ariaLabel={t('horeroute.title')}
      className="w-full sm:w-auto"
    />
  )

  return (
    <div>
      {tab === 'gateway' ? (
        <GatewayTab tabs={segmented} />
      ) : (
        <>
          <div className="mb-4 flex justify-end">{segmented}</div>
          {tab === 'strategy' && <RoutingStrategyCard />}
          {tab === 'wizard' && <HoreRouteWizard />}
        </>
      )}
    </div>
  )
}
