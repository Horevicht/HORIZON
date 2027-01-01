import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { markHelperBackgroundOnly } from '../../scripts/after-pack-mac-helpers.mjs';

// LaunchServices indexes the Electron helper apps inside Contents/Frameworks
// as launchable bundles; afterPack marks them background-only so only the one
// HORIZON.app shows up.
const HELPER_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleIdentifier</key>
	<string>com.horebridges.desktop.helper</string>
	<key>LSUIElement</key>
	<true/>
</dict>
</plist>
`;

describe('macOS helper plists', () => {
  let dir: string;
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

  it('adds LSBackgroundOnly to a helper Info.plist once', () => {
    dir = mkdtempSync(join(tmpdir(), 'helper-plist-'));
    const plist = join(dir, 'Info.plist');
    writeFileSync(plist, HELPER_PLIST);

    expect(markHelperBackgroundOnly(plist)).toBe(true);
    const xml = readFileSync(plist, 'utf8');
    expect(xml).toContain('<key>LSBackgroundOnly</key>');
    expect(xml).toContain('<key>LSUIElement</key>');

    // Idempotent: a second run leaves the file untouched.
    expect(markHelperBackgroundOnly(plist)).toBe(false);
    expect(readFileSync(plist, 'utf8')).toBe(xml);
  });

  it('is a no-op for a missing plist', () => {
    dir = mkdtempSync(join(tmpdir(), 'helper-plist-'));
    const missing = join(dir, 'nope.plist');
    expect(markHelperBackgroundOnly(missing)).toBe(false);
    expect(existsSync(missing)).toBe(false);
  });
});
