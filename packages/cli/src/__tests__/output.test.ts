import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emit, table } from '../output'
import type { IoColors } from '../output'

const confirm = vi.fn()
const input = vi.fn()
const select = vi.fn()
vi.mock('@inquirer/prompts', () => ({
  confirm: (o: unknown) => confirm(o),
  input: (o: unknown) => input(o),
  select: (o: unknown) => select(o),
}))

const oraInstance = {
  succeed: vi.fn(),
  fail: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  stop: vi.fn(),
  text: '',
}
const oraFactory = vi.fn((_opts: unknown) => ({ start: () => oraInstance }))
vi.mock('ora', () => ({ default: (o: unknown) => oraFactory(o) }))

const plain: IoColors = {
  success: (s) => `+${s}`,
  error: (s) => s,
  warn: (s) => s,
  hint: (s) => `~${s}`,
  bold: (s) => s,
  resource: (s) => `*${s}`,
}

describe('table', () => {
  it('pads columns and draws a header rule', () => {
    const out = table([
      { id: '1', name: 'alpha' },
      { id: '22', name: 'b' },
    ])
    expect(out.split('\n')).toEqual(['id  name ', '--  -----', '1   alpha', '22  b    '])
  })

  it('colors the header and rule when colors are given', () => {
    const out = table([{ a: 'x' }], plain)
    expect(out.split('\n')).toEqual(['*a', '~-', 'x'])
  })

  it('handles empty input and missing cells', () => {
    expect(table([])).toBe('(no results)')
    expect(table([], plain)).toBe('~(no results)')
    expect(table([{ a: '1', b: '2' }, { a: '3' } as Record<string, string>])).toMatch(/3\s*$/m)
  })
})

describe('emit', () => {
  const io = (lines: string[]) => ({ stdout: (l: string) => lines.push(l) }) as never

  it('prints JSON or the rendering', () => {
    const lines: string[] = []
    emit(io(lines), true, { a: 1 }, () => 'human')
    emit(io(lines), false, { a: 1 }, () => 'human')
    expect(lines).toEqual(['{\n  "a": 1\n}', 'human'])
  })
})

describe('defaultIo', () => {
  const savedEnv = { ...process.env }
  beforeEach(() => {
    vi.resetModules()
    for (const m of [confirm, input, select, oraFactory]) m.mockReset()
    for (const m of [
      oraInstance.succeed,
      oraInstance.fail,
      oraInstance.info,
      oraInstance.warn,
      oraInstance.stop,
    ])
      m.mockReset()
    oraFactory.mockImplementation(() => ({ start: () => oraInstance }))
  })
  afterEach(() => {
    process.env = { ...savedEnv }
  })

  async function load(env: Record<string, string | undefined>) {
    for (const k of ['NO_COLOR', 'FORCE_COLOR', 'npm_lifecycle_event', 'TERM', 'CI'])
      delete process.env[k]
    for (const [k, v] of Object.entries(env)) if (v !== undefined) process.env[k] = v
    return (await import('../output')).defaultIo
  }

  it('writes lines to stdout and stderr', async () => {
    const io = await load({ NO_COLOR: '1' })
    const out = vi.spyOn(process.stdout, 'write').mockReturnValue(true)
    const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    io.stdout('o')
    io.stderr('e')
    expect(out).toHaveBeenCalledWith('o\n')
    expect(err).toHaveBeenCalledWith('e\n')
    out.mockRestore()
    err.mockRestore()
  })

  it('NO_COLOR gives plain text and a disabled spinner', async () => {
    const io = await load({ NO_COLOR: '1' })
    expect(io.colors.success('x')).toBe('x')
    io.spinner('go')
    expect(oraFactory).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'go', isEnabled: false }),
    )
  })

  it('FORCE_COLOR colors output and enables the spinner', async () => {
    const io = await load({ FORCE_COLOR: '1' })
    for (const k of ['success', 'error', 'warn', 'hint', 'bold', 'resource'] as const) {
      expect(io.colors[k]('x')).toContain('x')
    }
    expect(io.colors.success('x')).not.toBe('x')
    io.spinner('go')
    expect(oraFactory).toHaveBeenCalledWith(expect.objectContaining({ isEnabled: true }))
  })

  it('treats an npm script with a usable TERM as interactive, but not in CI or with TERM=dumb', async () => {
    let io = await load({ npm_lifecycle_event: 'dev', TERM: 'xterm' })
    io.spinner('a')
    expect(oraFactory).toHaveBeenLastCalledWith(expect.objectContaining({ isEnabled: true }))
    vi.resetModules()
    io = await load({ npm_lifecycle_event: 'dev', TERM: 'xterm', CI: 'true' })
    io.spinner('b')
    expect(oraFactory).toHaveBeenLastCalledWith(expect.objectContaining({ isEnabled: false }))
    vi.resetModules()
    io = await load({ npm_lifecycle_event: 'dev', TERM: 'dumb' })
    io.spinner('c')
    expect(oraFactory).toHaveBeenLastCalledWith(expect.objectContaining({ isEnabled: false }))
  })

  it('delegates spinner calls to ora', async () => {
    const io = await load({ NO_COLOR: '1' })
    const sp = io.spinner('go')
    sp.succeed('a')
    sp.fail('b')
    sp.info('c')
    sp.warn('d')
    sp.stop()
    sp.setText('e')
    expect(oraInstance.succeed).toHaveBeenCalledWith('a')
    expect(oraInstance.fail).toHaveBeenCalledWith('b')
    expect(oraInstance.info).toHaveBeenCalledWith('c')
    expect(oraInstance.warn).toHaveBeenCalledWith('d')
    expect(oraInstance.stop).toHaveBeenCalled()
    expect(oraInstance.text).toBe('e')
  })

  it('maps prompts onto inquirer', async () => {
    const io = await load({ NO_COLOR: '1' })
    confirm.mockResolvedValue(true)
    input.mockResolvedValue('typed')
    select.mockResolvedValue('v')
    expect(await io.confirm('sure?')).toBe(true)
    expect(confirm).toHaveBeenCalledWith({ message: 'sure?', default: false })
    expect(await io.input('name', { default: 'd' })).toBe('typed')
    expect(input).toHaveBeenCalledWith({ message: 'name', default: 'd' })
    expect(await io.input('bare')).toBe('typed')
    expect(await io.select('pick', [{ name: 'N', value: 'v', description: 'D' }])).toBe('v')
    expect(select).toHaveBeenCalledWith({
      message: 'pick',
      choices: [{ name: 'N', value: 'v', description: 'D' }],
    })
  })
})
