// One electron-builder afterPack entry for every platform:
//  - Linux: chrome-sandbox becomes root-ownable setuid 4755 (#1229)
//  - macOS: the four Electron Helper apps are marked background-only
//    (see after-pack-mac-helpers.mjs) so LaunchServices stops indexing them.
import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { markMacHelpersBackgroundOnly, adhocSignApp } from './after-pack-mac-helpers.mjs';

export const LINUX_SANDBOX_NAME = 'chrome-sandbox';
export const LINUX_SANDBOX_MODE = 0o4755;

export function chmodLinuxChromeSandbox(appOutDir) {
  const sandbox = join(appOutDir, LINUX_SANDBOX_NAME);
  if (!existsSync(sandbox)) return;
  chmodSync(sandbox, LINUX_SANDBOX_MODE);
}

export default async function afterPack(context) {
  if (context.electronPlatformName === 'linux') chmodLinuxChromeSandbox(context.appOutDir);
  if (context.electronPlatformName === 'darwin') {
    markMacHelpersBackgroundOnly(context);
    adhocSignApp(join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`));
  }
}
