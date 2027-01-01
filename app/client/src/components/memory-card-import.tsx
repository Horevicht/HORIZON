import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'

// Memory card IMPORT flow, extracted from HoreMemoryCardPage so the HoreRoute
// wizard can reuse it as the "insert memory card" bypass on every step.
export interface CardManifest {
  schema: string
  created: string
  withKeys: boolean
  counts: Record<string, number>
  hasClaude?: boolean
  sameEncryptionKey?: boolean
}
export interface Card { manifest: CardManifest; config: Record<string, unknown[]> }

export function MemoryCardImport({ onImported }: { onImported?: (result: string) => void }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<{ name: string; card: Card; info: CardManifest } | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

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
      const text = `${t('horememory.imported')}${r.backup ? ` (${t('horememory.backup')}: ${r.backup})` : ''}${r.warning ? ` — ${r.warning}` : ''}`
      setResult(text)
      void queryClient.invalidateQueries()
      onImported?.(text)
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('common.unknownError')),
  })

  const total = pending ? Object.values(pending.info.counts).reduce((a, b) => a + b, 0) : 0

  return (
    <div>
      {result && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-400">{result}</p>}
      {error && <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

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
    </div>
  )
}
