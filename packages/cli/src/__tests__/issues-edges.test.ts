// Edge branches of the `rando issues` command surface that issues.test.ts does
// not reach: values thrown that are not Errors, issues with no assignee or url,
// lifecycle results with no `via`, interactive prompts, and a backfill whose
// commits have a body, a failing create or no repository configured.

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Command } from 'commander'
import type { Adapters } from '../config'
import type { Issue, IssueTrackerProvider } from '../domain/tracker'
import type { GitRunner } from '../git'
import { issuesCommand } from '../commands/issues'
import { captureIo } from './helpers'

const FIELD = '\x1f'
const RECORD = '\x1e'

const ISSUE: Issue = {
  key: '#7',
  id: 'i_7',
  summary: 'A summary',
  status: 'open',
  statusCategory: 'open',
  assignee: null,
  updated: '2026-06-13T00:00:00Z',
}

function provider(overrides: Partial<IssueTrackerProvider> = {}): IssueTrackerProvider {
  return {
    getMyself: vi.fn(async () => ({ id: 'newton', displayName: 'Newton' })),
    searchIssues: vi.fn(async () => [ISSUE]),
    getIssue: vi.fn(async () => ISSUE),
    createIssue: vi.fn(async () => ({ key: '#99' })),
    applyLifecycle: vi.fn(async () => ({ transitioned: true, status: 'closed' })),
    addComment: vi.fn(),
    doctor: vi.fn(async () => ({
      authedAs: 'Newton',
      projectLabel: 'Repo: x',
      statuses: [],
      lifecycle: [{ slot: 'inReview' as const, value: null, resolved: false, note: '(missing)' }],
    })),
    ...overrides,
  } as IssueTrackerProvider
}

function adaptersFor(factory: () => IssueTrackerProvider): Adapters {
  const never = (() => {
    throw new Error('not expected to be called')
  }) as never
  return {
    db: never,
    tunnel: never,
    dns: never,
    deploy: never,
    tracker: factory,
    apiTesting: never,
    postman: never,
    secrets: never,
    gh: never,
    ghAdmin: never,
    vercelCli: never,
  }
}

function gitWithCommits(commits: Array<[string, string, string, string]>): GitRunner {
  const out =
    commits
      .map(([sha, date, subject, body]) => [sha, date, subject, body].join(FIELD))
      .join(RECORD) + RECORD
  return { run: () => out }
}

function branchGit(branch: string): GitRunner {
  return {
    run(args) {
      if (args[0] === 'rev-parse') return branch
      return null
    },
  }
}

function writeConfig(repo: string | undefined): string {
  const dir = mkdtempSync(join(tmpdir(), 'issues-edges-'))
  const path = join(dir, 'rando.config.json')
  writeFileSync(
    path,
    JSON.stringify({
      project: 'rando',
      ...(repo ? { repo } : {}),
      domains: { nonProd: 'rando-id.dev', production: 'rando.id' },
      apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
      tracker: { kind: 'github' },
    }),
  )
  return path
}

let cwdSpy: ReturnType<typeof vi.spyOn> | undefined
beforeEach(() => {
  cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue('/tmp')
})
afterEach(() => {
  cwdSpy?.mockRestore()
})

async function run(
  args: string[],
  adapters: Adapters,
  io: ReturnType<typeof captureIo>,
  git: GitRunner,
) {
  const program = new Command().exitOverride()
  program.addCommand(issuesCommand(adapters, io.io, { git }))
  await program.parseAsync(['node', 'rando', 'issues', ...args])
}

async function withTty<T>(fn: () => Promise<T>): Promise<T> {
  const had = Object.prototype.hasOwnProperty.call(process.stdout, 'isTTY')
  const prev = (process.stdout as { isTTY?: boolean }).isTTY
  Object.defineProperty(process.stdout, 'isTTY', {
    value: true,
    configurable: true,
    writable: true,
  })
  try {
    return await fn()
  } finally {
    if (had) {
      Object.defineProperty(process.stdout, 'isTTY', {
        value: prev,
        configurable: true,
        writable: true,
      })
    } else {
      delete (process.stdout as { isTTY?: boolean }).isTTY
    }
  }
}

describe('issues pick — thrown values that are not Errors', () => {
  it('--check names a thrown string', async () => {
    const adapters = adaptersFor(() => {
      throw 'plain string'
    })
    await expect(
      run(['pick', '--check'], adapters, captureIo(), branchGit('feat')),
    ).rejects.toThrow(/not configured \(plain string\)/)
  })

  it('--from-hook prints a thrown string in the skip notice', async () => {
    const io = captureIo()
    const adapters = adaptersFor(() => {
      throw 'plain string'
    })
    await run(['pick', '--from-hook'], adapters, io, branchGit('feat'))
    expect(io.stderr.join('\n')).toContain('plain string')
  })

  it('uses the default protected branches when the config names none', async () => {
    const path = writeConfig('rando-id/rando.id')
    const git: GitRunner = {
      run(args) {
        if (args[0] === 'rev-parse') return 'feat-x'
        if (args[0] === 'config' && args[1] !== '--replace-all' && args[1] !== '--unset')
          return 'skip'
        return null
      },
    }
    const io = captureIo()
    await run(
      ['pick', '--config', path],
      adaptersFor(() => provider()),
      io,
      git,
    )
    // feat-x is not protected and is cached, so nothing is prompted.
    expect(io.selectCalls).toEqual([])
  })
})

describe('issues list and show — missing fields', () => {
  it('list prints a dash for an unassigned issue', async () => {
    const io = captureIo()
    await run(
      ['list'],
      adaptersFor(() => provider()),
      io,
      branchGit('main'),
    )
    expect(io.stdout.join('\n')).toContain('—')
  })

  it('show omits the url line when the issue has none', async () => {
    const io = captureIo()
    await run(
      ['show', '#7'],
      adaptersFor(() => provider()),
      io,
      branchGit('main'),
    )
    const out = io.stdout.join('\n')
    expect(out).toContain('unassigned')
    expect(out).not.toContain('url:')
  })
})

describe('issues comment — prompts', () => {
  it('asks for the body in an interactive terminal when none is given', async () => {
    const p = provider()
    const io = captureIo({ inputResponses: ['from the prompt'] })
    await withTty(() =>
      run(
        ['comment', '#7'],
        adaptersFor(() => p),
        io,
        branchGit('main'),
      ),
    )
    expect(p.addComment).toHaveBeenCalledWith({ key: '#7', body: 'from the prompt' })
  })
})

describe('issues lifecycle — no via', () => {
  it('prints a transition with no via note', async () => {
    const io = captureIo()
    await run(
      ['lifecycle', '#7', 'done'],
      adaptersFor(() => provider()),
      io,
      branchGit('main'),
    )
    expect(io.stdout.join('\n')).toContain('#7 → closed')
  })

  it('prints "already at" with no via note', async () => {
    const p = provider({
      applyLifecycle: vi.fn(async () => ({ transitioned: false, status: 'closed' })),
    })
    const io = captureIo()
    await run(
      ['lifecycle', '#7', 'done'],
      adaptersFor(() => p),
      io,
      branchGit('main'),
    )
    expect(io.stdout.join('\n')).toContain('already at closed')
  })
})

describe('issues backfill — edges', () => {
  it('dry-run reports a single commit in the singular', async () => {
    const path = writeConfig(undefined)
    const io = captureIo()
    const git = gitWithCommits([['a'.repeat(40), '2026-06-13T00:00:00Z', 'only one', 'the body']])
    await run(
      ['backfill', '--config', path],
      adaptersFor(() => provider()),
      io,
      git,
    )
    expect(io.stdout.join('\n')).toContain('Would create 1 issue across 1 commit:')
  })

  it('--apply passes the body and no commit url when no repo is configured', async () => {
    const p = provider()
    const path = writeConfig(undefined)
    const git = gitWithCommits([['a'.repeat(40), '2026-06-13T00:00:00Z', 'with body', 'the body']])
    await run(
      ['backfill', '--apply', '--config', path],
      adaptersFor(() => p),
      captureIo(),
      git,
    )
    const call = (p.createIssue as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as {
      description: string
    }
    expect(call.description).toContain('the body')
    expect(call.description).not.toContain('https://github.com')
  })

  it('--apply reports a thrown string and a no-via transition', async () => {
    let n = 0
    const p = provider({
      createIssue: vi.fn(async () => {
        if (n++ === 0) throw 'plain failure'
        return { key: '#100' }
      }),
      applyLifecycle: vi.fn(async () => ({ transitioned: false, status: 'closed' })),
    })
    const path = writeConfig('rando-id/rando.id')
    const git = gitWithCommits([
      ['a'.repeat(40), '2026-06-13T00:00:00Z', 'one', ''],
      ['b'.repeat(40), '2026-06-12T00:00:00Z', 'two', ''],
    ])
    const io = captureIo()
    await run(
      ['backfill', '--apply', '--config', path],
      adaptersFor(() => p),
      io,
      git,
    )
    const out = io.stdout.join('\n')
    expect(out).toContain('plain failure')
    expect(out).toContain('no transition')
    expect(out).toContain('(1 failure)')
  })
})

describe('issues doctor — unset lifecycle slots', () => {
  it('renders an unset slot value', async () => {
    const io = captureIo()
    await run(
      ['doctor'],
      adaptersFor(() => provider()),
      io,
      branchGit('main'),
    )
    expect(io.stdout.join('\n')).toContain('(unset)')
  })
})
