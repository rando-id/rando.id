import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { devCommand } from '../commands/dev'
import { captureIo } from './helpers'

const runPreflight = vi.fn()
const runSupervisor = vi.fn()

vi.mock('../dev/preflight', () => ({ runPreflight: (o: unknown) => runPreflight(o) }))
vi.mock('../dev/supervisor', () => ({
  runSupervisor: (io: unknown, children: unknown) => runSupervisor(io, children),
}))

describe('dev command', () => {
  const originalExit = process.exitCode
  beforeEach(() => {
    runPreflight.mockReset().mockReturnValue({ ok: true, issues: [] })
    runSupervisor.mockReset().mockResolvedValue({ code: 0, exits: {} })
  })
  afterEach(() => {
    process.exitCode = originalExit
  })

  it('runs preflight, then the tunnel and each requested app', async () => {
    const cap = captureIo()
    await devCommand(cap.io).parseAsync(['node', 'dev', 'api'])
    expect(runPreflight).toHaveBeenCalledTimes(1)
    const children = runSupervisor.mock.calls[0]?.[1] as Array<{ name: string; command: string }>
    expect(children[0]?.name).toBe('cloudflared')
    expect(children.some((c) => c.name === 'api' && c.command === 'pnpm')).toBe(true)
    expect(cap.stdout.join('\n')).toMatch(/preflight: ok/)
    expect(cap.stdout.join('\n')).toMatch(/tunnel: cloudflared/)
  })

  it('skips preflight and tunnel on request', async () => {
    const cap = captureIo()
    await devCommand(cap.io).parseAsync(['node', 'dev', 'api', '--no-tunnel', '--no-preflight'])
    expect(runPreflight).not.toHaveBeenCalled()
    const children = runSupervisor.mock.calls[0]?.[1] as Array<{ name: string }>
    expect(children.map((c) => c.name)).not.toContain('cloudflared')
  })

  it('fails with every preflight issue printed', async () => {
    runPreflight.mockReturnValue({ ok: false, issues: ['docker down', 'no token'] })
    const cap = captureIo()
    await expect(devCommand(cap.io).parseAsync(['node', 'dev', 'api'])).rejects.toThrow(
      /preflight checks failed/,
    )
    expect(cap.stderr.join('\n')).toMatch(/docker down/)
    expect(cap.stderr.join('\n')).toMatch(/no token/)
    expect(runSupervisor).not.toHaveBeenCalled()
  })

  it('propagates a non-zero supervisor exit code', async () => {
    runSupervisor.mockResolvedValue({ code: 1, exits: {} })
    await devCommand(captureIo().io).parseAsync(['node', 'dev', 'api', '--no-preflight'])
    expect(process.exitCode).toBe(1)
  })
})
