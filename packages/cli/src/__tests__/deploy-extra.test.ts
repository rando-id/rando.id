import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import type { DeployProvider, Deployment } from '../domain/deploy'
import type { DnsProvider } from '../domain/dns'
import { captureIo } from './helpers'

const execSync = vi.fn()
vi.mock('node:child_process', () => ({
  execSync: (...args: unknown[]) => execSync(...args),
}))

const exit = (code: number): never => {
  throw new Error(`exit ${code}`)
}

function adapters(deploy: Partial<DeployProvider>, dns?: Partial<DnsProvider>): Adapters {
  const never = () => {
    throw new Error('not expected to be called')
  }
  return {
    db: never as never,
    tunnel: never as never,
    dns: dns ? () => dns as DnsProvider : (never as never),
    deploy: () => deploy as DeployProvider,
    tracker: never as never,
    apiTesting: never as never,
    postman: never as never,
    secrets: never as never,
    gh: never as never,
    ghAdmin: never as never,
    vercelCli: never as never,
  }
}

const proj = (name: string) => ({ id: `p_${name}`, name, rootDirectory: 'apps/x' })
const dep = (state: Deployment['state'], id = 'd1'): Deployment => ({
  id,
  url: `${id}.vercel.app`,
  branch: 'b',
  state,
})

let dir: string
let configPath: string
beforeEach(() => {
  execSync.mockReset()
  dir = mkdtempSync(join(tmpdir(), 'rando-deploy-extra-'))
  configPath = join(dir, 'rando.config.json')
  writeFileSync(
    configPath,
    JSON.stringify({
      project: 'rando',
      repo: 'me/rando',
      domains: { nonProd: 'rando-id.dev', production: 'rando.id' },
      apps: [
        { name: 'api', rootDirectory: 'apps/api', port: 4000 },
        { name: 'web', rootDirectory: 'apps/web', port: 3000 },
      ],
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(dir, { recursive: true, force: true })
})

describe('deploy app / env / domain', () => {
  it('app create, list (human + json)', async () => {
    const createProject = vi.fn(async () => proj('x'))
    const listProjects = vi.fn(async () => [proj('x')])
    const a = adapters({ createProject, listProjects })
    const c = captureIo()
    await run(['deploy', 'app', 'create', 'x', '--root', 'apps/x', '--repo', 'me/r'], {
      adapters: a,
      io: c.io,
      exit,
    })
    expect(createProject).toHaveBeenCalledWith({ name: 'x', repo: 'me/r', rootDirectory: 'apps/x' })
    expect(c.stdout.join('\n')).toMatch(/created app: x/)
    const l = captureIo()
    await run(['deploy', 'app', 'list'], { adapters: a, io: l.io, exit })
    expect(l.stdout.join('\n')).toMatch(/p_x\s+x\s+apps\/x/)
    const j = captureIo()
    await run(['deploy', 'app', 'list', '--json'], { adapters: a, io: j.io, exit })
    expect(JSON.parse(j.stdout[0] ?? '')).toHaveLength(1)
  })

  it('app delete: not found, aborted, deleted', async () => {
    const deleteProject = vi.fn(async () => {})
    const getProjectByName = vi.fn(async ({ name }: { name: string }) =>
      name === 'x' ? proj('x') : null,
    )
    const a = adapters({ deleteProject, getProjectByName })
    const nf = captureIo()
    await expect(
      run(['deploy', 'app', 'delete', 'ghost', '-y'], { adapters: a, io: nf.io, exit }),
    ).rejects.toThrow(/exit 3/)
    const ab = captureIo({ confirm: false })
    await run(['deploy', 'app', 'delete', 'x'], { adapters: a, io: ab.io, exit })
    expect(ab.stdout.join('\n')).toMatch(/aborted/)
    expect(deleteProject).not.toHaveBeenCalled()
    const ok = captureIo()
    await run(['deploy', 'app', 'delete', 'x', '-y'], { adapters: a, io: ok.io, exit })
    expect(deleteProject).toHaveBeenCalledWith({ projectId: 'p_x' })
    expect(ok.stdout.join('\n')).toMatch(/deleted app: x/)
  })

  it('env set / list', async () => {
    const setEnv = vi.fn(async () => ({
      id: 'e',
      key: 'K',
      scopes: ['production' as const, 'preview' as const],
    }))
    const listEnv = vi.fn(async () => [{ id: 'e', key: 'K', scopes: ['production' as const] }])
    const getProjectByName = vi.fn(async ({ name }: { name: string }) =>
      name === 'x' ? proj('x') : null,
    )
    const a = adapters({ setEnv, listEnv, getProjectByName })
    const s = captureIo()
    await run(['deploy', 'env', 'set', 'x', 'K', 'v', '--scope', 'production, preview'], {
      adapters: a,
      io: s.io,
      exit,
    })
    expect(setEnv).toHaveBeenCalledWith({
      projectId: 'p_x',
      key: 'K',
      value: 'v',
      scopes: ['production', 'preview'],
    })
    expect(s.stdout.join('\n')).toMatch(/set K \(production,preview\) on x/)
    const bad = captureIo()
    await expect(
      run(['deploy', 'env', 'set', 'x', 'K', 'v', '--scope', 'nope'], {
        adapters: a,
        io: bad.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(bad.stderr.join('\n')).toMatch(/Invalid scope "nope"/)
    const nf = captureIo()
    await expect(
      run(['deploy', 'env', 'set', 'ghost', 'K', 'v', '--scope', 'production'], {
        adapters: a,
        io: nf.io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
    const l = captureIo()
    await run(['deploy', 'env', 'list', 'x'], { adapters: a, io: l.io, exit })
    expect(l.stdout.join('\n')).toMatch(/K\s+production/)
    await expect(
      run(['deploy', 'env', 'list', 'ghost'], { adapters: a, io: captureIo().io, exit }),
    ).rejects.toThrow(/exit 3/)
  })

  it('domain add / remove', async () => {
    const addDomain = vi.fn(
      async (): Promise<{ name: string; branch: string | null }> => ({
        name: 'a.dev',
        branch: 'staging',
      }),
    )
    const removeDomain = vi.fn(async () => {})
    const getProjectByName = vi.fn(async ({ name }: { name: string }) =>
      name === 'x' ? proj('x') : null,
    )
    const a = adapters({ addDomain, removeDomain, getProjectByName })
    const add = captureIo()
    await run(['deploy', 'domain', 'add', 'x', 'a.dev', '--branch', 'staging'], {
      adapters: a,
      io: add.io,
      exit,
    })
    expect(addDomain).toHaveBeenCalledWith({
      projectId: 'p_x',
      hostname: 'a.dev',
      branch: 'staging',
    })
    expect(add.stdout.join('\n')).toMatch(/added domain: a.dev \(branch: staging\)/)
    addDomain.mockResolvedValueOnce({ name: 'b.dev', branch: null })
    const plain = captureIo()
    await run(['deploy', 'domain', 'add', 'x', 'b.dev'], { adapters: a, io: plain.io, exit })
    expect(plain.stdout.join('\n')).not.toMatch(/branch:/)
    await expect(
      run(['deploy', 'domain', 'add', 'ghost', 'c.dev'], { adapters: a, io: captureIo().io, exit }),
    ).rejects.toThrow(/exit 3/)

    const ab = captureIo({ confirm: false })
    await run(['deploy', 'domain', 'remove', 'x', 'a.dev'], { adapters: a, io: ab.io, exit })
    expect(ab.stdout.join('\n')).toMatch(/aborted/)
    const rm = captureIo()
    await run(['deploy', 'domain', 'remove', 'x', 'a.dev', '-y'], { adapters: a, io: rm.io, exit })
    expect(removeDomain).toHaveBeenCalledWith({ projectId: 'p_x', hostname: 'a.dev' })
    await expect(
      run(['deploy', 'domain', 'remove', 'ghost', 'a.dev', '-y'], {
        adapters: a,
        io: captureIo().io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
  })
})

describe('deploy branch / promote edge cases', () => {
  const base = (over: Partial<DeployProvider> = {}): Partial<DeployProvider> => ({
    getProjectByName: async ({ name }) => proj(name),
    triggerDeployment: async ({ projectId }) => dep('queued', projectId),
    getDeployment: async ({ deploymentId }) => dep('ready', deploymentId),
    ...over,
  })

  it('uses the current git branch when none is given', async () => {
    execSync.mockReturnValue('feat/auto\n')
    const io = captureIo()
    await run(['deploy', 'branch', '--config', configPath, '--no-wait'], {
      adapters: adapters(base()),
      io: io.io,
      exit,
    })
    expect(io.stdout.join('\n')).toMatch(/branch: feat\/auto/)
  })

  it('explains when the git branch cannot be determined', async () => {
    execSync.mockImplementation(() => {
      throw new Error('not a repo')
    })
    const io = captureIo()
    await expect(
      run(['deploy', 'branch', '--config', configPath], {
        adapters: adapters(base()),
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(io.stderr.join('\n')).toMatch(/Could not determine current git branch/)
  })

  it('fails when --apps matches nothing (promote) and on a missing Vercel project', async () => {
    const a = adapters(base())
    const io = captureIo()
    await expect(
      run(['deploy', 'promote', 'staging', '--config', configPath, '--apps', 'zzz'], {
        adapters: a,
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(io.stderr.join('\n')).toMatch(/No matching apps/)
    const missing = captureIo()
    await expect(
      run(['deploy', 'promote', 'staging', '--config', configPath], {
        adapters: adapters(base({ getProjectByName: async () => null })),
        io: missing.io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
    await expect(
      run(['deploy', 'branch', 'b', '--config', configPath], {
        adapters: adapters(base({ getProjectByName: async () => null })),
        io: captureIo().io,
        exit,
      }),
    ).rejects.toThrow(/exit 3/)
  })

  it('promote --no-wait --json prints triggered deployments', async () => {
    const io = captureIo()
    await run(['deploy', 'promote', 'production', '--config', configPath, '--no-wait', '--json'], {
      adapters: adapters(base()),
      io: io.io,
      exit,
    })
    const out = JSON.parse(io.stdout.at(-1) ?? '')
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({
      app: 'rando-api',
      url: 'https://p_rando-api.vercel.app',
      stableUrl: null,
    })
  })

  it('renders queued, building and failed states distinctly', async () => {
    const states = ['building', 'error']
    let i = 0
    const io = captureIo()
    const trigger = vi.fn(async ({ projectId }: { projectId: string }) =>
      dep(states[i++ % 2] as Deployment['state'], projectId),
    )
    await run(['deploy', 'branch', 'b', '--config', configPath, '--no-wait'], {
      adapters: adapters(base({ triggerDeployment: trigger })),
      io: io.io,
      exit,
    })
    const out = io.stdout.join('\n')
    expect(out).toMatch(/• building/)
    expect(out).toMatch(/✗ error/)
  })

  it('shows stable URLs in the human result', async () => {
    const io = captureIo()
    const dns: Partial<DnsProvider> = {
      listRecords: async () => [],
      addRecord: vi.fn(async () => ({}) as never),
    }
    await run(['deploy', 'branch', 'feat/x', '--config', configPath, '-s'], {
      adapters: adapters(base({ addDomain: async () => ({ name: 'x', branch: 'feat/x' }) }), dns),
      io: io.io,
      exit,
    })
    expect(io.stdout.join('\n')).toMatch(/stable:\s+https:\/\/feat-x-api\.rando-id\.dev/)
  })

  it('stable URLs: skips a missing project, tolerates 409, reports other failures and a failing DNS list', async () => {
    const addRecord = vi.fn(async () => ({}) as never)
    const dns: Partial<DnsProvider> = {
      listRecords: async () => {
        throw new Error('dns down')
      },
      addRecord,
    }
    const addDomain = vi.fn(async ({ projectId }: { projectId: string }) => {
      if (projectId === 'p_rando-api') throw Object.assign(new Error('exists'), { status: 409 })
      throw new Error('boom')
    })
    const io = captureIo()
    await run(['deploy', 'branch', 'b', '--config', configPath, '-s'], {
      adapters: adapters(
        base({
          getProjectByName: async ({ name }) => proj(name),
          addDomain,
        }),
        dns,
      ),
      io: io.io,
      exit,
    })
    const out = io.stdout.join('\n')
    expect(out).toMatch(/failed to list DNS records.*duplicates may be created/)
    expect(out).toMatch(/rando-web.*could not set up stable URL: boom/)
    expect(addRecord).toHaveBeenCalledTimes(1) // api tolerated 409 and got a CNAME
  })

  it('stable URLs: a missing project only warns the spinner', async () => {
    // Trigger resolves projects, then setupStableUrls looks them up again and finds none.
    let calls = 0
    const getProjectByName = vi.fn(async ({ name }: { name: string }) =>
      calls++ < 2 ? proj(name) : null,
    )
    const io = captureIo()
    await run(['deploy', 'branch', 'b', '--config', configPath, '-s'], {
      adapters: adapters(base({ getProjectByName }), { listRecords: async () => [] }),
      io: io.io,
      exit,
    })
    const warned = io.spinners.some((s) =>
      s.events.some((e) => e.type === 'warn' && /not found/.test(e.text ?? '')),
    )
    expect(warned).toBe(true)
  })

  it('polling gives up after five minutes', async () => {
    vi.useFakeTimers()
    const getDeployment = vi.fn(async () => dep('building'))
    const io = captureIo()
    const p = run(['deploy', 'promote', 'staging', '--config', configPath, '--apps', 'api'], {
      adapters: adapters(base({ getDeployment })),
      io: io.io,
      exit,
    })
    const assertion = expect(p).rejects.toThrow(/exit 1/)
    await vi.advanceTimersByTimeAsync(6 * 60 * 1000)
    await assertion
    expect(io.stderr.join('\n')).toMatch(/timed out after 300s/)
  })
})

describe('deploy teardown', () => {
  const dnsWith = (records: Array<{ id: string; name: string }>): Partial<DnsProvider> => ({
    listRecords: async () =>
      records.map((r) => ({ ...r, type: 'CNAME', content: 'x', ttl: 1, proxied: false })),
    removeRecord: vi.fn(async () => {}),
  })

  it('defaults to the git branch, aborts without confirmation', async () => {
    execSync.mockReturnValue('feat/z\n')
    const io = captureIo({ confirm: false })
    await run(['deploy', 'teardown', '--config', configPath], {
      adapters: adapters({}, {}),
      io: io.io,
      exit,
    })
    expect(io.stdout.join('\n')).toMatch(/feat-z-<app>.rando-id.dev/)
    expect(io.stdout.join('\n')).toMatch(/aborted/)
  })

  it('rejects when no app matches', async () => {
    const io = captureIo()
    await expect(
      run(['deploy', 'teardown', 'b', '--config', configPath, '--apps', 'nope', '-y'], {
        adapters: adapters({}, {}),
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(io.stderr.join('\n')).toMatch(/No matching apps/)
  })

  it('prints a summary, in JSON when asked', async () => {
    const dns = dnsWith([{ id: 'r1', name: 'b-api.rando-id.dev' }])
    const removeDomain = vi.fn(async () => {})
    const deploy = {
      getProjectByName: async ({ name }: { name: string }) => proj(name),
      removeDomain,
    }
    const human = captureIo()
    await run(['deploy', 'teardown', 'b', '--config', configPath, '--apps', 'api', '-y'], {
      adapters: adapters(deploy, dns),
      io: human.io,
      exit,
    })
    expect(human.stdout.join('\n')).toMatch(/vercel ✓\s+dns ✓/)
    const json = captureIo()
    await run(
      ['deploy', 'teardown', 'b', '--config', configPath, '--apps', 'api', '-y', '--json'],
      { adapters: adapters(deploy, dns), io: json.io, exit },
    )
    expect(JSON.parse(json.stdout.at(-1) ?? '')[0]).toMatchObject({
      app: 'rando-api',
      domainRemoved: true,
      dnsRemoved: true,
    })
  })

  it('warns on non-404 removal errors, ignores 404s, and survives a failing DNS list or app', async () => {
    const dns: Partial<DnsProvider> = {
      listRecords: async () => {
        throw new Error('dns down')
      },
    }
    const removeDomain = vi.fn(async ({ projectId }: { projectId: string }) => {
      if (projectId === 'p_rando-api') throw Object.assign(new Error('gone'), { status: 404 })
      throw new Error('vercel boom')
    })
    const io = captureIo()
    await run(['deploy', 'teardown', 'b', '--config', configPath, '-y'], {
      adapters: adapters({ getProjectByName: async ({ name }) => proj(name), removeDomain }, dns),
      io: io.io,
      exit,
    })
    const out = io.stdout.join('\n')
    expect(out).toMatch(/failed to list DNS records.*DNS cleanup skipped/)
    expect(out).toMatch(/rando-web vercel: vercel boom/)
    expect(out).not.toMatch(/rando-api vercel:/)

    const failing = captureIo()
    await run(['deploy', 'teardown', 'b', '--config', configPath, '--apps', 'api', '-y'], {
      adapters: adapters(
        {
          getProjectByName: async () => {
            throw new Error('lookup failed')
          },
        },
        dnsWith([]),
      ),
      io: failing.io,
      exit,
    })
    expect(failing.stdout.join('\n')).toMatch(/rando-api teardown failed: lookup failed/)

    const notFoundBody = captureIo()
    await run(['deploy', 'teardown', 'b', '--config', configPath, '--apps', 'api', '-y'], {
      adapters: adapters(
        {
          getProjectByName: async ({ name }) => proj(name),
          removeDomain: async () => {
            throw Object.assign(new Error('x'), { body: 'Domain not found' })
          },
        },
        dnsWith([]),
      ),
      io: notFoundBody.io,
      exit,
    })
    expect(notFoundBody.stdout.join('\n')).not.toMatch(/vercel:/)
  })
})
