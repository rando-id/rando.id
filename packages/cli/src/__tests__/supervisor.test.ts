import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { runSupervisor, type ChildSpec, type SupervisedProcess } from '../dev/supervisor'
import { captureIo } from './helpers'

class FakeProc extends EventEmitter {
  pid = 42
  stdout: PassThrough | null = new PassThrough()
  stderr: PassThrough | null = new PassThrough()
  kill = vi.fn((_signal?: NodeJS.Signals) => true)
}

const spec = (name: string): ChildSpec => ({ name, command: 'x', args: [] })

function asProc(p: FakeProc): SupervisedProcess {
  return p as unknown as SupervisedProcess
}

describe('runSupervisor', () => {
  it('multiplexes output and returns 0 when every child exits cleanly', async () => {
    const api = new FakeProc()
    const web = new FakeProc()
    const procs = [api, web]
    const cap = captureIo()
    const pending = runSupervisor(cap.io, [spec('api'), spec('web')], {
      spawner: () => asProc(procs.shift() as FakeProc),
    })
    api.stdout?.write('hello\n')
    api.stdout?.end()
    api.emit('exit', 0, null)
    web.emit('exit', 0, null)
    const result = await pending
    expect(result).toEqual({ code: 0, exits: { api: 0, web: 0 } })
    const out = cap.stdout.join('\n')
    expect(out).toMatch(/\[api\s*\] hello/)
    expect(out).toMatch(/spawned \(pid 42\)/)
    expect(out).toMatch(/exited \(0\)/)
  })

  it('tears down siblings when one child fails and reports a signal exit', async () => {
    const a = new FakeProc()
    const b = new FakeProc()
    b.stdout = null
    b.stderr = null
    const procs = [a, b]
    const cap = captureIo()
    const pending = runSupervisor(cap.io, [spec('a'), spec('b')], {
      spawner: () => asProc(procs.shift() as FakeProc),
    })
    a.emit('exit', 2, null)
    expect(b.kill).toHaveBeenCalledWith('SIGTERM')
    b.emit('exit', null, 'SIGTERM')
    const result = await pending
    expect(result.code).toBe(1)
    expect(result.exits).toEqual({ a: 2, b: null })
    expect(cap.stdout.join('\n')).toMatch(/exited \(2\)/)
    expect(cap.stdout.join('\n')).toMatch(/exited \(SIGTERM\)/)
  })

  it('shuts children down on SIGINT and SIGTERM and ignores a throwing kill', async () => {
    const a = new FakeProc()
    a.kill.mockImplementation(() => {
      throw new Error('gone')
    })
    const cap = captureIo()
    const pending = runSupervisor(cap.io, [spec('a')], { spawner: () => asProc(a) })
    process.emit('SIGINT')
    process.emit('SIGTERM')
    expect(a.kill).toHaveBeenCalledTimes(1)
    a.emit('exit', 0, null)
    await pending
    expect(cap.stdout.join('\n')).toMatch(/shutting down/)
  })

  it('removes its signal handlers afterwards', async () => {
    const before = process.listenerCount('SIGINT')
    const a = new FakeProc()
    const pending = runSupervisor(captureIo().io, [spec('a')], { spawner: () => asProc(a) })
    expect(process.listenerCount('SIGINT')).toBe(before + 1)
    a.emit('exit', 0, null)
    await pending
    expect(process.listenerCount('SIGINT')).toBe(before)
  })
})
