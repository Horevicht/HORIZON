import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n'

// HoreBRIDGES — the bridge hub. It used to be a static page plus three more
// top-level tabs (HoreAnthropic, HoreAgents, HoreAnalysis); now it is the
// first tab and hosts them as sub-tabs so the top bar stops growing.
const HoreAnthropicPage = lazy(() => import('@/pages/HoreAnthropicPage'))
const AgentsPage = lazy(() => import('@/pages/AgentsPage'))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage'))

type BridgesTab = 'bridge' | 'anthropic' | 'agents' | 'analytics'

const TABS: { value: BridgesTab; labelKey: string }[] = [
  { value: 'bridge', labelKey: 'horebridges.tabBridge' },
  { value: 'anthropic', labelKey: 'nav.horeanthropic' },
  { value: 'agents', labelKey: 'nav.agents' },
  { value: 'analytics', labelKey: 'nav.analytics' },
]

const SLOTS = [
  { model: 'claude-opus-5-6', label: 'HoreAMD', route: 'auto:amd', tier: 'opus' },
  { model: 'claude-sonnet-4-6', label: 'HoreNVIDIA', route: 'auto:nvidia', tier: 'sonnet' },
  { model: 'claude-haiku-5-5', label: 'HoreAUTO', route: 'auto', tier: 'haiku' },
  { model: 'claude-3-5-haiku-20241022', label: 'HoreOLLAMA', route: 'gemma4:12b', tier: 'ollama' },
] as const

export default function HoreBridgesPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('tab')
  const tab: BridgesTab = TABS.some(tb => tb.value === requested) ? (requested as BridgesTab) : 'bridge'

  const setTab = (next: BridgesTab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'bridge') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  const segmented = (
    <SegmentedControl
      value={tab}
      onValueChange={setTab}
      options={TABS.map(tb => ({ value: tb.value, label: t(tb.labelKey) }))}
      ariaLabel={t('horebridges.title')}
      className="w-full sm:w-auto"
    />
  )

  return (
    <div>
      {tab === 'bridge' ? (
        <>
          <PageHeader title={t('horebridges.title')} description={t('horebridges.description')} actions={segmented} />

          <div className="rounded-lg border p-4 font-mono text-sm leading-7">
            <div>{t('horebridges.flowClaude')}</div>
            <div className="text-muted-foreground">↓ 127.0.0.1:31416 · HoreBridge</div>
            <div className="text-muted-foreground">↓ 127.0.0.1:31420 · HORIZON router</div>
            <div>{t('horebridges.flowRouter')}</div>
          </div>

          <h2 className="mb-2 mt-6 text-base font-semibold">{t('horebridges.slotsTitle')}</h2>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-2">{t('horebridges.colModel')}</th>
                  <th className="p-2">{t('horebridges.colLabel')}</th>
                  <th className="p-2">{t('horebridges.colRoute')}</th>
                  <th className="p-2">{t('horebridges.colTier')}</th>
                </tr>
              </thead>
              <tbody>
                {SLOTS.map(s => (
                  <tr key={s.model} className="border-b last:border-0">
                    <td className="p-2 font-mono">{s.model}</td>
                    <td className="p-2"><Badge variant="secondary">{s.label}</Badge></td>
                    <td className="p-2 font-mono">{s.route}</td>
                    <td className="p-2">{s.tier}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">{t('horebridges.note')}</p>
        </>
      ) : (
        <div className="mb-3 flex justify-end">{segmented}</div>
      )}

      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        {tab === 'anthropic' && <HoreAnthropicPage />}
        {tab === 'agents' && <AgentsPage />}
        {tab === 'analytics' && <AnalyticsPage />}
      </Suspense>
    </div>
  )
}
