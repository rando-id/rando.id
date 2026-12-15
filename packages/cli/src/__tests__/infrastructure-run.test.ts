import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { run } from '../cli'
import type { Adapters } from '../config'
import { makeEventRenderer } from '../commands/infrastructure'
import type { SetupEvent } from '../orchestrate'
import { captureIo } from './helpers'

const runSetup = vi.fn()
const runDestroy = vi.fn()
vi.mock('../orchestrate', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runSetup: (...a: unknown[]) => runSetup(...a),
  runDestroy: (...a: unknown[]) => runDestroy(...a),
}))

const exit = (code: number): never => {
  throw new Error(`exit ${code}`)
}

const adapters = {
  db: () => ({}),
  tunnel: () => ({}),
  deploy: () => ({}),
  dns: () => ({}),
  vercelCli: () => ({}),
  secrets: () => ({}),
} as unknown as Adapters

let dir: string
let configPath: string
beforeEach(() => {
  runSetup.mockReset().mockResolvedValue(undefined)
  runDestroy.mockReset().mockResolvedValue(undefined)
  dir = mkdtempSync(join(tmpdir(), 'rando-infra-'))
  configPath = join(dir, 'rando.config.json')
  writeFileSync(
    configPath,
    JSON.stringify({
      project: 'rando',
      repo: 'me/rando',
      domains: { nonProd: 'a.dev', production: 'a.id' },
      apps: [
        { name: 'api', rootDirectory: 'apps/api', port: 4000 },
        { name: 'web', rootDirectory: 'apps/web', port: 3000 },
      ],
    }),
  )
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('infra setup', () => {
  it('runs the orchestrator for the selected envs and apps', async () => {
    const io = captureIo()
    await run(
      ['infra', 'setup', '--env', 'dev, staging', '--apps', 'api', '--config', configPath],
      { adapters, io: io.io, exit },
    )
    const input = runSetup.mock.calls[0]?.[1]
    expect(input.envs).toEqual(['dev', 'staging'])
    expect(input.apps).toEqual(['api'])
    expect(io.stdout.join('\n')).toMatch(/infrastructure setup complete/)
    expect(io.stdout.join('\n')).toMatch(/apps:\s+api/)
  })

  it('lists every configured app when none are named', async () => {
    const io = captureIo()
    await run(['infra', 'setup', '--config', configPath], { adapters, io: io.io, exit })
    expect(io.stdout.join('\n')).toMatch(/apps:\s+api, web/)
  })

  it('rejects an unknown env', async () => {
    const io = captureIo()
    await expect(
      run(['infra', 'setup', '--env', 'qa', '--config', configPath], { adapters, io: io.io, exit }),
    ).rejects.toThrow(/exit 1/)
    expect(io.stderr.join('\n')).toMatch(/Invalid env "qa"/)
    expect(runSetup).not.toHaveBeenCalled()
  })
})

describe('infra destroy', () => {
  it('refuses production', async () => {
    const io = captureIo()
    await expect(
      run(['infra', 'destroy', '--env', 'production', '--config', configPath], {
        adapters,
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(runDestroy).not.toHaveBeenCalled()
  })

  it('rejects an unknown env', async () => {
    const io = captureIo()
    await expect(
      run(['infra', 'destroy', '--env', 'nope', '--config', configPath], {
        adapters,
        io: io.io,
        exit,
      }),
    ).rejects.toThrow(/exit 1/)
    expect(io.stderr.join('\n')).toMatch(/Invalid env "nope"/)
  })

  it('--dry-run stops before any call', async () => {
    const io = captureIo()
    await run(['infra', 'destroy', '--env', 'dev', '--config', configPath, '--dry-run'], {
      adapters,
      io: io.io,
      exit,
    })
    expect(io.stdout.join('\n')).toMatch(/--dry-run: stopping/)
    expect(runDestroy).not.toHaveBeenCalled()
  })

  it('aborts unless confirmed, then destroys', async () => {
    const no = captureIo({ confirm: false })
    await run(['infra', 'destroy', '--env', 'dev', '--config', configPath], {
      adapters,
      io: no.io,
      exit,
    })
    expect(no.stdout.join('\n')).toMatch(/aborted/)
    expect(runDestroy).not.toHaveBeenCalled()
    const yes = captureIo()
    await run(['infra', 'destroy', '--env', 'dev', '--apps', 'web', '--config', configPath, '-y'], {
      adapters,
      io: yes.io,
      exit,
    })
    expect(runDestroy.mock.calls[0]?.[1]).toMatchObject({ env: 'dev', apps: ['web'] })
    expect(yes.stdout.join('\n')).toMatch(/infrastructure destroy complete/)
  })
})

describe('makeEventRenderer', () => {
  const ev = (kind: SetupEvent['kind'], message: string) => ({ kind, message }) as SetupEvent

  it('resolves a spinner with step-done and step-skip', () => {
    const cap = captureIo()
    const emit = makeEventRenderer(cap.io)
    emit(ev('step-start', 'one'))
    emit(ev('step-done', 'one done'))
    emit(ev('step-start', 'two'))
    emit(ev('step-skip', 'two skipped'))
    expect(cap.spinners.map((s) => s.events[0]?.type)).toEqual(['succeed', 'info'])
    expect(cap.stdout).toEqual([])
  })

  it('prints a plain line when a done/skip has no spinner', () => {
    const cap = captureIo()
    const emit = makeEventRenderer(cap.io)
    emit(ev('step-done', 'bare done'))
    emit(ev('step-skip', 'bare skip'))
    expect(cap.stdout).toEqual(['✓ bare done', '↺ bare skip'])
  })

  it('stops a dangling spinner when a new step or a note arrives', () => {
    const cap = captureIo()
    const emit = makeEventRenderer(cap.io)
    emit(ev('step-start', 'a'))
    emit(ev('step-start', 'b'))
    emit(ev('note', 'heads up'))
    expect(cap.spinners[0]?.events[0]?.type).toBe('stop')
    expect(cap.spinners[1]?.events[0]?.type).toBe('stop')
    expect(cap.stdout).toEqual(['  heads up'])
    emit(ev('note', 'again'))
    expect(cap.stdout).toEqual(['  heads up', '  again'])
  })
})
