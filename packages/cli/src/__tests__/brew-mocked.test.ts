// The Brewfile check shells out to `brew` and `command -v`. The suite in
// doctor.test.ts runs it against the real machine, so which branches run depends
// on the host (macOS with brew versus a Linux CI runner). This one mocks
// child_process so every branch runs the same everywhere.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const execFileSync = vi.fn()
const spawnSync = vi.fn()
vi.mock('node:child_process', () => ({
  execFileSync: (...args: unknown[]) => execFileSync(...args),
  spawnSync: (...args: unknown[]) => spawnSync(...args),
}))

import { brewChecks } from '../doctor/checks/brew'

function repo(brewfileAt: 'scripts' | 'root' | 'none'): string {
  const dir = mkdtempSync(join(tmpdir(), 'brew-mocked-'))
  if (brewfileAt === 'root') writeFileSync(join(dir, 'Brewfile'), 'brew "gh"\n')
  if (brewfileAt === 'scripts') {
    const scripts = join(dir, 'scripts')
    mkdirSync(scripts)
    writeFileSync(join(scripts, 'Brewfile'), 'brew "gh"\n')
  }
  return dir
}

const run = (dir: string) => brewChecks(dir)[0]!.run()

beforeEach(() => {
  execFileSync.mockReset()
  spawnSync.mockReset()
})

describe('brewChecks (mocked child_process)', () => {
  it('skips when there is no Brewfile', async () => {
    expect((await run(repo('none'))).subject).toContain('no Brewfile')
  })

  it('warns when brew is not installed', async () => {
    execFileSync.mockImplementation(() => {
      throw new Error('ENOENT')
    })
    const result = await run(repo('root'))
    expect(result.status).toBe('warn')
    expect(result.subject).toContain('brew not installed')
  })

  it('is ok when the bundle is satisfied (Brewfile under scripts/)', async () => {
    execFileSync.mockReturnValue(Buffer.from(''))
    const result = await run(repo('scripts'))
    expect(result.status).toBe('ok')
    expect(result.subject).toBe('all Brewfile deps installed')
  })

  it('is ok when every missing formula has an alternate install on PATH', async () => {
    execFileSync.mockImplementation((_cmd: string, args: string[]) => {
      if (args[0] === '--version') return Buffer.from('Homebrew')
      throw Object.assign(new Error('unsatisfied'), {
        stdout: Buffer.from('→ Formula gh needs to be installed or updated.\n'),
        stderr: Buffer.from(''),
      })
    })
    spawnSync.mockReturnValue({ status: 0 })
    const result = await run(repo('root'))
    expect(result.status).toBe('ok')
    expect(result.subject).toContain('alt installs')
  })

  it('warns and names the formulae that are really missing', async () => {
    execFileSync.mockImplementation((_cmd: string, args: string[]) => {
      if (args[0] === '--version') return Buffer.from('Homebrew')
      throw Object.assign(new Error('unsatisfied'), {
        stdout: Buffer.from(
          '→ Formula gh needs to be installed or updated.\n→ Cask orbstack needs to be installed or updated.\n→ Formula unknown-tool needs to be installed.\nnoise\n',
        ),
        stderr: Buffer.from(''),
      })
    })
    spawnSync.mockReturnValue({ status: 1 })
    const result = await run(repo('root'))
    expect(result.status).toBe('warn')
    expect(result.subject).toBe('missing: gh, orbstack, unknown-tool')
  })

  it('treats a failed bundle check with no output as nothing missing', async () => {
    execFileSync.mockImplementation((_cmd: string, args: string[]) => {
      if (args[0] === '--version') return Buffer.from('Homebrew')
      throw new Error('boom')
    })
    const result = await run(repo('root'))
    expect(result.status).toBe('ok')
  })
})
