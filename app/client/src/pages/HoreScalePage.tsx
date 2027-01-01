import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { HoreScaleRemote } from '@/components/hore-scale-remote'
import { useI18n } from '@/i18n'

// HoreScale — integrates HORIZON routes with Tailscale for remote access.
// Tailscale is installed separately by the user (like Claude Desktop); this
// page only reads its status and shows the URLs a remote device should use.
type ScaleTab = 'overview' | 'remote'

const TABS: { value: ScaleTab; labelKey: string }[] = [
  { value: 'overview', labelKey: 'horescale.overview' },
  { value: 'remote', labelKey: 'horescale.remoteTab' },
]

export default function HoreScalePage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('tab')
  const tab: ScaleTab = TABS.some(tb => tb.value === requested) ? (requested as ScaleTab) : 'overview'

  const setTab = (next: ScaleTab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'overview') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  const segmented = (
    <SegmentedControl
      value={tab}
      onValueChange={setTab}
      options={TABS.map(tb => ({ value: tb.value, label: t(tb.labelKey) }))}
      ariaLabel={t('nav.horescale')}
      className="w-full sm:w-auto"
    />
  )

  return (
    <div>
      <PageHeader title={t('nav.horescale')} description={t('horescale.description')} actions={segmented} />
      {tab === 'overview' && (
        <div className="space-y-4">
          <ol className="list-inside list-decimal space-y-1 text-sm">
            <li>{t('horescale.step1')}</li>
            <li>{t('horescale.step2')}</li>
            <li>{t('horescale.step3')}</li>
          </ol>
        </div>
      )}
      {tab === 'remote' && <HoreScaleRemote />}
    </div>
  )
}
