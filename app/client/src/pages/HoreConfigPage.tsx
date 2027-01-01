import { lazy, Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { SettingsSections } from '@/components/settings-dialog'
import { UpdatesDialog } from '@/components/updates-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n'
import { HoreScaleRemote } from '@/components/hore-scale-remote'

// HoreConfig — the configuration hub: general settings (the SettingsDialog
// body), HoreOTA (the Updates dialog, inline), HoreMemoryCard (export/import
// the card) and HoreRoute (the old gateway page). Those three stopped being
// top-level tabs; they live here as sub-tabs.
const HoreMemoryCardPage = lazy(() => import('@/pages/HoreMemoryCardPage'))

type ConfigTab = 'general' | 'ota' | 'memory' | 'remote'

const TABS: { value: ConfigTab; labelKey: string }[] = [
  { value: 'general', labelKey: 'horeconfig.tabGeneral' },
  { value: 'ota', labelKey: 'nav.horeota' },
  { value: 'memory', labelKey: 'nav.horememory' },
  { value: 'remote', labelKey: 'horeconfig.tabRemote' },
]

export default function HoreConfigPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('tab')
  const tab: ConfigTab = TABS.some(tb => tb.value === requested) ? (requested as ConfigTab) : 'general'
  const [otaOpen, setOtaOpen] = useState(tab === 'ota')

  // Opening the OTA sub-tab on mount (or via the old /horeota link) opens the
  // dialog; closing it keeps the sub-tab so the user can reopen in one click.
  useEffect(() => {
    if (tab === 'ota') setOtaOpen(true)
  }, [tab])

  const setTab = (next: ConfigTab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'general') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  const segmented = (
    <SegmentedControl
      value={tab}
      onValueChange={setTab}
      options={TABS.map(tb => ({ value: tb.value, label: t(tb.labelKey) }))}
      ariaLabel={t('horeconfig.title')}
      className="w-full sm:w-auto"
    />
  )

  return (
    <div>
      {tab === 'general' ? (
        <>
          <PageHeader title={t('horeconfig.title')} description={t('horeconfig.description')} actions={segmented} />
          <div className="flex flex-col overflow-hidden rounded-xl border">
            <SettingsSections />
          </div>
        </>
      ) : (
        <>
          <div className="mb-3 flex justify-end">{segmented}</div>
          {tab === 'ota' && (
            <div className="rounded-lg border p-4">
              <p className="text-sm font-medium">{t('nav.horeota')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('horeconfig.otaHint')}</p>
              <button
                type="button"
                onClick={() => setOtaOpen(true)}
                className="mt-3 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
              >
                {t('settings.checkForUpdates')}
              </button>
            </div>
          )}
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            {tab === 'memory' && <HoreMemoryCardPage />}
            {tab === 'remote' && <HoreScaleRemote />}
          </Suspense>
        </>
      )}
      <UpdatesDialog open={otaOpen} onOpenChange={setOtaOpen} />
    </div>
  )
}
