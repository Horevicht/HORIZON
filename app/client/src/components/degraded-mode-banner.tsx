// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useI18n } from '@/i18n'
import type { HealthData } from '@/components/keys/shared'

/**
 * HoreLLM: visible signal for server-side degraded mode.
 *
 * The router stops exploring unproven models when too few providers are
 * healthy (DEGRADED_HEALTHY_RATIO, default 0.5). Before HoreLLM the user only
 * noticed "everything got slower" with no explanation — this banner names the
 * state and its cause in plain language, sourced from /api/health.
 */
export function DegradedModeBanner() {
  const { t } = useI18n()
  const { data } = useQuery<HealthData>({
    queryKey: ['health'],
    queryFn: () => apiFetch('/api/health'),
    refetchInterval: 30000,
  })

  const degradation = data?.degradation
  if (!degradation || degradation.state !== 'degraded') return null

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        {t('status.degradedModeWarning')}{' '}
        <strong>
          {degradation.healthyProviders}/{degradation.totalProviders}
        </strong>
      </span>
    </div>
  )
}
