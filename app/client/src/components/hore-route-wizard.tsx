import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, CreditCard, Download, XCircle, ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/copy-button'
import { MemoryCardImport } from '@/components/memory-card-import'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// Setup wizard for a raw machine (the old HoreClaude terminal wizard, now in
// the UI): key → profile → import into Claude → done. Every step carries the
// "Inserir memory card" bypass: a card is the "save supremo" that skips the
// guided configuration.
interface GatewayStatus { reachable: boolean; ready: { ok: boolean } | null }
interface ProfileResponse { path: string; exists: boolean; profile: unknown }

const STEPS = ['horeroute.wizard.stepCard', 'horeroute.wizard.stepKey', 'horeroute.wizard.stepImport', 'horeroute.wizard.stepDone']

export function HoreRouteWizard() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [showCard, setShowCard] = useState(false)
  const [imported, setImported] = useState(false)

  const key = useQuery<{ apiKey: string }>({
    queryKey: ['settings', 'api-key'],
    queryFn: () => apiFetch('/api/settings/api-key'),
  })
  const gateway = useQuery<GatewayStatus>({
    queryKey: ['horizon', 'gateway'],
    queryFn: () => apiFetch('/api/horizon/gateway'),
  })
  const profile = useQuery<ProfileResponse>({
    queryKey: ['horizon', 'gateway', 'profile'],
    queryFn: () => apiFetch('/api/horizon/gateway/profile'),
  })

  const hasKey = Boolean(key.data?.apiKey)
  const gatewayOk = Boolean(gateway.data?.reachable && gateway.data?.ready?.ok)
  const profileOk = Boolean(profile.data?.exists)

  const downloadProfile = () => {
    if (!profile.data) return
    const blob = new Blob([JSON.stringify(profile.data.profile, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'HoreRoute.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const check = (ok: boolean, label: string) => (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-muted-foreground" />}
      <span>{label}</span>
    </li>
  )

  const cardButton = (
    <Button size="sm" variant="outline" onClick={() => setShowCard(v => !v)}>
      <CreditCard className="size-3.5" />
      {t('horeroute.wizard.insertCard')}
    </Button>
  )

  return (
    <div className="rounded-xl border p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{t('horeroute.wizard.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('horeroute.wizard.subtitle')}</p>
        </div>
        {cardButton}
      </div>

      <ol className="mb-4 flex flex-wrap gap-2 text-xs">
        {STEPS.map((k, i) => (
          <li
            key={k}
            className={`rounded-full border px-2.5 py-1 ${i === step ? 'bg-foreground text-background' : i < step ? 'text-foreground' : 'text-muted-foreground'}`}
          >
            {i + 1}. {t(k)}
          </li>
        ))}
      </ol>

      {showCard && (
        <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
          <p className="mb-1 text-xs text-muted-foreground">{t('horeroute.wizard.cardHint')}</p>
          <MemoryCardImport onImported={() => setImported(true)} />
        </div>
      )}
      {imported && <p className="mb-3 text-sm text-emerald-600">{t('horeroute.wizard.imported')}</p>}

      {step === 0 && (
        <div className="space-y-2 text-sm">
          <p>{t('horeroute.wizard.welcome')}</p>
          <p className="text-xs text-muted-foreground">{t('horeroute.wizard.welcomeCard')}</p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <ul className="space-y-1.5">
            {check(hasKey, t('horeroute.wizard.checkKey'))}
            {check(profileOk, t('horeroute.wizard.checkProfile', { path: profile.data?.path ?? 'HoreRoute.json' }))}
            {check(gatewayOk, t('horeroute.wizard.checkGateway'))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {hasKey && key.data?.apiKey && <CopyButton text={key.data.apiKey} label={t('horeroute.wizard.copyKey')} />}
            <Button size="sm" variant="outline" onClick={() => { void gateway.refetch(); void profile.refetch(); void key.refetch() }}>
              {t('horeroute.wizard.testConnection')}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-2 text-sm">
          <ol className="list-inside list-decimal space-y-1 text-sm">
            {[1, 2, 3, 4, 5].map(n => <li key={n}>{t(`horeroute.wizard.guide${n}`)}</li>)}
          </ol>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={downloadProfile} disabled={!profile.data}>
              <Download className="size-3.5" />
              {t('horeroute.wizard.downloadProfile')}
            </Button>
            {profile.data?.path && <CopyButton text={profile.data.path} label={t('horeroute.wizard.copyPath')} />}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <ul className="space-y-1.5">
            {check(hasKey, t('horeroute.wizard.checkKey'))}
            {check(profileOk, t('horeroute.wizard.checkProfile', { path: profile.data?.path ?? 'HoreRoute.json' }))}
            {check(gatewayOk, t('horeroute.wizard.checkGateway'))}
          </ul>
          <p className="text-xs text-muted-foreground">{t('horeroute.wizard.doneNote')}</p>
          <Button size="sm" onClick={() => navigate('/horeroute')}>{t('horeroute.wizard.openGateway')}</Button>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
        <Button size="sm" variant="ghost" disabled={step === 0} onClick={() => setStep(s => Math.max(0, s - 1))}>
          <ArrowLeft className="size-3.5" />
          {t('horeroute.wizard.back')}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button size="sm" onClick={() => setStep(s => s + 1)}>
            {step === 0 ? t('horeroute.wizard.skip') : t('horeroute.wizard.next')}
            <ArrowRight className="size-3.5" />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
