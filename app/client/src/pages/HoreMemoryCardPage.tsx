import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, Upload, KeyRound, KeyRoundIcon } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// HoreMemoryCard — o "memory card" do HORIZON: exporta/importa o cartão de
// configuração (provedores, perfis, modelos, rotas, settings + o perfil do
// Claude) com ou sem as chaves de provedor. Sem chaves = cartão de "reset":
// provedores e modelos viajam, as chaves ficam para o usuário recadastrar.
interface CardManifest {
  schema: string
  created: string
  withKeys: boolean
  counts: Record<string, number>
  hasClaude?: boolean
  sameEncryptionKey?: boolean
}
interface Card { manifest: CardManifest; config: Record<string, unknown[]> }

export default function HoreMemoryCardPage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [withKeys, setWithKeys] = useState(true)
  const [pending, setPending] = useState<{ name: string; card: Card; info: CardManifest } | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const exportCard = useMutation({
    mutationFn: () => apiFetch<Card>('/api/horizon/memory-card/export', {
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

  const inspect = useMutation({
    mutationFn: async (file: File) => {
      const card = JSON.parse(await file.text()) as Card
      const info = await apiFetch<CardManifest>('/api/horizon/memory-card/inspect', {
        method: 'POST',
        body: JSON.stringify(card),
      })
      return { card, info, name: file.name }
    },
    onSuccess: (r) => { setPending(r); setError(null); setResult(null) },
    onError: (e) => { setPending(null); setError(e instanceof Error ? e.message : t('common.unknownError')) },
  })

  const apply = useMutation({
    mutationFn: (card: Card) => apiFetch<{ applied: Record<string, number>; backup: string | null; warning?: string }>(
      '/api/horizon/memory-card/import',
      { method: 'POST', body: JSON.stringify(card) },
    ),
    onSuccess: (r) => {
      setPending(null)
      setResult(`${t('horememory.imported')}${r.backup ? ` (${t('horememory.backup')}: ${r.backup})` : ''}${r.warning ? ` — ${r.warning}` : ''}`)
      void queryClient.invalidateQueries()
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('common.unknownError')),
  })

  const total = pending ? Object.values(pending.info.counts).reduce((a, b) => a + b, 0) : 0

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
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) inspect.mutate(file)
            e.target.value = ''
          }}
        />
        <Button className="mt-4" variant="outline" onClick={() => fileRef.current?.click()} disabled={inspect.isPending}>
          <Upload className="size-4" />
          {t('horememory.chooseFile')}
        </Button>

        {pending && (
          <div className="mt-4 space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
            <p className="font-medium">{pending.name}</p>
            <ul className="text-xs text-muted-foreground">
              <li>{pending.info.withKeys ? t('horememory.cardWithKeys') : t('horememory.cardWithoutKeys')}</li>
              <li>{t('horememory.cardSummary', { created: pending.info.created, tables: pending.info.counts.api_keys ?? 0, total })}</li>
              <li>{pending.info.sameEncryptionKey === false ? t('horememory.otherInstall') : t('horememory.sameInstall')}</li>
            </ul>
            <Button size="sm" onClick={() => apply.mutate(pending.card)} disabled={apply.isPending}>
              {apply.isPending ? t('common.applying') : t('horememory.confirmImport')}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
