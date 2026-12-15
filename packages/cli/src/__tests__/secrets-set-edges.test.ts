// Edge branches of `rando secrets set` and `rando secrets sync`: an invalid or
// unconfigured --env, --all, the value prompt (and its refusal of an empty
// value), and a sync that finds nothing to fetch.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import type { SecretsProvider } from '../domain/secrets'
import { captureIo } from './helpers'

function adaptersWith(secrets: Partial<SecretsProvider>): Adapters {
  const never = (() => {
    throw new Error('not expected to be called')
  }) as never
  return {
    db: never,
    tunnel: never,
    dns: never,
    deploy: never,
    tracker: never,
    apiTesting: never,
    postman: never,
    secrets: () => secrets as SecretsProvider,
    gh: never,
    ghAdmin: never,
    vercelCli: never,
  }
}

const noExit = () => {
  throw new Error('unexpected process.exit')
}

let dir: string
let configPath: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rando-secrets-edges-'))
  configPath = join(dir, 'rando.config.json')
  writeFileSync(
    configPath,
    JSON.stringify({
      project: 'rando',
      repo: 'rando-id/rando',
      domains: { nonProd: 'a', production: 'b' },
      apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
      secrets: {
        kind: '1password',
        field: 'credential',
        environments: { local: 'vault-local', staging: 'vault-staging' },
      },
    }),
  )
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function provider(): { secrets: Partial<SecretsProvider>; writes: string[] } {
  const writes: string[] = []
  return {
    writes,
    secrets: {
      whoami: vi.fn(async () => ({ account: 'dev@rando.id', url: 'https://x' })),
      readEnvironment: vi.fn(async () => ({})),
      write: vi.fn(async (input: { vault: string }) => {
        writes.push(input.vault)
      }),
    },
  }
}

describe('secrets sync edges', () => {
  it('rejects an --env that is not one of local, staging, prod', async () => {
    const io = captureIo()
    const exits: number[] = []
    await run(['secrets', 'sync', '--config', configPath, '--env', 'bogus'], {
      adapters: adaptersWith(provider().secrets),
      io: io.io,
      exit: (code: number) => {
        exits.push(code)
        throw new Error('exit')
      },
    }).catch(() => undefined)
    expect(io.stderr.join('\n')).toMatch(/Invalid --env "bogus"/)
  })

  it('counts a declared var missing in 1Password', async () => {
    writeFileSync(join(dir, '.env.example'), 'MISSING_KEY=\n')
    const io = captureIo()
    await run(['secrets', 'sync', '--config', configPath], {
      adapters: adaptersWith(provider().secrets),
      io: io.io,
      exit: noExit,
    })
    expect(io.stdout.join('\n')).toContain('1 missing in 1P')
  })
})

describe('secrets set edges', () => {
  it('writes to every configured environment with --all', async () => {
    const p = provider()
    const io = captureIo()
    await run(['secrets', 'set', 'API_KEY', '--value', 'v', '--all', '--config', configPath], {
      adapters: adaptersWith(p.secrets),
      io: io.io,
      exit: noExit,
    })
    expect(p.writes).toEqual(['vault-local', 'vault-staging'])
  })

  it('writes to the environments in a comma-separated --env list', async () => {
    const p = provider()
    await run(
      ['secrets', 'set', 'API_KEY', '--value', 'v', '--env', 'staging', '--config', configPath],
      { adapters: adaptersWith(p.secrets), io: captureIo().io, exit: noExit },
    )
    expect(p.writes).toEqual(['vault-staging'])
  })

  it('refuses an --env with no configured vault', async () => {
    const io = captureIo()
    await run(
      ['secrets', 'set', 'API_KEY', '--value', 'v', '--env', 'prod', '--config', configPath],
      {
        adapters: adaptersWith(provider().secrets),
        io: io.io,
        exit: () => {
          throw new Error('exit')
        },
      },
    ).catch(() => undefined)
    expect(io.stderr.join('\n')).toMatch(/No environment configured for "prod"/)
  })

  it('asks which environment, then for the value, when neither flag is given', async () => {
    const p = provider()
    const io = captureIo({ selectResponses: ['all'], inputResponses: ['typed-value'] })
    await run(['secrets', 'set', 'API_KEY', '--config', configPath], {
      adapters: adaptersWith(p.secrets),
      io: io.io,
      exit: noExit,
    })
    expect(p.writes).toEqual(['vault-local', 'vault-staging'])
    expect(io.inputCalls[0]?.message).toContain('API_KEY')
  })

  it('asks for a single environment from the menu', async () => {
    const p = provider()
    const io = captureIo({ selectResponses: ['local'] })
    await run(['secrets', 'set', 'API_KEY', '--value', 'v', '--config', configPath], {
      adapters: adaptersWith(p.secrets),
      io: io.io,
      exit: noExit,
    })
    expect(p.writes).toEqual(['vault-local'])
  })

  it('refuses to write an empty value', async () => {
    const p = provider()
    const io = captureIo({ inputResponses: [''] })
    await run(['secrets', 'set', 'API_KEY', '--all', '--config', configPath], {
      adapters: adaptersWith(p.secrets),
      io: io.io,
      exit: () => {
        throw new Error('exit')
      },
    }).catch(() => undefined)
    expect(p.writes).toEqual([])
    expect(io.stderr.join('\n')).toMatch(/Empty value/)
  })
})
