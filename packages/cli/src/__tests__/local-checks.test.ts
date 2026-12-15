import { beforeEach, describe, expect, it, vi } from 'vitest'
import { localChecks } from '../doctor/checks/local'

const execFileSync = vi.fn()
vi.mock('node:child_process', () => ({
  execFileSync: (...args: unknown[]) => execFileSync(...args),
}))

function check(name: string) {
  const found = localChecks().find((c) => c.name.startsWith(name))
  if (!found) throw new Error(`no check ${name}`)
  return found
}

describe('localChecks', () => {
  beforeEach(() => execFileSync.mockReset())

  it('Node check passes on the running version', async () => {
    const r = await check('Node').run()
    expect(r.status).toBe('ok')
  })

  it('Node check fails below the minimum major', async () => {
    const original = process.versions.node
    Object.defineProperty(process.versions, 'node', { value: '18.0.0', configurable: true })
    try {
      const r = await check('Node').run()
      expect(r.status).toBe('fail')
      expect(r.fix).toBe('local:node')
    } finally {
      Object.defineProperty(process.versions, 'node', { value: original, configurable: true })
    }
  })

  it('rando on PATH: ok when found, warn when not', async () => {
    execFileSync.mockReturnValueOnce('/usr/local/bin/rando\n')
    expect(await check('rando').run()).toMatchObject({
      status: 'ok',
      subject: '/usr/local/bin/rando',
    })
    execFileSync.mockImplementationOnce(() => {
      throw new Error('nf')
    })
    expect(await check('rando').run()).toMatchObject({ status: 'warn', fix: 'local:rando-symlink' })
    execFileSync.mockReturnValueOnce('  \n')
    expect((await check('rando').run()).status).toBe('warn')
  })

  it('gh and docker: ok with a version line, warn when missing', async () => {
    execFileSync.mockReturnValue('gh version 2.0\nmore')
    expect(await check('gh').run()).toMatchObject({ status: 'ok', subject: 'gh version 2.0' })
    execFileSync.mockImplementation(() => {
      throw new Error('nf')
    })
    expect(await check('gh').run()).toMatchObject({ status: 'warn', fix: 'local:gh' })
    expect(await check('docker').run()).toMatchObject({ status: 'warn', fix: 'local:docker' })
    execFileSync.mockReset().mockReturnValue('Docker version 27')
    expect((await check('docker').run()).status).toBe('ok')
  })

  it('pg tools: present when both are found', async () => {
    execFileSync.mockReturnValue('/usr/bin/pg_dump')
    expect(await check('pg_dump').run()).toMatchObject({ status: 'ok', subject: 'present' })
  })

  it('pg tools: missing is still ok, never a failure', async () => {
    execFileSync.mockImplementation(() => {
      throw new Error('nf')
    })
    const r = await check('pg_dump').run()
    execFileSync.mockReset()
    expect(r.status).toBe('ok')
    expect(r.subject).toMatch(/not installed/)
  })
})
