// macOS ad-hoc OTA: Squirrel.Mac rejects the update (cdhash requirement), so
// installUpdate() on darwin swaps the bundle with ditto after quit instead of
// calling quitAndInstall(). Covers the plan/script helpers and the wiring.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  appBundleFromExecutable,
  buildManualInstallPlan,
  findDownloadedUpdate,
  isCodeSignatureRejection,
  manualInstallScript,
} from '../manual-update-mac.js';

describe('manual macOS install helpers', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'horizon-upd-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it('finds the pending update zip by name or by scanning', () => {
    const pending = path.join(dir, 'pending');
    fs.mkdirSync(pending, { recursive: true });
    fs.writeFileSync(path.join(pending, 'HORIZON-9.9.9-macos-arm64.zip'), 'x');
    expect(findDownloadedUpdate('HORIZON-9.9.9-macos-arm64.zip', dir)).toBe(path.join(pending, 'HORIZON-9.9.9-macos-arm64.zip'));
    expect(findDownloadedUpdate('', dir)).toBe(path.join(pending, 'HORIZON-9.9.9-macos-arm64.zip'));
    expect(findDownloadedUpdate('missing.zip', dir)).toBe(path.join(pending, 'HORIZON-9.9.9-macos-arm64.zip'));
  });

  it('returns null when there is no pending zip', () => {
    expect(findDownloadedUpdate('', dir)).toBeNull();
  });

  it('resolves the app bundle from the executable path', () => {
    expect(appBundleFromExecutable('/Applications/HORIZON.app/Contents/MacOS/HORIZON')).toBe('/Applications/HORIZON.app');
  });

  it('builds a plan whose script waits for the pid, unpacks and replaces the bundle', () => {
    const pending = path.join(dir, 'pending');
    fs.mkdirSync(pending, { recursive: true });
    const zip = path.join(pending, 'HORIZON-9.9.9-macos-arm64.zip');
    fs.writeFileSync(zip, 'x');
    const plan = buildManualInstallPlan('/Applications/HORIZON.app/Contents/MacOS/HORIZON', dir, '');
    expect(plan).not.toBeNull();
    const script = manualInstallScript(plan!, 4242);
    expect(script).toContain('while kill -0 4242');
    expect(script).toContain(`ditto -x -k '${zip}'`);
    expect(script).toContain(`rm -rf '/Applications/HORIZON.app'`);
    expect(script).toContain(`ditto '${path.join(dir, 'pending-extract', 'HORIZON.app')}' '/Applications/HORIZON.app'`);
    expect(script).toContain("open -a '/Applications/HORIZON.app'");
  });

  it('recognises Squirrel code-signature rejections', () => {
    expect(isCodeSignatureRejection(new Error('Code signature at URL ... did not pass validation'))).toBe(true);
    expect(isCodeSignatureRejection(new Error('SQRLCodeSignatureErrorDomain'))).toBe(true);
    expect(isCodeSignatureRejection(new Error('net::ERR_INTERNET_DISCONNECTED'))).toBe(false);
  });
});

describe('installUpdate on darwin uses the ditto path, not Squirrel', () => {
  const { events, autoUpdater, schedule } = vi.hoisted(() => {
    const events = new Map<string, (...args: unknown[]) => void>();
    const autoUpdater = {
      autoInstallOnAppQuit: false,
      netSession: { setProxy: async () => {} },
      on: vi.fn((name: string, fn: (...args: unknown[]) => void) => { events.set(name, fn); return autoUpdater; }),
      setFeedURL: vi.fn(),
      checkForUpdates: vi.fn(),
      downloadUpdate: vi.fn(),
      quitAndInstall: vi.fn(),
    };
    return { events, autoUpdater, schedule: vi.fn() };
  });

  vi.mock('electron', () => ({
    app: {
      getVersion: () => '0.16.91',
      getName: () => 'HORIZON',
      isReady: () => true,
      on: vi.fn(),
      whenReady: vi.fn(() => Promise.resolve()),
      quit: vi.fn(),
    },
    BrowserWindow: { fromWebContents: vi.fn(() => null), getAllWindows: vi.fn(() => []) },
    dialog: { showMessageBox: vi.fn(async () => ({ response: 1 })), showErrorBox: vi.fn() },
    Notification: class { static isSupported() { return false; } show() {} },
    shell: { openExternal: vi.fn(async () => {}) },
  }));
  vi.mock('electron-updater', () => ({ default: { autoUpdater } }));

  // Spy instead of vi.mock: mocking the module would also rewrite the helper
  // assertions above (vi.mock is hoisted to the whole file).
  let mod: typeof import('../manual-update-mac.js');
  beforeEach(async () => {
    process.env.FREEAPI_UPDATE_FEED = 'http://127.0.0.1:8099/';
    vi.spyOn(console, 'log').mockImplementation(() => {});
    mod = await import('../manual-update-mac.js');
    vi.spyOn(mod, 'buildManualInstallPlan').mockReturnValue({ zipPath: '/cache/pending/update.zip', appPath: '/Applications/HORIZON.app', extractDir: '/cache/pending-extract' });
    vi.spyOn(mod, 'scheduleManualInstall').mockImplementation(schedule);
  });
  afterEach(() => { delete process.env.FREEAPI_UPDATE_FEED; events.clear(); vi.restoreAllMocks(); vi.clearAllMocks(); });

  it('schedules the detached install and does not call quitAndInstall', async () => {
    const updater = await import('../updater.js');
    updater.initUpdater({ autoCheckEnabled: () => false, backupBeforeUpdate: () => 'backup.db', getLocale: () => 'en', outboundProxyUrl: () => '' });
    expect(autoUpdater.autoInstallOnAppQuit).toBe(false); // darwin: no Squirrel on quit
    events.get('update-downloaded')?.({ version: '0.16.92' });
    const state = await updater.installUpdate();
    expect(state.phase).toBe('ready');
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
  });
});
