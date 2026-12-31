import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/i18n'

// HoreBRIDGES — a estratégia do bridge: como o Claude Desktop fala com o
// HORIZON (Claude → HoreBridge 127.0.0.1:31416 → app 127.0.0.1:31420) e os
// 4 slots de modelo que o perfil HoreRoute.json expõe. Página estática de
// referência: o estado vivo do bridge fica no /health e /ready do próprio
// bridge (31416), fora do CORS do client — não fingimos buscá-lo aqui.
const SLOTS = [
  { model: 'claude-opus-5-6', label: 'HoreAMD', route: 'auto:amd', tier: 'opus' },
  { model: 'claude-sonnet-4-6', label: 'HoreNVIDIA', route: 'auto:nvidia', tier: 'sonnet' },
  { model: 'claude-haiku-5-5', label: 'HoreAUTO', route: 'auto', tier: 'haiku' },
  { model: 'claude-3-5-haiku-20241022', label: 'HoreOLLAMA', route: 'gemma4:12b', tier: 'ollama' },
] as const

export default function HoreBridgesPage() {
  const { t } = useI18n()
  return (
    <div>
      <PageHeader
        title={t('horebridges.title')}
        description={t('horebridges.description')}
      />

      <div className="rounded-lg border p-4 font-mono text-sm leading-7">
        <div>{t('horebridges.flowClaude')}</div>
        <div className="text-muted-foreground">↓ 127.0.0.1:31416 · HoreBridge</div>
        <div className="text-muted-foreground">↓ 127.0.0.1:31420 · HORIZON router</div>
        <div>{t('horebridges.flowRouter')}</div>
      </div>

      <h2 className="mt-6 mb-2 text-base font-semibold">{t('horebridges.slotsTitle')}</h2>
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
            {SLOTS.map((s) => (
              <tr key={s.model} className="border-b last:border-0">
                <td className="p-2 font-mono">{s.model}</td>
                <td className="p-2">{s.label}</td>
                <td className="p-2 font-mono">{s.route}</td>
                <td className="p-2">
                  <Badge variant="secondary">{s.tier}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">{t('horebridges.note')}</p>
    </div>
  )
}
