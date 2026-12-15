import { describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import type { DnsProvider, DnsRecord } from '../domain/dns'
import type { TunnelProvider } from '../domain/tunnel'
import { captureIo } from './helpers'

const exit = (code: number): never => {
  throw new Error(`exit ${code}`)
}

function adapters(over: {
  dns?: Partial<DnsProvider>
  tunnel?: Partial<TunnelProvider>
}): Adapters {
  const never = () => {
    throw new Error('not expected')
  }
  return {
    db: never as never,
    tunnel: over.tunnel ? () => over.tunnel as TunnelProvider : (never as never),
    dns: over.dns ? () => over.dns as DnsProvider : (never as never),
    deploy: never as never,
    tracker: never as never,
    apiTesting: never as never,
    postman: never as never,
    secrets: never as never,
    gh: never as never,
    ghAdmin: never as never,
    vercelCli: never as never,
  }
}

async function withTty<T>(fn: () => Promise<T>): Promise<T> {
  const had = Object.prototype.hasOwnProperty.call(process.stdout, 'isTTY')
  const prev = (process.stdout as { isTTY?: boolean }).isTTY
  Object.defineProperty(process.stdout, 'isTTY', {
    value: true,
    configurable: true,
    writable: true,
  })
  try {
    return await fn()
  } finally {
    if (had) {
      Object.defineProperty(process.stdout, 'isTTY', {
        value: prev,
        configurable: true,
        writable: true,
      })
    } else {
      delete (process.stdout as { isTTY?: boolean }).isTTY
    }
  }
}

const rec = (over: Partial<DnsRecord> = {}): DnsRecord => ({
  id: 'r1',
  type: 'CNAME',
  name: 'api',
  content: 'target.example',
  ttl: 1,
  proxied: true,
  ...over,
})

describe('dns record', () => {
  it('add forwards ttl and proxied, and prints a summary or JSON', async () => {
    const addRecord = vi.fn(async () => rec())
    const a = adapters({ dns: { addRecord } })
    const human = captureIo()
    await run(
      [
        'dns',
        'record',
        'add',
        'z.dev',
        'cname',
        'api',
        'target.example',
        '--ttl',
        '300',
        '--proxied',
      ],
      { adapters: a, io: human.io, exit },
    )
    expect(addRecord).toHaveBeenCalledWith({
      zone: 'z.dev',
      type: 'CNAME',
      name: 'api',
      content: 'target.example',
      ttl: 300,
      proxied: true,
    })
    expect(human.stdout.join('\n')).toMatch(/added CNAME api → target.example/)
    const json = captureIo()
    await run(['dns', 'record', 'add', 'z.dev', 'A', 'api', '1.2.3.4', '--json'], {
      adapters: a,
      io: json.io,
      exit,
    })
    expect(JSON.parse(json.stdout[0] ?? '').id).toBe('r1')
  })

  it('add rejects a bad type or ttl', async () => {
    const a = adapters({ dns: { addRecord: vi.fn() } })
    const t = captureIo()
    await expect(
      run(['dns', 'record', 'add', 'z', 'SRV', 'n', 'c'], { adapters: a, io: t.io, exit }),
    ).rejects.toThrow(/exit 1/)
    expect(t.stderr.join('\n')).toMatch(/Invalid record type "SRV"/)
    const l = captureIo()
    await expect(
      run(['dns', 'record', 'add', 'z', 'A', 'n', 'c', '--ttl', 'abc'], {
        adapters: a,
        io: l.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(l.stderr.join('\n')).toMatch(/Invalid --ttl: abc/)
  })

  it('add prompts for everything, including the record type, when interactive', async () => {
    const addRecord = vi.fn(async () => rec())
    const io = captureIo({
      inputResponses: ['z.dev', 'api', 'c.example'],
      selectResponses: ['TXT'],
    })
    await withTty(() =>
      run(['dns', 'record', 'add'], {
        adapters: adapters({ dns: { addRecord } }),
        io: io.io,
        exit,
      }),
    )
    expect(addRecord).toHaveBeenCalledWith(
      expect.objectContaining({ zone: 'z.dev', type: 'TXT', name: 'api', content: 'c.example' }),
    )
    expect(io.selectCalls[0]?.choices.map((c) => c.value)).toEqual([
      'A',
      'AAAA',
      'CNAME',
      'TXT',
      'MX',
    ])
  })

  it('list prints a table with proxied flags, or JSON', async () => {
    const listRecords = vi.fn(async () => [rec(), rec({ id: 'r2', proxied: false })])
    const a = adapters({ dns: { listRecords } })
    const io = captureIo()
    await run(['dns', 'record', 'list', 'z.dev'], { adapters: a, io: io.io, exit })
    expect(io.stdout.join('\n')).toMatch(/r1\s+CNAME\s+api\s+target.example\s+1\s+yes/)
    expect(io.stdout.join('\n')).toMatch(/r2.*no/)
    const j = captureIo()
    await run(['dns', 'record', 'list', 'z.dev', '--json'], { adapters: a, io: j.io, exit })
    expect(JSON.parse(j.stdout[0] ?? '')).toHaveLength(2)
  })

  it('remove: aborts, removes, and picks from the zone records interactively', async () => {
    const removeRecord = vi.fn(async () => {})
    const listRecords = vi.fn(async () => [rec()])
    const a = adapters({ dns: { removeRecord, listRecords } })
    const ab = captureIo({ confirm: false })
    await run(['dns', 'record', 'remove', 'z.dev', 'r1'], { adapters: a, io: ab.io, exit })
    expect(ab.stdout.join('\n')).toMatch(/aborted/)
    expect(removeRecord).not.toHaveBeenCalled()
    const ok = captureIo()
    await run(['dns', 'record', 'remove', 'z.dev', 'r1', '-y'], { adapters: a, io: ok.io, exit })
    expect(removeRecord).toHaveBeenCalledWith({ zone: 'z.dev', recordId: 'r1' })
    const pick = captureIo({ selectResponses: ['r1'] })
    await withTty(() =>
      run(['dns', 'record', 'remove', 'z.dev', '-y', '--json'], { adapters: a, io: pick.io, exit }),
    )
    expect(pick.selectCalls[0]?.choices[0]).toMatchObject({
      name: 'api',
      value: 'r1',
      description: 'CNAME → target.example',
    })
    expect(JSON.parse(pick.stdout[0] ?? '')).toEqual({ ok: true })
  })
})

describe('tunnel', () => {
  const tun = { id: 't1', name: 'dev' }
  const base = (): Partial<TunnelProvider> => ({
    getTunnelByName: vi.fn(async ({ name }: { name: string }) => (name === 'dev' ? tun : null)),
    listTunnels: vi.fn(async () => [tun]),
    listRoutes: vi.fn(async () => [{ id: 'x', hostname: 'a.dev', service: 'http://s' }]),
    createTunnel: vi.fn(async () => tun),
    deleteTunnel: vi.fn(async () => {}),
    getTunnelToken: vi.fn(async () => 'tok'),
    addRoute: vi.fn(async () => ({ id: 'x', hostname: 'a.dev', service: 'http://s' })),
    removeRoute: vi.fn(async () => {}),
  })

  it('create / list', async () => {
    const t = base()
    const c = captureIo()
    await run(['tunnel', 'create', 'dev'], { adapters: adapters({ tunnel: t }), io: c.io, exit })
    expect(c.stdout.join('\n')).toMatch(/created tunnel: dev \(t1\)/)
    const l = captureIo()
    await run(['tunnel', 'list'], { adapters: adapters({ tunnel: t }), io: l.io, exit })
    expect(l.stdout.join('\n')).toMatch(/t1\s+dev/)
    const j = captureIo()
    await run(['tunnel', 'list', '--json'], { adapters: adapters({ tunnel: t }), io: j.io, exit })
    expect(JSON.parse(j.stdout[0] ?? '')).toEqual([tun])
  })

  it('delete: not found, aborted, deleted; prompts from the tunnel list', async () => {
    const t = base()
    const a = adapters({ tunnel: t })
    await expect(
      run(['tunnel', 'delete', 'ghost', '-y'], { adapters: a, io: captureIo().io, exit }),
    ).rejects.toThrow(/exit 3/)
    const ab = captureIo({ confirm: false })
    await run(['tunnel', 'delete', 'dev'], { adapters: a, io: ab.io, exit })
    expect(ab.stdout.join('\n')).toMatch(/aborted/)
    const pick = captureIo({ selectResponses: ['dev'] })
    await withTty(() => run(['tunnel', 'delete', '-y'], { adapters: a, io: pick.io, exit }))
    expect(t.deleteTunnel).toHaveBeenCalledWith({ tunnelId: 't1' })
    expect(pick.selectCalls[0]?.choices[0]).toMatchObject({ name: 'dev', description: 't1' })
  })

  it('token prints the connector token', async () => {
    const a = adapters({ tunnel: base() })
    const io = captureIo()
    await run(['tunnel', 'token', 'dev'], { adapters: a, io: io.io, exit })
    expect(io.stdout).toEqual(['tok'])
    await expect(
      run(['tunnel', 'token', 'ghost'], { adapters: a, io: captureIo().io, exit }),
    ).rejects.toThrow(/exit 3/)
  })

  it('route add / list / remove', async () => {
    const t = base()
    const a = adapters({ tunnel: t })
    const add = captureIo()
    await run(['tunnel', 'route', 'add', 'dev', 'a.dev', 'http://s'], {
      adapters: a,
      io: add.io,
      exit,
    })
    expect(t.addRoute).toHaveBeenCalledWith({
      tunnelId: 't1',
      hostname: 'a.dev',
      service: 'http://s',
    })
    expect(add.stdout.join('\n')).toMatch(/added route: a.dev → http:\/\/s/)
    const list = captureIo()
    await run(['tunnel', 'route', 'list', 'dev'], { adapters: a, io: list.io, exit })
    expect(list.stdout.join('\n')).toMatch(/a.dev\s+http:\/\/s/)

    const ab = captureIo({ confirm: false })
    await run(['tunnel', 'route', 'remove', 'dev', 'a.dev'], { adapters: a, io: ab.io, exit })
    expect(ab.stdout.join('\n')).toMatch(/aborted/)
    const rm = captureIo({ selectResponses: ['a.dev'] })
    await withTty(() =>
      run(['tunnel', 'route', 'remove', 'dev', '-y'], { adapters: a, io: rm.io, exit }),
    )
    expect(t.removeRoute).toHaveBeenCalledWith({ tunnelId: 't1', routeId: 'a.dev' })
    expect(rm.selectCalls[0]?.choices[0]).toMatchObject({ name: 'a.dev', description: 'http://s' })
  })

  it('route commands fail on an unknown tunnel', async () => {
    const a = adapters({ tunnel: base() })
    for (const args of [
      ['tunnel', 'route', 'add', 'ghost', 'h', 's'],
      ['tunnel', 'route', 'list', 'ghost'],
      ['tunnel', 'route', 'remove', 'ghost', 'h', '-y'],
    ]) {
      await expect(run(args, { adapters: a, io: captureIo().io, exit })).rejects.toThrow(/exit 3/)
    }
  })

  it('route add prompts for tunnel, hostname and service', async () => {
    const t = base()
    const io = captureIo({ selectResponses: ['dev'], inputResponses: ['h.dev', 'http://svc'] })
    await withTty(() =>
      run(['tunnel', 'route', 'add'], { adapters: adapters({ tunnel: t }), io: io.io, exit }),
    )
    expect(t.addRoute).toHaveBeenCalledWith({
      tunnelId: 't1',
      hostname: 'h.dev',
      service: 'http://svc',
    })
  })
})
