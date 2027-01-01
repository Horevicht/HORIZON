import fs from 'node:fs'
import { Router } from 'express'
import type { Request, Response } from 'express'
import {
  bridgeStatus, buildProfile, dataDir, profilePath, readBridgeLog, writeProfile,
} from '../services/horizon-gateway.js'
import {
  describeMemoryCard, exportMemoryCard, importMemoryCard, parseMemoryCard,
} from '../services/horizon-memory-card.js'
import { getTailscaleStatus } from '../services/horizon-tailscale.js'

// HORIZON integration endpoints (HoreAnthropic / HoreRoute / HoreMemoryCard
// tabs). Served under /api so they use the dashboard session auth (requireAuth)
// — the Claude profile (HoreRoute.json) and memory cards carry secrets.
export const horizonRouter = Router()

function fail(res: Response, status: number, err: unknown, fallback: string): void {
  res.status(status).json({ error: err instanceof Error ? err.message : fallback })
}

// GET /api/horizon/anthropic-profile — the Claude Desktop profile the bridge
// writes at boot (HoreRoute.json, next to freeapi.db in the userData dir).
horizonRouter.get('/anthropic-profile', (_req: Request, res: Response) => {
  try {
    const file = profilePath()
    if (!fs.existsSync(file)) {
      res.status(404).json({ error: 'HoreRoute.json não encontrado no diretório de dados.' })
      return
    }
    res.json({ path: file, profile: JSON.parse(fs.readFileSync(file, 'utf8')) })
  } catch {
    res.status(500).json({ error: 'Falha ao ler o perfil do Claude.' })
  }
})

// GET /api/horizon/gateway — live status of the local HoreBridge + data dir.
horizonRouter.get('/gateway', async (_req: Request, res: Response) => {
  const status = await bridgeStatus()
  res.json({ bridgePort: 31416, dataDir: dataDir(), ...status })
})

// GET /api/horizon/gateway/log?limit=200 — parsed bridge log (entry log).
horizonRouter.get('/gateway/log', (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 1000)
  res.json(readBridgeLog(limit))
})

// GET /api/horizon/gateway/profile — the Claude Desktop profile on disk, or a
// freshly built one when the bridge has not written it yet.
horizonRouter.get('/gateway/profile', (_req: Request, res: Response) => {
  try {
    const file = profilePath()
    const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
    res.json({ path: file, exists: existing !== null, profile: existing ?? buildProfile() })
  } catch (err) {
    fail(res, 500, err, 'Falha ao montar o perfil.')
  }
})

// PUT /api/horizon/gateway/profile — saves an edited profile to HoreRoute.json
// (the file the Claude Desktop imports; the bridge reads it on next boot).
horizonRouter.put('/gateway/profile', (req: Request, res: Response) => {
  try {
    const body = req.body as { inference?: { baseUrl?: unknown; credential?: { apiKey?: unknown } } } | undefined
    if (!body || typeof body !== 'object' || !body.inference) {
      res.status(400).json({ error: 'Envie o perfil como JSON (objeto com inference).' })
      return
    }
    const built = buildProfile()
    if (typeof body.inference.baseUrl === 'string' && body.inference.baseUrl.trim()) {
      built.inference.baseUrl = body.inference.baseUrl.trim()
    }
    const key = body.inference.credential?.apiKey
    if (typeof key === 'string' && key.trim()) built.inference.credential.apiKey = key.trim()
    const saved = writeProfile(built)
    res.json({ path: saved, profile: built })
  } catch (err) {
    fail(res, 500, err, 'Falha ao salvar o perfil.')
  }
})

// POST /api/horizon/memory-card/export — body { withKeys: boolean } → the card.
horizonRouter.post('/memory-card/export', (req: Request, res: Response) => {
  const withKeys = (req.body as { withKeys?: unknown } | undefined)?.withKeys === true
  try {
    res.json(exportMemoryCard({ withKeys }))
  } catch (err) {
    fail(res, 500, err, 'Falha ao exportar o cartão.')
  }
})

// POST /api/horizon/memory-card/inspect — describes a card before importing.
horizonRouter.post('/memory-card/inspect', (req: Request, res: Response) => {
  try {
    res.json(describeMemoryCard(parseMemoryCard(req.body)))
  } catch (err) {
    fail(res, 400, err, 'Cartão inválido.')
  }
})

// POST /api/horizon/memory-card/import — applies a card to the live DB
// (backup + single transaction). Body: the card JSON itself.
horizonRouter.post('/memory-card/import', (req: Request, res: Response) => {
  try {
    const card = parseMemoryCard(req.body)
    const result = importMemoryCard(card)
    res.json({ ok: true, ...result, card: describeMemoryCard(card) })
  } catch (err) {
    fail(res, 400, err, 'Falha ao importar o cartão.')
  }
})

// GET /api/horizon/tailscale — HoreScale: Tailscale node status so the
// dashboard can show the remote-access URLs. Reads the CLI only; never throws.
horizonRouter.get('/tailscale', async (_req: Request, res: Response) => {
  try {
    res.json(await getTailscaleStatus())
  } catch (err) {
    fail(res, 500, err, 'Falha ao consultar o Tailscale.')
  }
})
