import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { doctorCommand } from '../commands/doctor'
import type { Adapters } from '../config'
import type { Check, CheckResult } from '../doctor/types'
import { captureIo } from './helpers'

const result: { value: CheckResult } = { value: { status: 'ok', subject: 'fine' } }
const trackerCalled = vi.fn()
const one = (section: string): Check[] => [
  { section, name: section, run: async () => result.value },
]

vi.mock('../doctor/checks/env', () => ({ envChecks: () => one('Env') }))
vi.mock('../doctor/checks/config', () => ({ configChecks: () => one('Config') }))
vi.mock('../doctor/checks/hooks', () => ({ hooksChecks: () => [] }))
vi.mock('../doctor/checks/local', () => ({ localChecks: () => [] }))
vi.mock('../doctor/checks/brew', () => ({ brewChecks: () => [] }))
vi.mock('../doctor/checks/secrets', () => ({ secretsChecks: () => [] }))
vi.mock('../doctor/checks/terminal', () => ({ terminalChecks: () => [] }))
vi.mock('../doctor/checks/tracker', () => ({
  trackerChecks: () => {
    trackerCalled()
    return one('Tracker')
  },
}))

describe('doctor command', () => {
  const originalExit = process.exitCode
  beforeEach(() => {
    result.value = { status: 'ok', subject: 'fine' }
    trackerCalled.mockReset()
  })
  afterEach(() => {
    process.exitCode = originalExit
  })

  const run = async (args: string[]) => {
    const io = captureIo()
    await doctorCommand({} as Adapters, io.io).parseAsync(['node', 'doctor', ...args])
    return io
  }

  it('runs every check, shows a spinner and prints the report', async () => {
    const io = await run([])
    expect(io.spinners[0]?.text).toBe('Running 3 checks…')
    expect(io.spinners[0]?.events.at(-1)?.type).toBe('stop')
    expect(io.stdout.join('\n')).toMatch(/all checks passed/)
    expect(trackerCalled).toHaveBeenCalled()
    expect(process.exitCode).toBe(originalExit)
  })

  it('--skip-tracker leaves the tracker probe out', async () => {
    const io = await run(['--skip-tracker'])
    expect(trackerCalled).not.toHaveBeenCalled()
    expect(io.spinners[0]?.text).toBe('Running 2 checks…')
  })

  it('sets a non-zero exit code on a failure', async () => {
    result.value = { status: 'fail', subject: 'broken', hint: 'fix it' }
    await run([])
    expect(process.exitCode).toBe(1)
  })

  it('does not fail the run on warnings', async () => {
    result.value = { status: 'warn', subject: 'meh' }
    const io = await run([])
    expect(io.stdout.join('\n')).toMatch(/passed with warnings/)
    expect(process.exitCode).toBe(originalExit)
  })
})
