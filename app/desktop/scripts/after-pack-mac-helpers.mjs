// Electron's helper apps inside Contents/Frameworks (GPU, Renderer, Plugin,
// the bare one) are launchable bundles in their own right: Finder lists them
// and LaunchServices indexes them, which is what put four extra "HORIZON
// Helper" entries into the user's Open With / Launchpad lists. Marking each
// helper as a background-only agent (LSBackgroundOnly = true) and unregistering
// it from LaunchServices at the end of the build keeps only the one real
// HORIZON.app visible. Runs on macOS only; helpers stay signed as before —
// we run before signing (afterPack) so the plist edit is inside the signature.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

// PlistBuddy-free: a minimal plist text edit is enough because Electron's
// helper Info.plist is an XML plist (plain <key>/<value> pairs).
export function markHelperBackgroundOnly(plistPath) {
  if (!existsSync(plistPath)) return false;
  let xml = readFileSync(plistPath, 'utf8');
  if (xml.includes('<key>LSBackgroundOnly</key>')) return false;
  if (!xml.includes('<key>LSUIElement</key>')) return false;
  xml = xml.replace(
    /(<key>LSUIElement<\/key>\s*<true\/>)/,
    '$1\n\t<key>LSBackgroundOnly</key>\n\t<true/>',
  );
  writeFileSync(plistPath, xml);
  return true;
}

export function helperBundleDirs(frameworksDir) {
  if (!existsSync(frameworksDir)) return [];
  return readdirSync(frameworksDir)
    .filter(name => name.startsWith('HORIZON Helper') && name.endsWith('.app'))
    .map(name => join(frameworksDir, name));
}

export function unregisterFromLaunchServices(appPath) {
  try {
    execFileSync(LSREGISTER, ['-u', appPath], { stdio: 'ignore' });
  } catch { /* LaunchServices is best-effort; a missing entry is fine */ }
}

export function markMacHelpersBackgroundOnly(context) {
  const appPath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  const frameworksDir = join(appPath, 'Contents', 'Frameworks');
  for (const bundle of helperBundleDirs(frameworksDir)) {
    markHelperBackgroundOnly(join(bundle, 'Contents', 'Info.plist'));
  }
}

// Without a Developer ID electron-builder skips signing entirely, and the main
// binary stays linker-signed: Squirrel.Mac then rejects the OTA zip with
// SQRLCodeSignatureErrorDomain. Locally (no CSC_LINK / no Apple credentials) we
// ad-hoc sign the whole bundle after the helper plist edits, which is enough
// for Squirrel to validate and install the update.
export function adhocSignApp(appPath) {
  const identity = process.env.CSC_NAME || process.env.CSC_LINK;
  if (identity) return false; // CI with a real certificate signs for real.
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'ignore' });
  return true;
}
