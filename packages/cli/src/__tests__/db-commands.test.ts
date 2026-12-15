import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import type { DbProvider } from '../domain/db'
import { captureIo } from './helpers'

function adaptersWithDb(db: Partial<DbProvider>): Adapters {
  const never = () => {
    throw new Error('not expected to be called')
  }
  return {
    db: () => db as DbProvider,
    tunnel: never as never,
    dns: never as never,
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

const exit = (code: number): never => {
  throw new Error(`exit ${code}`)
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

const branches = [
  { id: 'br_main', name: 'main', parentId: null, createdAt: 't0' },
  { id: 'br_dev', name: 'dev', parentId: 'br_main', createdAt: 't1' },
]

describe('db commands (non-interactive paths)', () => {
  it('project list prints a table, or JSON with --json', async () => {
    const db = { listProjects: vi.fn(async () => [{ id: 'p1', name: 'rando' }]) }
    const human = captureIo()
    await run(['db', 'project', 'list'], { adapters: adaptersWithDb(db), io: human.io, exit })
    expect(human.stdout.join('\n')).toMatch(/p1\s+rando/)
    const json = captureIo()
    await run(['db', 'project', 'list', '--json'], {
      adapters: adaptersWithDb(db),
      io: json.io,
      exit,
    })
    expect(JSON.parse(json.stdout[0] ?? '')).toEqual([{ id: 'p1', name: 'rando' }])
  })

  it('project create passes the region and prints the escape-hatch note', async () => {
    const createProject = vi.fn(async () => ({ id: 'p1', name: 'x' }))
    const io = captureIo()
    await run(['db', 'project', 'create', 'x', '--region', 'aws-us-east-2', '-y'], {
      adapters: adaptersWithDb({ createProject }),
      io: io.io,
      exit,
    })
    expect(createProject).toHaveBeenCalledWith({ name: 'x', region: 'aws-us-east-2' })
    expect(io.stderr.join('\n')).toMatch(/escape-hatch/)
  })

  it('project delete and branch delete abort when not confirmed', async () => {
    const deleteProject = vi.fn()
    const deleteBranch = vi.fn()
    const adapters = adaptersWithDb({ deleteProject, deleteBranch })
    const a = captureIo({ confirm: false })
    await run(['db', 'project', 'delete', 'p1'], { adapters, io: a.io, exit })
    const b = captureIo({ confirm: false })
    await run(['db', 'branch', 'delete', 'p1', 'br'], { adapters, io: b.io, exit })
    expect(a.stdout.join('\n')).toMatch(/aborted/)
    expect(b.stdout.join('\n')).toMatch(/aborted/)
    expect(deleteProject).not.toHaveBeenCalled()
    expect(deleteBranch).not.toHaveBeenCalled()
  })

  it('branch create forwards --from; branch list renders parents', async () => {
    const createBranch = vi.fn(async () => branches[1]!)
    const listBranches = vi.fn(async () => branches)
    const adapters = adaptersWithDb({ createBranch, listBranches })
    const a = captureIo()
    await run(['db', 'branch', 'create', 'p1', 'dev', '--from', 'br_main'], {
      adapters,
      io: a.io,
      exit,
    })
    expect(createBranch).toHaveBeenCalledWith({
      projectId: 'p1',
      name: 'dev',
      fromBranchId: 'br_main',
    })
    expect(a.stdout.join('\n')).toMatch(/created branch: dev/)
    const b = captureIo()
    await run(['db', 'branch', 'list', 'p1'], { adapters, io: b.io, exit })
    expect(b.stdout.join('\n')).toMatch(/br_dev\s+dev\s+br_main/)
    const c = captureIo()
    await run(['db', 'branch', 'list', 'p1', '--json'], { adapters, io: c.io, exit })
    expect(JSON.parse(c.stdout[0] ?? '')).toHaveLength(2)
  })

  it('branch delete reports success with --json', async () => {
    const deleteBranch = vi.fn(async () => {})
    const io = captureIo()
    await run(['db', 'branch', 'delete', 'p1', 'br_dev', '-y', '--json'], {
      adapters: adaptersWithDb({ deleteBranch }),
      io: io.io,
      exit,
    })
    expect(JSON.parse(io.stdout[0] ?? '')).toEqual({ ok: true, branchId: 'br_dev' })
  })

  it('connection-string prints the URL', async () => {
    const getConnectionString = vi.fn(async () => ({
      branch: 'b',
      pooled: false,
      url: 'postgres://u',
    }))
    const io = captureIo()
    await run(['db', 'connection-string', 'p1', 'b'], {
      adapters: adaptersWithDb({ getConnectionString }),
      io: io.io,
      exit,
    })
    expect(io.stdout).toEqual(['postgres://u'])
    expect(getConnectionString).toHaveBeenCalledWith({
      projectId: 'p1',
      branchId: 'b',
      pooled: false,
    })
  })

  it('extension-enable calls the provider and prints a confirmation', async () => {
    const enableExtension = vi.fn(async () => {})
    const io = captureIo()
    await run(['db', 'extension-enable', 'p1', 'b', 'postgis'], {
      adapters: adaptersWithDb({ enableExtension }),
      io: io.io,
      exit,
    })
    expect(enableExtension).toHaveBeenCalledWith({
      projectId: 'p1',
      branchId: 'b',
      extension: 'postgis',
    })
    expect(io.stdout.join('\n')).toMatch(/enabled extension "postgis"/)
    const j = captureIo()
    await run(['db', 'extension-enable', 'p1', 'b', 'postgis', '--json'], {
      adapters: adaptersWithDb({ enableExtension }),
      io: j.io,
      exit,
    })
    expect(JSON.parse(j.stdout[0] ?? '')).toEqual({ ok: true, extension: 'postgis' })
  })
})

describe('db interactive prompts', () => {
  const db = () => ({
    listProjects: vi.fn(async () => [{ id: 'p1', name: 'rando' }]),
    listBranches: vi.fn(async () => branches),
    createBranch: vi.fn(async () => branches[1]!),
    deleteBranch: vi.fn(async () => {}),
    getConnectionString: vi.fn(async () => ({ branch: 'b', pooled: true, url: 'u' })),
    enableExtension: vi.fn(async () => {}),
  })

  it('branch create / delete, connection-string and extension-enable pick from lists', async () => {
    const provider = db()
    const adapters = adaptersWithDb(provider)
    await withTty(async () => {
      await run(['db', 'branch', 'create'], {
        adapters,
        io: captureIo({ selectResponses: ['p1'], inputResponses: ['feat'] }).io,
        exit,
      })
      await run(['db', 'branch', 'list'], {
        adapters,
        io: captureIo({ selectResponses: ['p1'] }).io,
        exit,
      })
      await run(['db', 'branch', 'delete', '--yes'], {
        adapters,
        io: captureIo({ selectResponses: ['p1', 'br_dev'] }).io,
        exit,
      })
      const cs = captureIo({ selectResponses: ['p1', 'br_dev'] })
      await run(['db', 'connection-string', '--pooled'], { adapters, io: cs.io, exit })
      expect(cs.selectCalls[1]?.choices[0]?.description).toMatch(/br_main · created t0/)
      await run(['db', 'extension-enable'], {
        adapters,
        io: captureIo({ selectResponses: ['p1', 'br_dev'], inputResponses: ['postgis'] }).io,
        exit,
      })
    })
    expect(provider.createBranch).toHaveBeenCalledWith({
      projectId: 'p1',
      name: 'feat',
      fromBranchId: undefined,
    })
    expect(provider.deleteBranch).toHaveBeenCalledWith({ projectId: 'p1', branchId: 'br_dev' })
    expect(provider.getConnectionString).toHaveBeenCalledWith({
      projectId: 'p1',
      branchId: 'br_dev',
      pooled: true,
    })
    expect(provider.enableExtension).toHaveBeenCalledWith({
      projectId: 'p1',
      branchId: 'br_dev',
      extension: 'postgis',
    })
  })

  it('fails when there is nothing to pick from', async () => {
    const adapters = adaptersWithDb({ listProjects: async () => [] })
    const io = captureIo()
    await withTty(async () => {
      await expect(run(['db', 'branch', 'list'], { adapters, io: io.io, exit })).rejects.toThrow(
        /exit 1/,
      )
    })
    expect(io.stderr.join('\n')).toMatch(/nothing to pick from/)
  })
})

describe('db sync (remaining branches)', () => {
  const dirs: string[] = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  function config(project = 'rando'): string {
    const dir = mkdtempSync(join(tmpdir(), 'rando-dbsync-'))
    dirs.push(dir)
    const path = join(dir, 'rando.config.json')
    writeFileSync(
      path,
      JSON.stringify({
        project,
        repo: 'me/rando',
        domains: { nonProd: 'a.dev', production: 'a.id' },
        apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
      }),
    )
    return path
  }

  const provider = (overrides: Partial<DbProvider> = {}): Partial<DbProvider> => ({
    listProjects: async () => [{ id: 'p1', name: 'rando' }],
    listBranches: async () => [
      ...branches,
      { id: 'br_x', name: 'x', parentId: null, createdAt: 't' },
    ],
    resetBranch: vi.fn(async () => {}),
    ...overrides,
  })

  it('prompts for source and destination, excluding the source from destinations', async () => {
    const p = provider()
    const io = captureIo({ selectResponses: ['dev', 'x'] })
    await withTty(async () => {
      await run(['db', 'sync', '--config', config(), '-y'], {
        adapters: adaptersWithDb(p),
        io: io.io,
        exit,
      })
    })
    expect(io.selectCalls[1]?.choices.map((c) => c.value)).toEqual(['main', 'x'])
    expect(p.resetBranch).toHaveBeenCalledWith({
      projectId: 'p1',
      branchId: 'br_x',
      sourceBranchId: 'br_dev',
    })
  })

  it('rejects identical branches chosen interactively', async () => {
    const io = captureIo({ selectResponses: ['dev', 'dev'] })
    await withTty(async () => {
      await expect(
        run(['db', 'sync', '--config', config(), '-y'], {
          adapters: adaptersWithDb(provider()),
          io: io.io,
          exit,
        }),
      ).rejects.toThrow(/exit 1/)
    })
    expect(io.stderr.join('\n')).toMatch(/must be different/)
  })

  it('fails when the project is missing in Neon', async () => {
    const io = captureIo()
    await expect(
      run(['db', 'sync', '--from', 'main', '--to', 'dev', '--config', config('ghost'), '-y'], {
        adapters: adaptersWithDb(provider()),
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
  })

  it('fails on a missing destination branch', async () => {
    const io = captureIo()
    await expect(
      run(['db', 'sync', '--from', 'main', '--to', 'nope', '--config', config(), '-y'], {
        adapters: adaptersWithDb(provider()),
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
    expect(io.stderr.join('\n')).toMatch(/destination branch/)
  })

  it('warns when overwriting main', async () => {
    const io = captureIo()
    await run(['db', 'sync', '--from', 'dev', '--to', 'main', '--config', config(), '-y'], {
      adapters: adaptersWithDb(provider()),
      io: io.io,
      exit,
    })
    expect(io.stderr.join('\n')).toMatch(/overwrites production data/)
  })

  it('aborts when not confirmed', async () => {
    const p = provider()
    const io = captureIo({ confirm: false })
    await run(['db', 'sync', '--from', 'main', '--to', 'dev', '--config', config()], {
      adapters: adaptersWithDb(p),
      io: io.io,
      exit,
    })
    expect(io.stdout.join('\n')).toMatch(/aborted/)
    expect(p.resetBranch).not.toHaveBeenCalled()
  })

  it('fails the spinner and rethrows when the reset fails', async () => {
    const io = captureIo()
    const p = provider({
      resetBranch: async () => {
        throw new Error('neon down')
      },
    })
    await expect(
      run(['db', 'sync', '--from', 'main', '--to', 'dev', '--config', config(), '-y'], {
        adapters: adaptersWithDb(p),
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(io.spinners[0]?.events.at(-1)?.type).toBe('fail')
  })
})
