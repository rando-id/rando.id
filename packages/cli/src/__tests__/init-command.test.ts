import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Adapters } from '../config'
import { initCommand } from '../commands/init'
import type { Check, CheckResult } from '../doctor/types'
import { captureIo } from './helpers'

// --- module mocks ---------------------------------------------------------

const spawnSync = vi.fn()
vi.mock('node:child_process', () => ({
  spawnSync: (...args: unknown[]) => spawnSync(...args),
}))

vi.mock('../config', () => ({ createAdapters: () => ({}) }))

const state: {
  env: (env?: NodeJS.ProcessEnv) => Check[]
  brew: CheckResult
  final: CheckResult
} = {
  env: () => [],
  brew: { status: 'ok', subject: 'ok' },
  final: { status: 'ok', subject: 'ok' },
}

vi.mock('../doctor/checks/env', () => ({
  envChecks: (_a: unknown, env?: NodeJS.ProcessEnv) => state.env(env),
}))
vi.mock('../doctor/checks/brew', () => ({
  brewChecks: () => [{ section: 'Brew', name: 'brew', run: async () => state.brew }],
}))
vi.mock('../doctor/checks/config', () => ({
  configChecks: () => [{ section: 'Config', name: 'config', run: async () => state.final }],
}))
vi.mock('../doctor/checks/hooks', () => ({ hooksChecks: () => [] }))
vi.mock('../doctor/checks/local', () => ({ localChecks: () => [] }))
vi.mock('../doctor/checks/secrets', () => ({ secretsChecks: () => [] }))
vi.mock('../doctor/checks/tracker', () => ({ trackerChecks: () => [] }))
vi.mock('../doctor/checks/terminal', () => ({ terminalChecks: () => [] }))

// --- helpers --------------------------------------------------------------

/** Env checks for two vars: NEON_API_KEY (required) and GITHUB_TOKEN (optional). */
function twoVarChecks(env?: NodeJS.ProcessEnv): Check[] {
  const source = env ?? process.env
  return [
    {
      section: 'Env',
      name: 'NEON_API_KEY',
      run: async () =>
        source.NEON_API_KEY === 'good'
          ? { status: 'ok', subject: 'valid' }
          : { status: 'fail', subject: 'missing', hint: 'bad key', fix: 'env:NEON_API_KEY' },
    },
    {
      section: 'Env',
      name: 'GITHUB_TOKEN',
      run: async () =>
        source.GITHUB_TOKEN === 'good'
          ? { status: 'ok', subject: 'valid' }
          : { status: 'warn', subject: 'unset', fix: 'env:GITHUB_TOKEN' },
    },
  ]
}

const CONFIG = {
  project: 'rando',
  repo: 'rando-id/rando',
  domains: { nonProd: 'a.dev', production: 'a.id' },
  apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
}

function secretsConfig() {
  return {
    ...CONFIG,
    secrets: {
      kind: '1password',
      field: 'credential',
      environments: { local: 'v-local' },
    },
  }
}

function onPath(found: boolean) {
  spawnSync.mockImplementation((cmd: string) => {
    if (cmd === 'command') return { stdout: found ? '/bin/rando\n' : '', status: 0 }
    return { status: 0 }
  })
}

describe('rando init', () => {
  let dir: string
  let originalCwd: string
  let originalExit: typeof process.exitCode
  const savedEnv = { ...process.env }

  beforeEach(() => {
    originalCwd = process.cwd()
    originalExit = process.exitCode
    dir = mkdtempSync(join(tmpdir(), 'rando-init-'))
    process.chdir(dir)
    delete process.env.NEON_API_KEY
    delete process.env.GITHUB_TOKEN
    delete process.env.POSTMAN_API_KEY
    state.env = () => []
    state.brew = { status: 'ok', subject: 'ok' }
    state.final = { status: 'ok', subject: 'ok' }
    spawnSync.mockReset()
    onPath(true)
  })

  afterEach(() => {
    process.chdir(originalCwd)
    process.exitCode = originalExit
    process.env = { ...savedEnv }
    rmSync(dir, { recursive: true, force: true })
  })

  async function run(adapters: Partial<Adapters>, argv: string[], io = captureIo()) {
    await initCommand(adapters as Adapters, io.io).parseAsync(['node', 'init', ...argv])
    return io
  }

  it('copies .env.example, reports a clean env and prints next steps', async () => {
    writeFileSync(join(dir, '.env.example'), 'A=\n')
    const io = await run({}, [])
    expect(readFileSync(join(dir, '.env'), 'utf-8')).toBe('A=\n')
    const out = io.stdout.join('\n')
    expect(out).toMatch(/created .env from .env.example/)
    expect(out).toMatch(/every env var is already set/)
    expect(out).toMatch(/Suggested next steps/)
    expect(process.exitCode).toBe(originalExit)
  })

  it('creates an empty .env when there is no example, and sets the exit code on failure', async () => {
    state.final = { status: 'fail', subject: 'broken' }
    const io = await run({}, [])
    expect(existsSync(join(dir, '.env'))).toBe(true)
    expect(io.stderr.join('\n')).toMatch(/no .env.example/)
    expect(io.stdout.join('\n')).not.toMatch(/Suggested next steps/)
    expect(process.exitCode).toBe(1)
  })

  it('prompts for missing vars, writes verified ones, skips blanks and rejects invalid', async () => {
    writeFileSync(join(dir, '.env'), '# keep\nNEON_API_KEY=\n')
    state.env = twoVarChecks
    const io = captureIo({ inputResponses: ['good', 'nope'] })
    await run({}, ['--no-1password'], io)
    const written = readFileSync(join(dir, '.env'), 'utf-8')
    expect(written).toContain('# keep')
    expect(written).toContain('NEON_API_KEY=good')
    expect(written).not.toContain('GITHUB_TOKEN=nope')
    const out = io.stdout.join('\n')
    expect(out).toMatch(/2 var\(s\) need attention — prompting interactively/)
    expect(out).toMatch(/Neon console/)
    expect(out).toMatch(/verified \+ written/)
    expect(out).toMatch(/✗ unset/)
  })

  it('skips a var when the answer is empty', async () => {
    state.env = twoVarChecks
    const io = captureIo({ inputResponses: ['', ''] })
    await run({}, ['--no-1password'], io)
    expect(io.stdout.join('\n')).toMatch(/skipped/)
  })

  it('reads from 1Password first and falls back to a prompt on a miss', async () => {
    writeFileSync(join(dir, 'rando.config.json'), JSON.stringify(secretsConfig()))
    state.env = twoVarChecks
    const read = vi.fn(async (ref: string) => {
      if (ref.includes('NEON_API_KEY')) return ' good \n'
      throw new Error('no such item')
    })
    const secrets = { whoami: async () => ({ account: 'me@x', url: 'u' }), read }
    const io = captureIo({ inputResponses: ['good'] })
    await run({ secrets: () => secrets as never }, [], io)
    const out = io.stdout.join('\n')
    expect(out).toMatch(/trying 1Password \(me@x\) first/)
    expect(out).toMatch(/fetched from op:\/\/v-local\/NEON_API_KEY\/credential/)
    expect(read).toHaveBeenCalledTimes(2)
    expect(readFileSync(join(dir, '.env'), 'utf-8')).toContain('GITHUB_TOKEN=good')
  })

  it('falls back to prompts when 1Password is not signed in', async () => {
    writeFileSync(join(dir, 'rando.config.json'), JSON.stringify(secretsConfig()))
    state.env = twoVarChecks
    const secrets = {
      whoami: async () => {
        throw new Error('not signed in')
      },
    }
    const io = captureIo({ inputResponses: ['', ''] })
    await run({ secrets: () => secrets as never }, [], io)
    expect(io.stdout.join('\n')).toMatch(/1Password not signed in/)
  })

  it('does not use 1Password without a config, without a secrets block, or when the factory throws', async () => {
    state.env = twoVarChecks
    const throwing = () => {
      throw new Error('no op')
    }
    // no config file
    await run({ secrets: throwing }, [], captureIo({ inputResponses: ['', ''] }))
    // config without secrets
    writeFileSync(join(dir, 'rando.config.json'), JSON.stringify(CONFIG))
    await run({ secrets: throwing }, [], captureIo({ inputResponses: ['', ''] }))
    // config with secrets but the provider can't be built
    writeFileSync(join(dir, 'rando.config.json'), JSON.stringify(secretsConfig()))
    const io = await run({ secrets: throwing }, [], captureIo({ inputResponses: ['', ''] }))
    expect(io.stdout.join('\n')).toMatch(/prompting interactively/)
  })

  it('offers brew bundle and reports success or failure', async () => {
    state.brew = { status: 'warn', subject: 'missing', hint: 'jq', fix: 'brew:bundle' }
    const ok = await run({}, [], captureIo({ confirm: true }))
    expect(ok.stdout.join('\n')).toMatch(/Brewfile deps installed/)
    expect(spawnSync).toHaveBeenCalledWith('brew', ['bundle', 'install'], { stdio: 'inherit' })

    spawnSync.mockImplementation((cmd: string) =>
      cmd === 'command' ? { stdout: '/x' } : { status: 7 },
    )
    const bad = await run({}, [], captureIo({ confirm: true }))
    expect(bad.stdout.join('\n')).toMatch(/brew bundle install exited 7/)

    spawnSync.mockClear()
    const declined = await run({}, [], captureIo({ confirm: false }))
    expect(declined.stdout.join('\n')).toMatch(/Brewfile has missing deps/)
    expect(spawnSync).not.toHaveBeenCalledWith('brew', expect.anything(), expect.anything())
  })

  it('offers to symlink rando when it is not on PATH', async () => {
    onPath(false)
    const ok = await run({}, [], captureIo({ confirm: true }))
    expect(ok.stdout.join('\n')).toMatch(/symlinked/)

    spawnSync.mockImplementation((cmd: string) =>
      cmd === 'command' ? { stdout: '' } : { status: 2 },
    )
    const bad = await run({}, [], captureIo({ confirm: true }))
    expect(bad.stdout.join('\n')).toMatch(/setup:cli exited 2/)

    const declined = await run({}, [], captureIo({ confirm: false }))
    expect(declined.stdout.join('\n')).toMatch(/not on PATH yet/)
  })

  describe('postman workspace step', () => {
    const workspaces = [{ id: 'w1', name: 'Team', type: 'team' }]
    const me = { fullName: 'Pat', username: 'pat' }

    function postmanAdapter(overrides: Record<string, unknown> = {}) {
      return {
        postman: () => ({
          getMyself: async () => me,
          listWorkspaces: async () => workspaces,
          ...overrides,
        }),
      } as unknown as Partial<Adapters>
    }

    beforeEach(() => {
      process.env.POSTMAN_API_KEY = 'k'
    })

    it('lets the user pick a workspace and writes it into the config', async () => {
      writeFileSync(join(dir, 'rando.config.json'), JSON.stringify(CONFIG))
      const io = await run(postmanAdapter(), [], captureIo({ selectResponses: ['w1'] }))
      const cfg = JSON.parse(readFileSync(join(dir, 'rando.config.json'), 'utf-8'))
      expect(cfg.testing.api).toEqual({ kind: 'postman', workspaceId: 'w1' })
      expect(io.stdout.join('\n')).toMatch(/signed in as Pat \(@pat\)/)
      expect(io.selectCalls[0]?.choices[0]?.name).toBe('Team (team)')
    })

    it('does nothing when the config already names a workspace', async () => {
      writeFileSync(
        join(dir, 'rando.config.json'),
        JSON.stringify({ ...CONFIG, testing: { api: { kind: 'postman', workspaceId: 'w9' } } }),
      )
      const io = await run(postmanAdapter(), [], captureIo())
      expect(io.selectCalls).toHaveLength(0)
    })

    it('says so when there are no workspaces', async () => {
      const io = await run(postmanAdapter({ listWorkspaces: async () => [] }), [], captureIo())
      expect(io.stdout.join('\n')).toMatch(/no workspaces/)
    })

    it('shows manual instructions when the config cannot be written', async () => {
      const io = await run(postmanAdapter(), [], captureIo({ selectResponses: ['w1'] }))
      expect(io.stdout.join('\n')).toMatch(/couldn't write to rando.config.json/)
      expect(io.stdout.join('\n')).toMatch(/"workspaceId": "w1"/)
    })

    it('skips the step when the provider fails', async () => {
      const io = await run(
        {
          postman: () => {
            throw new Error('bad key')
          },
        } as unknown as Partial<Adapters>,
        [],
        captureIo(),
      )
      expect(io.stdout.join('\n')).toMatch(/Postman setup skipped: bad key/)
    })

    it('stringifies a non-Error failure', async () => {
      const io = await run(
        postmanAdapter({
          getMyself: async () => {
            throw 'plain'
          },
        }),
        [],
        captureIo(),
      )
      expect(io.stdout.join('\n')).toMatch(/Postman setup skipped: plain/)
    })
  })
})
