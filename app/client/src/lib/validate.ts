// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// Tiny client-side field validators. Server-side validation stays the source
// of truth; these only power inline field feedback before submit.

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

// Deliberately loose: enough to catch "no @" or trailing dots, not RFC 5322.
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

// HoreLLM login identifier: an email address OR a plain user name
// (letters, digits, . _ -). Mirrors identifierSchema in server routes/auth.ts.
export function isLoginIdentifier(value: string): boolean {
  const v = value.trim()
  if (!v || v.length > 254) return false
  return v.includes('@') ? isEmail(v) : /^[A-Za-z0-9._-]+$/.test(v)
}
