import { beforeEach, describe, expect, it, vi } from 'vitest'

const nodeSpawn = vi.fn(() => ({ pid: 1 }))
const execFileSync = vi.fn()
vi.mock('node:child_process', () => ({
  spawn: (...a: unknown[]) => nodeSpawn(...(a as [])),
  execFileSync: (...a: unknown[]) => execFileSync(...a),
}))

import { runPreflight } from '../dev/preflight'
import { defaultSpawner } from '../dev/supervisor'

describe('defaultSpawner', () => {
  beforeEach(() => nodeSpawn.mockClear())

  it('spawns with piped output and merges env on top of process.env', () => {
    defaultSpawner({
      name: 'api',
      command: 'pnpm',
      args: ['dev'],
      cwd: '/repo',
      env: { PORT: '4000' },
    })
    const [cmd, args, opts] = nodeSpawn.mock.calls[0] as unknown as [
      string,
      string[],
      { cwd: string; env: Record<string, string>; stdio: unknown },
    ]
    expect(cmd).toBe('pnpm')
    expect(args).toEqual(['dev'])
    expect(opts.cwd).toBe('/repo')
    expect(opts.env.PORT).toBe('4000')
    expect(opts.env.PATH).toBe(process.env.PATH)
    expect(opts.stdio).toEqual(['ignore', 'pipe', 'pipe'])
  })

  it('works without env or cwd', () => {
    defaultSpawner({ name: 'x', command: 'x', args: [] })
    expect(nodeSpawn).toHaveBeenCalledTimes(1)
  })
})

describe('runPreflight default docker probe', () => {
  beforeEach(() => execFileSync.mockReset())

  it('is ok when `docker info` succeeds', () => {
    execFileSync.mockReturnValue(Buffer.from(''))
    expect(runPreflight({ env: { CLOUDFLARE_TUNNEL_TOKEN: 't' } }).ok).toBe(true)
    expect(execFileSync).toHaveBeenCalledWith('docker', ['info'], { stdio: 'ignore' })
  })

  it('reports Docker as down when `docker info` throws', () => {
    execFileSync.mockImplementation(() => {
      throw new Error('no daemon')
    })
    const r = runPreflight({ env: { CLOUDFLARE_TUNNEL_TOKEN: 't' } })
    expect(r.ok).toBe(false)
    expect(r.issues[0]).toMatch(/Docker daemon/)
    execFileSync.mockReset()
  })
})
