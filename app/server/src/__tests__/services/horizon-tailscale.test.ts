import { describe, it, expect } from 'vitest';
import { parseTailscaleStatus } from '../../services/horizon-tailscale';

describe('parseTailscaleStatus', () => {
  it('handles empty/null input', () => {
    expect(parseTailscaleStatus(null)).toEqual({ running: false });
    expect(parseTailscaleStatus({})).toEqual({ running: false });
  });

  it('parses valid status JSON', () => {
    const mock = {
      Self: {
        HostName: 'my-mac',
        TailscaleIPs: ['100.64.0.1', 'fd7a:1111:2222::1'],
        DNSName: 'my-mac.tailscale.net.',
      },
      Peer: {
        'node1': {
          HostName: 'node-one',
          TailscaleIPs: ['100.64.0.2'],
          Online: true,
          OS: 'linux',
        },
        'node2': {
          Name: 'node-two',
          TailscaleIPs: ['100.64.0.3'],
          Online: false,
          OS: 'ios',
        },
        'no-name': {
          TailscaleIPs: ['100.64.0.4'],
        }
      }
    };
    const result = parseTailscaleStatus(mock);
    expect(result.running).toBe(true);
    expect(result.self).toEqual({
      hostname: 'my-mac',
      ipv4: '100.64.0.1',
      dnsName: 'my-mac.tailscale.net',
    });
    expect(result.peers).toHaveLength(2);
    expect(result.peers?.[0]).toEqual({
      name: 'node-one',
      ip: '100.64.0.2',
      online: true,
      os: 'linux',
    });
    expect(result.peers?.[1]).toEqual({
      name: 'node-two',
      ip: '100.64.0.3',
      online: false,
      os: 'ios',
    });
  });
});
