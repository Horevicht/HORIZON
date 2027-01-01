// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import type { KeyCheckUnavailableReason } from '../../../../shared/types'

/** The i18n key that explains why a key is never checked automatically (#1545). */
export function noAutoCheckHintKey(reason: KeyCheckUnavailableReason | undefined): string {
  return reason === 'quota' ? 'keys.noAutoCheckQuotaHint' : 'keys.noAutoCheckHint'
}
