import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { AnthropicSection } from '@/components/keys/anthropic-section'
import { useI18n } from '@/i18n'

// HoreAnthropic — integração com o Claude Desktop. Mostra o perfil
// HoreRoute.json que o bridge gera no boot (o "cartucho" que o Claude Desktop
// importa) e permite baixá-lo. O perfil carrega a chave unificada: só o dono
// logado o vê (rota /api/horizon/anthropic-profile atrás de requireAuth).
interface ProfileResponse {
  path: string
  profile: {
    $schemaVersion?: number
    inference?: { baseUrl?: string; provider?: string }
    models?: { list?: Array<{ name: string; labelOverride?: string; anthropicFamilyTier?: string }> }
  }
}

export default function HoreAnthropicPage() {
  const { t } = useI18n()
  const { data, isPending, isError } = useQuery<ProfileResponse>({
    queryKey: ['horizon', 'anthropic-profile'],
    queryFn: () => apiFetch('/api/horizon/anthropic-profile'),
    retry: false,
  })

  const download = () => {
    if (!data) return
    const blob = new Blob([JSON.stringify(data.profile, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'HoreRoute.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const models = data?.profile?.models?.list ?? []

  return (
    <div>
      <PageHeader
        title={t('horeanthropic.title')}
        description={t('horeanthropic.description')}
      />

      {isPending && <Skeleton className="h-24 w-full" />}
      {isError && (
        <p className="text-sm text-muted-foreground">{t('horeanthropic.notFound')}</p>
      )}
      {data && (
        <div className="space-y-4">
          <div className="rounded-lg border p-4">
            <p className="text-sm font-medium">{t('horeanthropic.profileLabel')}</p>
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{data.path}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('horeanthropic.baseUrl')}: <span className="font-mono">{data.profile?.inference?.baseUrl ?? '—'}</span>
            </p>
            <Button className="mt-3" variant="outline" onClick={download}>
              <Download />
              {t('horeanthropic.download')}
            </Button>
          </div>

          <div>
            <h2 className="mb-2 text-base font-semibold">{t('horeanthropic.modelsTitle')}</h2>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">{t('horeanthropic.colModel')}</th>
                    <th className="p-2">{t('horeanthropic.colLabel')}</th>
                  </tr>
                </thead>
                <tbody>
                  {models.map((m) => (
                    <tr key={m.name} className="border-b last:border-0">
                      <td className="p-2 font-mono">{m.name}</td>
                      <td className="p-2">{m.labelOverride ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* The "Anthropic" sub-tab that used to live inside HoreAPI: maps Claude
          families (default/opus/sonnet/haiku) → route or pinned model. */}
      <div className="mt-8">
        <AnthropicSection />
      </div>
    </div>
  )
}
