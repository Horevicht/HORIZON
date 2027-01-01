// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { app } from 'electron';
import { loadConfig } from './config.js';

// Supervisor do HoreBridge.py (subprocesso Python), conforme contrato
// HoreBRIDGES ⇄ HoreBridge §1.1. O bridge era um script solto do launchd;
// agora o Electron main é dono do ciclo de vida. Reavaliar a migração
// para rota in-process (opção A) só após estabilidade comprovada.

export type BridgeState = 'starting' | 'ready' | 'degraded' | 'stopping' | 'failed';

const APP_PORT = 31420;
const BRIDGE_PORT = 31416;
const MAX_RESTARTS = 8;
const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;
const HEALTH_TIMEOUT_MS = 1500;
const READY_POLL_MS = 5000;

let child: ChildProcess | null = null;
let state: BridgeState = 'starting';
let restarts = 0;
let restartTimer: NodeJS.Timeout | null = null;
let readyTimer: NodeJS.Timeout | null = null;
let stopped = false;

export function getBridgeState(): BridgeState {
  return state;
}

function bridgeScript(): string {
  const base = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  return path.join(base, 'bridge', 'HoreBridge.py');
}

function pythonBin(): string {
  const candidates = [process.env.HOREBRIDGE_PYTHON, '/usr/local/bin/python3', '/usr/bin/python3'];
  return candidates.find((c) => c && fs.existsSync(c)) ?? 'python3';
}

function httpJson(port: number, p: string): Promise<{ ok: boolean; status?: number }> {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method: 'GET', timeout: HEALTH_TIMEOUT_MS }, (res) => {
      res.resume();
      resolve({ ok: (res.statusCode ?? 0) < 500, status: res.statusCode });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve({ ok: false }));
    req.end();
  });
}

async function refreshReadiness(): Promise<void> {
  if (stopped || !child) return;
  const ready = await httpJson(BRIDGE_PORT, '/ready');
  // Upstream fora não derruba o processo: o supervisor só reclassifica.
  state = ready.ok ? 'ready' : 'degraded';
}

function scheduleRestart(): void {
  if (stopped) return;
  restarts += 1;
  if (restarts > MAX_RESTARTS) {
    state = 'failed';
    console.error(`[bridge] limite de ${MAX_RESTARTS} reinícios atingido — estado failed`);
    return;
  }
  const delay = Math.min(BASE_BACKOFF_MS * 2 ** (restarts - 1), MAX_BACKOFF_MS);
  state = 'starting';
  console.warn(`[bridge] reinício ${restarts}/${MAX_RESTARTS} em ${delay}ms`);
  restartTimer = setTimeout(startBridge, delay);
}

export function startBridge(): void {
  if (child || stopped) return;
  const script = bridgeScript();
  const profile = path.join(app.getPath('userData'), 'HoreRoute.json');
  if (!fs.existsSync(script)) {
    console.warn(`[bridge] script ausente: ${script}`);
    state = 'failed';
    return;
  }
  // HoreBox / HoreWOL: config.json (horeboxHost/horeboxMac/horeboxBroadcast)
  // feeds the bridge's HOREROUTE_* env so a HoreOLLAMA request wakes the box
  // before forwarding. Env vars already set win (set HOREROUTE_OLLAMA_HOST in
  // the shell to override).
  const cfg = loadConfig();
  const horeboxEnv: Record<string, string> = {};
  if (cfg.horeboxHost?.trim()) horeboxEnv.HOREROUTE_OLLAMA_HOST = cfg.horeboxHost.trim();
  if (cfg.horeboxMac?.trim()) horeboxEnv.HOREROUTE_WAKE_MAC = cfg.horeboxMac.trim();
  if (cfg.horeboxBroadcast?.trim()) horeboxEnv.HOREROUTE_WAKE_BROADCAST = cfg.horeboxBroadcast.trim();
  const env = { ...horeboxEnv, ...process.env, HOREROUTE_UPSTREAM: `http://127.0.0.1:${APP_PORT}` };
  const proc = spawn(pythonBin(), [script, profile], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child = proc;
  state = 'starting';
  // Tee the bridge's own stdout (HoreBridge lines) to <userData>/logs/bridge.log
  // so the HoreRoute tab can show the entry log without parsing the app log.
  const bridgeLog = path.join(app.getPath('userData'), 'logs', 'bridge.log');
  proc.stdout?.on('data', (d) => {
    process.stdout.write(`[bridge] ${d}`);
    try {
      fs.mkdirSync(path.dirname(bridgeLog), { recursive: true });
      fs.appendFileSync(bridgeLog, Buffer.isBuffer(d) ? d : Buffer.from(String(d)));
    } catch { /* logging must never take the bridge down */ }
  });
  proc.stderr?.on('data', (d) => process.stderr.write(`[bridge] ${d}`));
  proc.on('exit', (code) => {
    if (child === proc) child = null;
    if (stopped) return;
    console.warn(`[bridge] saiu code=${code}`);
    scheduleRestart();
  });
  // health check inicial: só declara ready depois de /health responder
  void httpJson(BRIDGE_PORT, '/health').then((h) => {
    if (h.ok) state = 'ready';
  });
  readyTimer = setInterval(refreshReadiness, READY_POLL_MS);
  console.log(`[bridge] iniciado pid=${proc.pid} (${script})`);
}

export function stopBridge(): void {
  stopped = true;
  state = 'stopping';
  if (restartTimer) clearTimeout(restartTimer);
  if (readyTimer) clearInterval(readyTimer);
  child?.kill('SIGTERM');
  child = null;
}
