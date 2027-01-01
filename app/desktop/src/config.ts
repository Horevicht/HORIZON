// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { GpuRecoveryState } from './gpu-recovery.js';

export interface DesktopConfig {
  port?: number;
  theme?: 'dark' | 'light' | 'system' | 'matrix';
  // Matrix code-rain background. Absent means ON — a user toggle so low-spec
  // machines can turn the animation off without losing the green theme.
  codeRain?: boolean;
  // BCP-47 locale mirrored from the dashboard (en, zh-CN, fr, es, pt-BR).
  locale?: string;
  // Bind the embedded server to 0.0.0.0 instead of 127.0.0.1 so other devices
  // on the LAN / Tailscale can reach it (#442, #418). Off by default: exposes
  // the API, guarded only by the unified key. Applied at next server start.
  lanAccess?: boolean;
  // App version the "macOS is hiding your menu-bar icon" notice was last shown
  // for (#807). Explaining the fix once per version is enough; the tray can stay
  // hidden for as long as the user wants it hidden.
  trayHiddenNoticeVersion?: string;
  // Show the app in the Dock as well as the menu bar. On by default: the tray
  // icon alone is a poor "is it running?" signal, and macOS 26 can hide it
  // outright (#807). Users who want the lean menu-bar-only look turn it off.
  showInDock?: boolean;
  // Set once the dashboard has been opened at startup to show a first-time
  // Windows user the app is running; the tray icon starts out hidden in the
  // overflow flyout there (#1353).
  launchDashboardShown?: boolean;
  // Windows GPU-process recovery step for one app version (#1759). See
  // gpu-recovery.ts.
  gpuRecovery?: GpuRecoveryState;
  // GitHub token used by the updater when the release repo is private
  // (Horevicht/HORIZON). Read-only, fine-grained, only 'Contents' needed.
  updateToken?: string;
  // HoreBox (the Windows machine that runs Ollama for the HoreOLLAMA route):
  // host/IP the bridge talks to, its MAC for the wake-on-LAN magic packet and
  // the LAN broadcast address to send it. Empty host -> 127.0.0.1 (local Ollama).
  horeboxHost?: string;
  horeboxMac?: string;
  horeboxBroadcast?: string;
}

function configPath(): string {
  return path.join(app.getPath('userData'), 'config.json');
}

export function loadConfig(): DesktopConfig {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8')) as DesktopConfig;
  } catch {
    return {};
  }
}

export function saveConfig(cfg: DesktopConfig): void {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2));
  } catch (err) {
    console.warn('[desktop] could not persist config:', err);
  }
}
