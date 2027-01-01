import { useQuery } from '@tanstack/react-query'
import { ExternalLink, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { CopyButton } from '@/components/copy-button'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// HoreScale remote-access panel (also embedded in HoreConfig → Acesso remoto).
// Tailscale is installed separately by the user; this only reads its status.
export interface TailscaleStatus {
  installed: boolean
  running: boolean
  version?: string
  error?: string
  self?: { hostname: string; ipv4: string; dnsName: string }
  peers?: Array<{ name: string; ip: string; online: boolean; os: string }>
}

export function HoreScaleRemote() {
  const { t } = useI18n()
  const status = useQuery<TailscaleStatus>({
    queryKey: ['horizon', 'tailscale'],
    queryFn: () => apiFetch('/api/horizon/tailscale'),
    refetchInterval: 30_000,
  })
  const s = status.data

  if (!s || status.isPending) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>

  if (!s.installed) {
    return (
      <div className="rounded-lg border p-4">
        <p className="text-sm">{t('horescale.notInstalled')}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t('horescale.installHint')}</p>
        <a
          href="https://tailscale.com/download/mac"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
        >
          <ExternalLink className="size-3.5" />
          {t('horescale.download')}
        </a>
      </div>
    )
  }

  if (!s.running || !s.self) {
    return (
      <div className="rounded-lg border p-4">
        <Badge variant="outline" className="text-amber-600">
          <TriangleAlert className="size-3" />
          {t('horescale.notRunning')}
        </Badge>
        <p className="mt-2 text-xs text-muted-foreground">{t('horescale.startHint')}</p>
      </div>
    )
  }

  const ip = s.self.ipv4
  const urls = [
    { label: t('horescale.dashboardUrl'), value: `http://${ip}:31420` },
    { label: t('horescale.openaiUrl'), value: `http://${ip}:31420/v1` },
    { label: t('horescale.anthropicUrl'), value: `http://${ip}:31416` },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="text-emerald-600">{t('horescale.running')}</Badge>
        <span className="text-sm font-medium">{s.self.hostname}</span>
        <span className="font-mono text-xs text-muted-foreground">{ip}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t('horescale.lanHint')}</p>
      <ul className="space-y-2">
        {urls.map(u => (
          <li key={u.label} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{u.label}</p>
              <p className="truncate font-mono text-xs">{u.value}</p>
            </div>
            <CopyButton text={u.value} label={u.label} />
          </li>
        ))}
      </ul>
      {s.peers && s.peers.length > 0 && (
        <div className="rounded-lg border">
          <ul className="divide-y">
            {s.peers.map(p => (
              <li key={p.ip} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="font-medium">{p.name}</span>
                <span className="font-mono text-muted-foreground">{p.ip}</span>
                <Badge variant="outline" className={p.online ? 'text-emerald-600' : 'text-muted-foreground'}>
                  {p.online ? t('horescale.peerOnline') : t('horescale.peerOffline')}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
