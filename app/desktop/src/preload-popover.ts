// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
// Built to build/preload-popover.cjs. Exposes the minimal IPC surface the
// popover UI needs — no Node access in the renderer.
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('freeapi', {
  snapshot: () => ipcRenderer.invoke('freeapi:snapshot'),
  openDashboard: () => ipcRenderer.invoke('freeapi:open-dashboard'),
  openPath: (path: string) => ipcRenderer.invoke('freeapi:open-path', path),
  copyBaseUrl: (kind: 'openai' | 'anthropic') => ipcRenderer.invoke('freeapi:copy-base-url', kind),
  copyApiKey: () => ipcRenderer.invoke('freeapi:copy-api-key'),
  setLoginItem: (open: boolean) => ipcRenderer.invoke('freeapi:set-login-item', open),
  quit: () => ipcRenderer.invoke('freeapi:quit'),
  onRefresh: (cb: () => void) => ipcRenderer.on('freeapi:refresh', cb),
});
