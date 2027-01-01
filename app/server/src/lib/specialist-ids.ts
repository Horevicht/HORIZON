// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
export const isToolcallDecision = (platform: string | undefined, model: string) =>
  (platform === 'openrouter' || platform === 'kilo' || platform === 'nagaai') &&
  (model === 'scaledown/toolcall:free' || model === 'scaledown/toolcall-fast:free');

export const cohereTranslationModels = {
  'command-a-translate-08-2025': 'translation',
  'north-small-translate-09-2026': 'translation',
} as const;
