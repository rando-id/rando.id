import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import sodium from 'libsodium-wrappers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import { ProviderApiError } from '../domain/errors'
import type { GhAdminProvider } from '../domain/gh-admin'
import { captureIo } from './helpers'

const exit = (code: number): never => {
  throw new Error(`exit ${code}`)
}

function fakeGh(over: Partial<GhAdminProvider> = {}): GhAdminProvider {
  const ok = () => vi.fn(async () => {})
  return {
    whoami: vi.fn(async () => ({ login: 'octo' })),
    listRulesets: vi.fn(async () => []),
    createRuleset: vi.fn(async () => ({ id: 1, name: 'main', enforcement: 'active' as const })),
    updateRuleset: vi.fn(async () => ({ id: 7, name: 'main', enforcement: 'active' as const })),
    upsertEnvironment: ok(),
    updateRepoSettings: ok(),
    getRepoSecretPublicKey: vi.fn(),
    getEnvironmentSecretPublicKey: vi.fn(),
    setRepoSecret: ok(),
    setEnvironmentSecret: ok(),
    enableVulnerabilityAlerts: ok(),
    enableAutomatedSecurityFixes: ok(),
    enableSecretScanning: ok(),
    enablePrivateVulnerabilityReporting: ok(),
    enableOrgTwoFactorRequirement: ok(),
    ...over,
  } as GhAdminProvider
}

function adapters(gh: GhAdminProvider): Adapters {
  const never = () => {
    throw new Error('not expected')
  }
  return {
    db: never as never,
    tunnel: never as never,
    dns: never as never,
    deploy: never as never,
    tracker: never as never,
    apiTesting: never as never,
    postman: never as never,
    secrets: never as never,
    gh: never as never,
    ghAdmin: () => gh,
    vercelCli: never as never,
  }
}

const apiError = (msg: string) => new ProviderApiError('github', 403, msg)

let dir: string
let configPath: string
let cwdSpy: ReturnType<typeof vi.spyOn>

function writeConfig(extra: Record<string, unknown> = {}) {
  writeFileSync(
    configPath,
    JSON.stringify({
      project: 'rando',
      repo: 'rando-id/rando',
      domains: { nonProd: 'a.dev', production: 'a.id' },
      apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
      ...extra,
    }),
  )
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rando-vc-extra-'))
  configPath = join(dir, 'rando.config.json')
  writeConfig()
  cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(dir)
})
afterEach(() => {
  cwdSpy.mockRestore()
  delete process.env.RANDO_GH_TOKEN
  rmSync(dir, { recursive: true, force: true })
})

const vc = (args: string[], gh: GhAdminProvider, io = captureIo()) =>
  run(['vc', ...args, '--config', configPath], { adapters: adapters(gh), io: io.io, exit }).then(
    () => io,
  )

describe('vc setup / ruleset', () => {
  it('runs every step with a ruleset file: creates, then updates on a name match', async () => {
    mkdirSync(join(dir, '.github/rulesets'), { recursive: true })
    writeFileSync(join(dir, '.github/rulesets/main.json'), JSON.stringify({ name: 'main' }))
    const gh = fakeGh()
    const io = await vc(['setup', '--token', 't'], gh)
    const out = io.stdout.join('\n')
    expect(out).toMatch(/authenticated as octo/)
    expect(out).toMatch(/ruleset created: main \(#1\)/)
    expect(out).toMatch(/repo settings applied/)
    expect(out).toMatch(/environment upserted: staging/)
    expect(out).toMatch(/vulnerability alerts enabled/)
    expect(out).toMatch(/CODEOWNERS written/)
    expect(readFileSync(join(dir, '.github/CODEOWNERS'), 'utf-8')).toContain('@rando-id')

    const update = fakeGh({
      listRulesets: async () => [{ id: 7, name: 'main', enforcement: 'active' }],
    })
    const io2 = await vc(['ruleset', '--token', 't'], update)
    expect(io2.stdout.join('\n')).toMatch(/ruleset updated: main \(#7\)/)
    expect(update.updateRuleset).toHaveBeenCalledWith('rando-id/rando', 7, { name: 'main' })
  })

  it('names the ruleset "main" when the payload has no name', async () => {
    mkdirSync(join(dir, '.github/rulesets'), { recursive: true })
    writeFileSync(join(dir, '.github/rulesets/main.json'), '{}')
    const io = await vc(['ruleset', '--token', 't'], fakeGh())
    expect(io.stdout.join('\n')).toMatch(/ruleset created: main/)
  })

  it('soft-skips a missing or malformed ruleset file and API errors; rethrows others', async () => {
    const missing = await vc(['ruleset', '--token', 't'], fakeGh())
    expect(missing.stderr.join('\n')).toMatch(
      /ruleset: skipped — .github\/rulesets\/main.json not found/,
    )

    mkdirSync(join(dir, '.github/rulesets'), { recursive: true })
    writeFileSync(join(dir, '.github/rulesets/main.json'), '{nope')
    const bad = await vc(['ruleset', '--token', 't'], fakeGh())
    expect(bad.stderr.join('\n')).toMatch(/invalid JSON/)

    writeFileSync(join(dir, '.github/rulesets/main.json'), '{}')
    const denied = await vc(
      ['ruleset', '--token', 't'],
      fakeGh({
        listRulesets: async () => {
          throw apiError('nope')
        },
      }),
    )
    expect(denied.stderr.join('\n')).toMatch(/ruleset: /)
    await expect(
      vc(
        ['ruleset', '--token', 't'],
        fakeGh({
          listRulesets: async () => {
            throw new Error('network')
          },
        }),
      ),
    ).rejects.toThrow(/exit 1/)
  })

  it('requires an admin token and reads RANDO_GH_TOKEN', async () => {
    await expect(vc(['repo-settings'], fakeGh())).rejects.toThrow(/exit 1/)
    process.env.RANDO_GH_TOKEN = 'env-token'
    const io = await vc(['repo-settings'], fakeGh())
    expect(io.stdout.join('\n')).toMatch(/repo settings applied/)
  })
})

describe('vc repo-settings / environments', () => {
  it('soft-skips API errors and rethrows others', async () => {
    const denied = await vc(
      ['repo-settings', '--token', 't'],
      fakeGh({
        updateRepoSettings: async () => {
          throw apiError('no')
        },
      }),
    )
    expect(denied.stderr.join('\n')).toMatch(/repo settings: /)
    await expect(
      vc(
        ['repo-settings', '--token', 't'],
        fakeGh({
          updateRepoSettings: async () => {
            throw new Error('x')
          },
        }),
      ),
    ).rejects.toThrow(/exit 1/)
  })

  it('environments: dry-run, apply, soft-skip, rethrow', async () => {
    const dry = await vc(['environments', '--dry-run'], fakeGh())
    expect(dry.stdout.join('\n')).toMatch(/PUT \/repos\/rando-id\/rando\/environments/)
    const gh = fakeGh()
    const io = await vc(['environments', '--token', 't'], gh)
    expect(gh.upsertEnvironment).toHaveBeenCalledTimes(2)
    expect(io.stdout.join('\n')).toMatch(/environment upserted: production/)
    const denied = await vc(
      ['environments', '--token', 't'],
      fakeGh({
        upsertEnvironment: async () => {
          throw apiError('no')
        },
      }),
    )
    expect(denied.stderr.join('\n')).toMatch(/environment staging: /)
    await expect(
      vc(
        ['environments', '--token', 't'],
        fakeGh({
          upsertEnvironment: async () => {
            throw new Error('x')
          },
        }),
      ),
    ).rejects.toThrow(/exit 1/)
  })
})

describe('vc secret', () => {
  async function keypair() {
    await sodium.ready
    const kp = sodium.crypto_box_keypair()
    return Buffer.from(kp.publicKey).toString('base64')
  }

  it('--dry-run names the target', async () => {
    const a = await vc(['secret', 'S', '--dry-run'], fakeGh())
    expect(a.stdout.join('\n')).toMatch(/PUT secret S on repo/)
    const b = await vc(['secret', 'S', '--dry-run', '--env', 'staging'], fakeGh())
    expect(b.stdout.join('\n')).toMatch(/on environment staging/)
  })

  it('encrypts a positional value for the repo or an environment', async () => {
    const key = await keypair()
    const gh = fakeGh({
      getRepoSecretPublicKey: async () => ({ key_id: 'k1', key }),
      getEnvironmentSecretPublicKey: async () => ({ key_id: 'k2', key }),
    })
    const repo = await vc(['secret', 'S', 'plain', '--token', 't'], gh)
    expect(repo.stdout.join('\n')).toMatch(/secret S set on repo/)
    const call = (gh.setRepoSecret as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(call?.[2]).not.toContain('plain')
    expect(call?.[3]).toBe('k1')
    await vc(['secret', 'S', 'plain', '--env', 'production', '--token', 't'], gh)
    expect((gh.setEnvironmentSecret as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]).toBe(
      'production',
    )
  })

  describe('stdin', () => {
    const original = Object.getOwnPropertyDescriptor(process, 'stdin')
    afterEach(() => {
      if (original) Object.defineProperty(process, 'stdin', original)
    })
    function stdin(content: string | null, isTTY = false) {
      const stream = Readable.from(content === null ? [] : [content]) as Readable & {
        isTTY?: boolean
      }
      stream.isTTY = isTTY
      Object.defineProperty(process, 'stdin', { value: stream, configurable: true })
    }

    it('reads the value from stdin and strips one trailing newline', async () => {
      const key = await keypair()
      stdin('from-stdin\n')
      const gh = fakeGh({ getRepoSecretPublicKey: async () => ({ key_id: 'k1', key }) })
      const io = await vc(['secret', 'S', '--token', 't'], gh)
      expect(io.stdout.join('\n')).toMatch(/set on repo/)
    })

    it('fails clearly on an interactive terminal or empty input', async () => {
      stdin(null, true)
      await expect(vc(['secret', 'S', '--token', 't'], fakeGh())).rejects.toThrow(/exit 1/)
      stdin('')
      const io = captureIo()
      await expect(vc(['secret', 'S', '--token', 't'], fakeGh(), io)).rejects.toThrow(/exit 1/)
      expect(io.stderr.join('\n')).toMatch(/No secret value provided/)
    })
  })
})

describe('vc security (soft-fail and org 2FA edge cases)', () => {
  it('continues past a failing toggle and rethrows non-API errors', async () => {
    const gh = fakeGh({
      enableAutomatedSecurityFixes: async () => {
        throw apiError('needs alerts')
      },
    })
    const io = await vc(['security', '--token', 't'], gh)
    expect(io.stderr.join('\n')).toMatch(/automated security fixes: /)
    expect(io.stdout.join('\n')).toMatch(/private vulnerability reporting enabled/)
    await expect(
      vc(
        ['security', '--token', 't'],
        fakeGh({
          enableSecretScanning: async () => {
            throw new Error('x')
          },
        }),
      ),
    ).rejects.toThrow(/exit 1/)
  })

  it('org 2FA: soft-fails an API error and rethrows others', async () => {
    const denied = await vc(
      ['security', '--include-org-2fa', '-y', '--token', 't'],
      fakeGh({
        enableOrgTwoFactorRequirement: async () => {
          throw apiError('not admin')
        },
      }),
    )
    expect(denied.stderr.join('\n')).toMatch(/org 2fa \(rando-id\): /)
    await expect(
      vc(
        ['security', '--include-org-2fa', '-y', '--token', 't'],
        fakeGh({
          enableOrgTwoFactorRequirement: async () => {
            throw new Error('x')
          },
        }),
      ),
    ).rejects.toThrow(/exit 1/)
  })
})

describe('vc codeowners', () => {
  it('uses the configured codeowners list', async () => {
    writeConfig({ codeowners: ['alice', 'bob'] })
    await vc(['codeowners'], fakeGh())
    expect(readFileSync(join(dir, '.github/CODEOWNERS'), 'utf-8')).toContain('* @alice @bob')
  })
})
