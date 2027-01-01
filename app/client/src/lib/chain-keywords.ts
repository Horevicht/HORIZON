// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// Keyword rules for named chains (#1868). Mirrors server/src/services/
// profile-models.ts so the dashboard preview shows what a save will add.

export function parseKeywords(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map(word => word.trim().toLowerCase())
    .filter((word, index, words) => word !== '' && words.indexOf(word) === index)
}

export function matchesKeywords(modelId: string, include: string[], exclude: string[]): boolean {
  const id = modelId.toLowerCase()
  return include.some(word => id.includes(word)) && !exclude.some(word => id.includes(word))
}
