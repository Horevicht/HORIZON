import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface TailscaleStatus {
  installed: boolean;
  running: boolean;
  version?: string;
  error?: string;
  self?: {
    hostname: string;
    ipv4: string;
    dnsName: string;
  };
  peers?: Array<{
    name: string;
    ip: string;
    online: boolean;
    os: string;
  }>;
}

export function parseTailscaleStatus(statusJson: any): Partial<TailscaleStatus> {
  if (!statusJson || !statusJson.Self) {
    return { running: false };
  }

  const self = {
    hostname: statusJson.Self.HostName || '',
    ipv4: (statusJson.Self.TailscaleIPs || [])[0] || '',
    dnsName: (statusJson.Self.DNSName || '').replace(/\.$/, ''),
  };

  const peers: TailscaleStatus['peers'] = [];
  const peerMap = statusJson.Peer || {};
  for (const key in peerMap) {
    const p = peerMap[key];
    const name = p.HostName || p.Name || '';
    if (!name) continue;
    peers.push({
      name,
      ip: (p.TailscaleIPs || [])[0] || '',
      online: !!p.Online,
      os: p.OS || '',
    });
  }

  return { running: true, self, peers };
}

export async function getTailscaleStatus(): Promise<TailscaleStatus> {
  // Paths to check for tailscale binary
  const binPaths = [
    process.env.TAILSCALE_BIN,
    '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
    'tailscale',
  ].filter(Boolean) as string[];

  let binary = '';
  for (const p of binPaths) {
    try {
      await execFileAsync(p, ['--version'], { timeout: 1000 });
      binary = p;
      break;
    } catch (e: any) {
      if (e.code !== 'ENOENT') {
        // Exists but maybe errored, could be the right binary
        binary = p;
        break;
      }
    }
  }

  if (!binary) {
    return { installed: false, running: false };
  }

  let version: string | undefined;
  try {
    const { stdout } = await execFileAsync(binary, ['--version'], { timeout: 2000 });
    version = stdout.split('\n')[0]?.trim();
  } catch {}

  try {
    const { stdout } = await execFileAsync(binary, ['status', '--json'], { timeout: 3000, maxBuffer: 2 * 1024 * 1024 });
    const json = JSON.parse(stdout);
    return {
      installed: true,
      version,
      ...parseTailscaleStatus(json),
    } as TailscaleStatus;
  } catch (e: any) {
    return {
      installed: true,
      running: false,
      version,
      error: e.stderr?.split('\n')[0]?.slice(0, 200) || e.message?.slice(0, 200),
    };
  }
}
