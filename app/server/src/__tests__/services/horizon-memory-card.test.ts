import { describe, expect, it } from 'vitest'
import { parseBridgeLine } from '../../services/horizon-gateway.js'
import { describeMemoryCard, parseMemoryCard } from '../../services/horizon-memory-card.js'

describe('parseBridgeLine', () => {
  it('parses a request line into model and route', () => {
    const e = parseBridgeLine('2027-01-01T00:20:00-0300 | abc123def456 | /v1/messages | claude-opus-5-6 => auto:amd')
    expect(e).toMatchObject({ ts: '2027-01-01T00:20:00-0300', tag: 'abc123def456', kind: 'request', model: 'claude-opus-5-6', route: 'auto:amd' })
  })

  it('parses a result line with the HTTP status', () => {
    const e = parseBridgeLine('2027-01-01T00:20:01-0300 | abc123def456 | HTTP 200 | transporte encerrado')
    expect(e).toMatchObject({ kind: 'result', status: 200 })
  })

  it('keeps DIAG lines as diag and unknown lines as raw', () => {
    expect(parseBridgeLine('2027-01-01T00:20:01-0300 | abc | DIAG IN | bytes=10').kind).toBe('diag')
    expect(parseBridgeLine('HoreRoute ativo.').kind).toBe('raw')
  })
})

describe('memory card schema', () => {
  it('rejects a non-card payload', () => {
    expect(() => parseMemoryCard({ manifest: { schema: 'wrong' } })).toThrow(/schema/)
    expect(() => parseMemoryCard(null)).toThrow()
  })

  it('a card without keys keeps providers/models and leaves api_keys out', () => {
    const parsed = parseMemoryCard({
      manifest: { schema: 'horizon/memorycard@2', created: '2027-01-01T00:00:00Z', withKeys: false, counts: { profiles: 3 }, tables: ['profiles'] },
      config: { profiles: [{ id: 1 }] },
    })
    expect(describeMemoryCard(parsed)).toMatchObject({ withKeys: false, counts: { profiles: 3 }, hasClaude: false })
    expect(parsed.config.api_keys).toBeUndefined()
  })
})
