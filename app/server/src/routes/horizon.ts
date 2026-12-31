import path from 'node:path'
import fs from 'node:fs'
import { Router } from 'express'
import type { Request, Response } from 'express'
import { getDefaultDbPath } from '../db/index.js'

// HORIZON integration endpoints (HoreAnthropic tab). Served under /api so it
// uses the dashboard session auth (requireAuth) — the Claude profile
// (HoreRoute.json) carries the unified key.
export const horizonRouter = Router()

// GET /api/horizon/anthropic-profile — the Claude Desktop profile the bridge
// writes at boot (HoreRoute.json, next to freeapi.db in the userData dir).
horizonRouter.get('/anthropic-profile', (_req: Request, res: Response) => {
  const profilePath = path.join(path.dirname(getDefaultDbPath()), 'HoreRoute.json')
  try {
    if (!fs.existsSync(profilePath)) {
      res.status(404).json({ error: 'HoreRoute.json não encontrado no diretório de dados.' })
      return
    }
    const raw = fs.readFileSync(profilePath, 'utf8')
    res.json({ path: profilePath, profile: JSON.parse(raw) })
  } catch (err) {
    res.status(500).json({ error: 'Falha ao ler o perfil do Claude.' })
  }
})
