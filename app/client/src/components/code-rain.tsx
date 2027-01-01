import { useEffect, useRef } from 'react'
import { useTheme } from '@/theme-context'

// Matrix code rain: one fixed canvas behind all app content, classic
// fade-rect trails. Columns step on their own timers (frame-rate independent)
// and accelerate while the pointer is near — that is the "interactive" part.
// The whole component is unmounted when the theme is not matrix or the user
// turned the rain off, so a disabled machine pays nothing.
const GLYPHS = '01アカサタナハマヤラワHORIZON<>=+*#%$[]{}'
const CELL = 14
const BASE_STEP_MS = 60
const POINTER_RADIUS = 140
const POINTER_BOOST = 3.5
const BG = '#050b08'

export function CodeRain() {
  const { isMatrix, codeRain } = useTheme()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const enabled = isMatrix && codeRain

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const pointer = { x: -1, active: false }

    let cols = 0
    let width = 0
    let height = 0
    let drops: number[] = []
    let speeds: number[] = []
    let nextStep: number[] = []
    let raf = 0
    let running = false

    const mono = () => `${CELL}px "Geist Mono Variable", ui-monospace, monospace`
    const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0]

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.font = mono()
      cols = Math.ceil(width / CELL)
      drops = Array.from({ length: cols }, () => (Math.random() * -20) | 0)
      speeds = Array.from({ length: cols }, () => 0.5 + Math.random())
      const now = performance.now()
      nextStep = Array.from({ length: cols }, () => now + Math.random() * 500)
      ctx.fillStyle = BG
      ctx.fillRect(0, 0, width, height)
    }

    // prefers-reduced-motion: one still frame, no rAF loop at all.
    const staticFrame = () => {
      ctx.font = mono()
      for (let i = 0; i < cols; i += 4) {
        const top = (Math.random() * Math.max(1, height - CELL * 12)) | 0
        for (let c = 0; c < 12; c++) {
          ctx.save()
          ctx.globalAlpha = 0.85 - (c / 12) * 0.8
          ctx.fillStyle = 'rgba(134,239,172,0.9)'
          ctx.fillText(glyph(), i * CELL, top + c * CELL)
          ctx.restore()
        }
      }
    }

    const frame = (now: number) => {
      if (!running) return
      // Fade the previous frame toward the background — this is what leaves
      // the trails. Tinted (not black) so the decay reads green-black.
      ctx.fillStyle = 'rgba(5,11,8,0.22)'
      ctx.fillRect(0, 0, width, height)
      ctx.font = mono()
      for (let i = 0; i < cols; i++) {
        if (now < nextStep[i]) continue
        const x = i * CELL
        const near = pointer.active && Math.abs(x - pointer.x) < POINTER_RADIUS
        // Per-column cadence; columns near the pointer step ~3.5x faster and
        // render brighter, so the rain visibly parts around the cursor.
        const interval = (BASE_STEP_MS / speeds[i]) / (near ? POINTER_BOOST : 1)
        nextStep[i] = now + interval
        ctx.fillStyle = near ? 'rgba(226,255,231,0.95)' : 'rgba(134,239,172,0.85)'
        ctx.fillText(glyph(), x, drops[i] * CELL)
        drops[i] += 1
        if (drops[i] * CELL > height && Math.random() > 0.975) {
          drops[i] = (Math.random() * -10) | 0
        }
      }
      raf = requestAnimationFrame(frame)
    }

    const start = () => {
      if (running || reduced) return
      running = true
      raf = requestAnimationFrame(frame)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }

    const onVisibility = () => (document.hidden ? stop() : start())
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX
      pointer.active = true
    }
    const onPointerLeave = (e: PointerEvent) => {
      if (!e.relatedTarget) pointer.active = false
    }

    resize()
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibility)
    if (reduced) {
      staticFrame()
    } else {
      start()
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerout', onPointerLeave)
    }

    return () => {
      stop()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerout', onPointerLeave)
    }
  }, [enabled])

  if (!enabled) return null
  return <canvas ref={canvasRef} id="code-rain" aria-hidden="true" />
}
