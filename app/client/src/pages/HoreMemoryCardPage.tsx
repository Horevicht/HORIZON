import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Download, KeyRound, KeyRoundIcon } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { MemoryCardImport } from '@/components/memory-card-import'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// HoreMemoryCard — o "memory card" do HORIZON: exporta/importa o cartão de
// configuração (provedores, perfis, modelos, rotas, settings + o perfil do
// Claude) com ou sem as chaves de provedor. Sem chaves = cartão de "reset":
// provedores e modelos viajam, as chaves ficam para o usuário recadastrar.

export default function HoreMemoryCardPage() {
  const { t } = useI18n()
  const [withKeys, setWithKeys] = useState(true)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const exportCard = useMutation({
    mutationFn: () => apiFetch<import('@/components/memory-card-import').Card>('/api/horizon/memory-card/export', {
      method: 'POST',
      body: JSON.stringify({ withKeys }),
    }),
    onSuccess: (card) => {
      const stamp = new Date().toISOString().slice(0, 10)
      const name = `HORIZON-memorycard-${stamp}${card.manifest.withKeys ? '' : '-sem-chaves'}.json`
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
      setError(null)
      setResult(t('horememory.exported', { name }))
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('common.unknownError')),
  })



  return (
    <div>
      <PageHeader title={t('horememory.title')} description={t('horememory.description')} />

      {result && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-400">{result}</p>}
      {error && <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <section className="mb-6 rounded-lg border p-4">
        <h2 className="text-base font-semibold">{t('horememory.exportTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('horememory.exportDescription')}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
          <div className="flex items-center gap-2">
            {withKeys ? <KeyRound className="size-4" /> : <KeyRoundIcon className="size-4" />}
            <div>
              <p className="text-sm font-medium">{t('horememory.includeKeys')}</p>
              <p className="text-xs text-muted-foreground">{withKeys ? t('horememory.includeKeysOn') : t('horememory.includeKeysOff')}</p>
            </div>
          </div>
          <Switch aria-label={t('horememory.includeKeys')} checked={withKeys} onCheckedChange={setWithKeys} />
        </div>
        <Button className="mt-4" onClick={() => exportCard.mutate()} disabled={exportCard.isPending}>
          <Download className="size-4" />
          {exportCard.isPending ? t('common.applying') : t('horememory.exportButton')}
        </Button>
      </section>

      <section className="rounded-lg border p-4">
        <h2 className="text-base font-semibold">{t('horememory.importTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('horememory.importDescription')}</p>
        <MemoryCardImport />
      </section>
    </div>
  )
}
