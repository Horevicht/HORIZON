// macOS fallback install path for an ad-hoc signed build.
//
// Squirrel.Mac validates the downloaded app against the RUNNING app's code
// requirement. An ad-hoc signature pins that requirement to the cdhash, so a
// new build never satisfies it and Squirrel refuses to install
// (SQRLCodeSignatureErrorDomain). When that happens we install the same
// downloaded zip ourselves: ditto it over the installed bundle after quit, then
// reopen the app.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface ManualInstallPlan {
  /** The downloaded update zip (Squirrel's pending cache). */
  zipPath: string;
  /** The installed .app bundle that will be replaced. */
  appPath: string;
  /** Where the zip is extracted before copying. */
  extractDir: string;
}

/** electron-updater's cache root on macOS: ~/Library/Caches. */
export function updaterCacheDir(): string {
  return path.join(os.homedir(), 'Library', 'Caches', 'freellmapi-desktop-updater');
}

/** The downloaded update zip inside electron-updater's cache. */
export function findDownloadedUpdate(zipFileName: string, cacheDir: string): string | null {
  if (zipFileName) {
    const pending = path.join(cacheDir, 'pending', zipFileName);
    if (fs.existsSync(pending)) return pending;
  }
  try {
    const dir = path.join(cacheDir, 'pending');
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.zip')) return path.join(dir, name);
    }
  } catch { /* no pending dir */ }
  return null;
}

/** Resolve the installed bundle from the running executable: …/HORIZON.app/Contents/MacOS/HORIZON. */
export function appBundleFromExecutable(execPath: string): string {
  const contents = path.dirname(path.dirname(execPath)); // …/HORIZON.app/Contents
  return path.dirname(contents); // …/HORIZON.app
}

export function buildManualInstallPlan(execPath: string, cacheDir: string, zipFileName: string): ManualInstallPlan | null {
  const zipPath = findDownloadedUpdate(zipFileName, cacheDir);
  if (!zipPath) return null;
  return {
    zipPath,
    appPath: appBundleFromExecutable(execPath),
    extractDir: path.join(cacheDir, 'pending-extract'),
  };
}

/**
 * Run the replacement in a detached shell: wait for this process to exit, unpack
 * the zip, swap the bundle (ditto -x keeps the .app's signature), reopen it.
 */
export function manualInstallScript(plan: ManualInstallPlan, pid: number): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return [
    '#!/bin/sh',
    `while kill -0 ${pid} 2>/dev/null; do sleep 0.2; done`,
    `rm -rf ${q(plan.extractDir)} && mkdir -p ${q(plan.extractDir)}`,
    `ditto -x -k ${q(plan.zipPath)} ${q(plan.extractDir)} || exit 1`,
    `rm -rf ${q(plan.appPath)} || exit 1`,
    `ditto ${q(path.join(plan.extractDir, path.basename(plan.appPath)))} ${q(plan.appPath)} || exit 1`,
    `xattr -dr com.apple.quarantine ${q(plan.appPath)} 2>/dev/null`,
    `open -a ${q(plan.appPath)}`,
    'exit 0',
  ].join('\n');
}

/** Write the script and start it detached; the caller then quits the app. */
export function scheduleManualInstall(plan: ManualInstallPlan, pid: number): void {
  const scriptPath = path.join(path.dirname(plan.extractDir), 'apply-update.sh');
  fs.writeFileSync(scriptPath, manualInstallScript(plan, pid), { mode: 0o700 });
  const child = spawn('/bin/sh', [scriptPath], { detached: true, stdio: 'ignore' });
  child.unref();
}

/** True when the error is Squirrel refusing the update on code signature. */
export function isCodeSignatureRejection(err: unknown): boolean {
  const text = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  return /SQRLCodeSignatureErrorDomain|code signature .*did not pass validation|requirement/i.test(text);
}
