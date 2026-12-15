import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runDestroy, runSetup, type OrchestratorDeps, type SetupEvent } from '../orchestrate'
import { ProviderApiError } from '../domain/errors'
import type { SetupConfig } from '../setup-config'

const base: SetupConfig = {
  project: 'rando',
  repo: 'me/rando',
  tunnel: { kind: 'cloudflare', name: 'rando-dev' },
  dns: { kind: 'cloudflare' },
  deploy: { kind: 'vercel' },
  vc: { kind: 'github' },
  domains: { nonProd: 'rando-id.dev', production: 'rando.id' },
  apps: [{ name: 'api', rootDirectory: '.', port: 4000, prodApex: false }],
}

const mainBranch = { id: 'br_main', name: 'main', parentId: null, createdAt: 'x' }
const stagingBranch = { id: 'br_staging', name: 'staging', parentId: 'br_main', createdAt: 'x' }

function deps(
  over: Partial<Record<keyof OrchestratorDeps, Record<string, unknown>>> = {},
): OrchestratorDeps {
  const d = {
    db: {
      listProjects: vi.fn(async () => [{ id: 'p1', name: 'rando' }]),
      createProject: vi.fn(async ({ name }: { name: string }) => ({ id: 'pnew', name })),
      listBranches: vi.fn(async () => [mainBranch, stagingBranch]),
      createBranch: vi.fn(async () => stagingBranch),
      enableExtension: vi.fn(async () => {}),
      deleteBranch: vi.fn(async () => {}),
    },
    tunnel: {
      getTunnelByName: vi.fn(async () => null),
      createTunnel: vi.fn(),
      listRoutes: vi.fn(async () => []),
      removeRoute: vi.fn(async () => {}),
      deleteTunnel: vi.fn(async () => {}),
      addRoute: vi.fn(),
    },
    deploy: {
      getProjectByName: vi.fn(async ({ name }: { name: string }) => ({
        id: `p_${name}`,
        name,
        rootDirectory: null,
      })),
      createProject: vi.fn(),
      updateProjectSettings: vi.fn(async () => ({})),
      setEnv: vi.fn(async () => ({})),
      addDomain: vi.fn(async () => ({})),
      removeDomain: vi.fn(async () => {}),
    },
    dns: {
      listRecords: vi.fn(async () => []),
      addRecord: vi.fn(async () => ({})),
      removeRecord: vi.fn(async () => {}),
    },
    vercelCli: { installNeon: vi.fn(async () => {}) },
    secrets: { readEnvironment: vi.fn(async () => ({})) },
  } as Record<string, Record<string, unknown>>
  for (const [k, v] of Object.entries(over)) d[k] = { ...d[k], ...v }
  return d as unknown as OrchestratorDeps
}

function collect() {
  const events: SetupEvent[] = []
  return {
    events,
    emit: (e: SetupEvent) => events.push(e),
    text: () => events.map((e) => `${e.kind}: ${e.message}`).join('\n'),
  }
}

let dir: string
let cwdSpy: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rando-orch-'))
  cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(dir)
})
afterEach(() => {
  cwdSpy.mockRestore()
  rmSync(dir, { recursive: true, force: true })
})

const withSecrets = (environments: Record<string, string>): SetupConfig => ({
  ...base,
  secrets: {
    kind: '1password',
    field: 'credential',
    environments: { local: 'l', ...environments },
  },
})

describe('runSetup — database', () => {
  it('creates the Neon project directly when none exists and not vercel-managed', async () => {
    const d = deps({ db: { listProjects: vi.fn(async () => []) } })
    const c = collect()
    await runSetup(d, { config: base, envs: ['staging'], apps: [], emit: c.emit })
    expect(d.db.createProject).toHaveBeenCalledWith({ name: 'rando' })
    expect(c.text()).toMatch(/db project "rando" created \(pnew\)/)
  })

  it('fails when the project has no branches', async () => {
    const d = deps({ db: { listBranches: vi.fn(async () => []) } })
    const err = await runSetup(d, {
      config: base,
      envs: ['staging'],
      apps: [],
      emit: () => {},
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ProviderApiError)
    expect((err as ProviderApiError).body).toMatch(/no branches/)
  })

  it('falls back to the first branch when there is no "main"', async () => {
    const d = deps({ db: { listBranches: vi.fn(async () => [stagingBranch]) } })
    await runSetup(d, { config: base, envs: ['production'], apps: [], emit: () => {} })
    expect(d.db.enableExtension).toHaveBeenCalledWith(
      expect.objectContaining({ branchId: 'br_staging' }),
    )
  })

  it('creates the staging branch when missing and notes a postgis failure', async () => {
    const d = deps({
      db: {
        listBranches: vi.fn(async () => [mainBranch]),
        enableExtension: vi.fn(async () => {
          throw new Error('no sql api')
        }),
      },
    })
    const c = collect()
    await runSetup(d, { config: base, envs: ['staging'], apps: [], emit: c.emit })
    expect(d.db.createBranch).toHaveBeenCalledWith({
      projectId: 'p1',
      name: 'staging',
      fromBranchId: 'br_main',
    })
    expect(c.text()).toMatch(
      /note: postgis on "staging" not auto-enabled.*\(underlying: no sql api\)/,
    )
  })

  it('notes a non-Error postgis failure without a suffix', async () => {
    const d = deps({
      db: {
        enableExtension: vi.fn(async () => {
          throw 'plain'
        }),
      },
    })
    const c = collect()
    await runSetup(d, { config: base, envs: ['production'], apps: [], emit: c.emit })
    expect(c.text()).toMatch(/postgis on "main" not auto-enabled/)
    expect(c.text()).not.toMatch(/underlying/)
  })

  it('skips an existing staging branch', async () => {
    const c = collect()
    await runSetup(deps(), { config: base, envs: ['staging'], apps: [], emit: c.emit })
    expect(c.text()).toMatch(/step-skip: db branch "staging" already exists/)
  })
})

describe('runSetup — vercel env, domains and dns', () => {
  it('rethrows an unexpected addDomain failure', async () => {
    const d = deps({
      deploy: {
        addDomain: vi.fn(async () => {
          throw new ProviderApiError('vercel', 500, 'boom')
        }),
      },
    })
    await expect(
      runSetup(d, { config: base, envs: ['staging'], apps: [], emit: () => {} }),
    ).rejects.toThrow(/vercel API 500|boom/)
  })

  it('skips DNS records that already exist, notes provider errors, rethrows others', async () => {
    const existing = deps({
      dns: { listRecords: vi.fn(async () => [{ id: 'r', name: 'staging-api.rando-id.dev' }]) },
    })
    const a = collect()
    await runSetup(existing, { config: base, envs: ['staging'], apps: [], emit: a.emit })
    expect(a.text()).toMatch(/step-skip: dns staging-api.rando-id.dev already exists/)
    expect(existing.dns.addRecord).not.toHaveBeenCalled()

    const failing = deps({
      dns: {
        listRecords: vi.fn(async () => {
          throw new ProviderApiError('cloudflare', 403, 'nope')
        }),
      },
    })
    const b = collect()
    await runSetup(failing, { config: base, envs: ['staging'], apps: [], emit: b.emit })
    expect(b.text()).toMatch(/note: dns step failed for staging-api.rando-id.dev/)

    const crashing = deps({
      dns: {
        listRecords: vi.fn(async () => {
          throw new Error('bug')
        }),
      },
    })
    await expect(
      runSetup(crashing, { config: base, envs: ['staging'], apps: [], emit: () => {} }),
    ).rejects.toThrow('bug')
  })

  it('creates a project that does not exist and pushes the production scope', async () => {
    writeFileSync(join(dir, '.env.example'), 'A_KEY=\nB_KEY=\n')
    const d = deps({
      deploy: {
        getProjectByName: vi.fn(async () => null),
        createProject: vi.fn(async () => ({ id: 'pc', name: 'rando-api', rootDirectory: '.' })),
      },
      secrets: { readEnvironment: vi.fn(async () => ({ A_KEY: 'a', B_KEY: '' })) },
    })
    const c = collect()
    await runSetup(d, {
      config: withSecrets({ prod: 'env-prod' }),
      envs: ['production'],
      apps: [],
      emit: c.emit,
    })
    expect(d.deploy.createProject).toHaveBeenCalledWith({
      name: 'rando-api',
      repo: 'me/rando',
      rootDirectory: '.',
    })
    expect(d.deploy.setEnv).toHaveBeenCalledWith({
      projectId: 'pc',
      key: 'A_KEY',
      value: 'a',
      scopes: ['production'],
    })
    expect(c.text()).toMatch(
      /1 env var\(s\) → vercel `production` \(1 declared but missing from 1P\)/,
    )
  })

  it('notes why an env-var push is skipped', async () => {
    const noEnv = collect()
    await runSetup(deps(), {
      config: withSecrets({}),
      envs: ['staging'],
      apps: [],
      emit: noEnv.emit,
    })
    expect(noEnv.text()).toMatch(/no 1Password environment configured for "staging"/)

    const noExample = collect()
    await runSetup(deps(), {
      config: withSecrets({ staging: 's' }),
      envs: ['staging'],
      apps: [],
      emit: noExample.emit,
    })
    expect(noExample.text()).toMatch(/no .env.example declares any vars/)

    writeFileSync(join(dir, '.env.example'), 'A_KEY=\n')
    const readFails = collect()
    await runSetup(
      deps({
        secrets: {
          readEnvironment: vi.fn(async () => {
            throw new Error('locked')
          }),
        },
      }),
      { config: withSecrets({ staging: 's' }), envs: ['staging'], apps: [], emit: readFails.emit },
    )
    expect(readFails.text()).toMatch(/couldn't read 1P "staging" environment.*locked/)

    const readFailsPlain = collect()
    await runSetup(
      deps({
        secrets: {
          readEnvironment: vi.fn(async () => {
            throw 'plain'
          }),
        },
      }),
      {
        config: withSecrets({ staging: 's' }),
        envs: ['staging'],
        apps: [],
        emit: readFailsPlain.emit,
      },
    )
    expect(readFailsPlain.text()).toMatch(/\(plain\)/)

    const setFails = collect()
    await runSetup(
      deps({
        secrets: { readEnvironment: vi.fn(async () => ({ A_KEY: 'v' })) },
        deploy: {
          setEnv: vi.fn(async () => {
            throw new Error('quota')
          }),
        },
      }),
      { config: withSecrets({ staging: 's' }), envs: ['staging'], apps: [], emit: setFails.emit },
    )
    expect(setFails.text()).toMatch(/setEnv A_KEY on preview failed: quota/)
    expect(setFails.text()).toMatch(/0 env var\(s\)/)
  })

  it('notes a non-Error settings failure', async () => {
    const d = deps({
      deploy: {
        updateProjectSettings: vi.fn(async () => {
          throw 'plain'
        }),
      },
    })
    const c = collect()
    await runSetup(d, { config: base, envs: ['staging'], apps: [], emit: c.emit })
    expect(c.text()).toMatch(/could not pin deploy settings — plain/)
  })
})

describe('runDestroy', () => {
  it('dev: skips routes that are already gone', async () => {
    const d = deps({
      tunnel: {
        getTunnelByName: vi.fn(async () => ({ id: 't1', name: 'rando-dev' })),
        listRoutes: vi.fn(async () => []),
      },
    })
    const c = collect()
    await runDestroy(d, { config: base, env: 'dev', apps: [], emit: c.emit })
    expect(c.text()).toMatch(/step-skip: tunnel route dev-api.rando-id.dev already absent/)
    expect(d.tunnel.deleteTunnel).toHaveBeenCalledWith({ tunnelId: 't1' })
  })

  it('staging: treats 404 / not-found as absent and rethrows other failures', async () => {
    const notFound = deps({
      deploy: {
        removeDomain: vi.fn(async () => {
          throw new ProviderApiError('vercel', 404, 'x')
        }),
      },
    })
    const a = collect()
    await runDestroy(notFound, { config: base, env: 'staging', apps: [], emit: a.emit })
    expect(a.text()).toMatch(/step-skip: vercel domain staging-api.rando-id.dev already absent/)

    const byBody = deps({
      deploy: {
        removeDomain: vi.fn(async () => {
          throw new ProviderApiError('vercel', 400, 'Domain Not Found')
        }),
      },
    })
    await runDestroy(byBody, { config: base, env: 'staging', apps: [], emit: () => {} })

    const other = deps({
      deploy: {
        removeDomain: vi.fn(async () => {
          throw new ProviderApiError('vercel', 500, 'boom')
        }),
      },
    })
    await expect(
      runDestroy(other, { config: base, env: 'staging', apps: [], emit: () => {} }),
    ).rejects.toBeInstanceOf(ProviderApiError)
  })

  it('staging: dns removal, provider error note, unexpected error', async () => {
    const withRecord = deps({
      dns: { listRecords: vi.fn(async () => [{ id: 'r9', name: 'staging-api.rando-id.dev' }]) },
    })
    const a = collect()
    await runDestroy(withRecord, { config: base, env: 'staging', apps: [], emit: a.emit })
    expect(withRecord.dns.removeRecord).toHaveBeenCalledWith({
      zone: 'rando-id.dev',
      recordId: 'r9',
    })
    expect(a.text()).toMatch(/dns staging-api.rando-id.dev removed/)
    expect(a.text()).toMatch(/db branch "staging" deleted \(br_staging\)/)

    const failing = deps({
      dns: {
        listRecords: vi.fn(async () => {
          throw new ProviderApiError('cloudflare', 403, 'no')
        }),
      },
    })
    const b = collect()
    await runDestroy(failing, { config: base, env: 'staging', apps: [], emit: b.emit })
    expect(b.text()).toMatch(/you may need to remove this record by hand/)

    const crash = deps({
      dns: {
        listRecords: vi.fn(async () => {
          throw new Error('bug')
        }),
      },
    })
    await expect(
      runDestroy(crash, { config: base, env: 'staging', apps: [], emit: () => {} }),
    ).rejects.toThrow('bug')
  })

  it('staging: absent project or branch ends quietly; missing vercel project is a skip', async () => {
    const noProject = deps({
      deploy: { getProjectByName: vi.fn(async () => null) },
      db: { listProjects: vi.fn(async () => []) },
    })
    const a = collect()
    await runDestroy(noProject, { config: base, env: 'staging', apps: [], emit: a.emit })
    expect(a.text()).toMatch(/vercel project "rando-api" already absent/)
    expect(a.text()).toMatch(/db project "rando" already absent/)

    const noBranch = deps({ db: { listBranches: vi.fn(async () => [mainBranch]) } })
    const b = collect()
    await runDestroy(noBranch, { config: base, env: 'staging', apps: [], emit: b.emit })
    expect(b.text()).toMatch(/db branch "staging" already absent/)
    expect(noBranch.db.deleteBranch).not.toHaveBeenCalled()
  })
})
