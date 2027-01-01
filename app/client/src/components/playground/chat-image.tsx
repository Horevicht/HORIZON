// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { useEffect, useState } from 'react'
import { attachmentObjectUrl, attachmentSha } from '@/lib/playground-attachments'

// A transcript image. A live data URI renders as-is; a stored reference
// ("attachment:<sha256>") is fetched with the dashboard session first, and a
// shaded box of the same size holds its place until it arrives.
export function ChatImage({ src, className }: { src: string; className?: string }) {
  const sha = attachmentSha(src)
  const [loaded, setLoaded] = useState<{ sha: string; url: string } | null>(null)

  useEffect(() => {
    if (sha === null) return
    let live = true
    attachmentObjectUrl(sha)
      .then(url => { if (live) setLoaded({ sha, url }) })
      .catch(err => console.error('[playground] could not load an image', err))
    return () => { live = false }
  }, [sha])

  const url = sha === null ? src : loaded?.sha === sha ? loaded.url : null
  if (url === null) return <div aria-hidden className={`${className ?? ''} bg-muted`} />
  return <img src={url} alt="" className={className} />
}
