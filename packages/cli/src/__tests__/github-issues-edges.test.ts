// Edge branches of the GitHub Issues adapter: search filters, users with no
// name or email, the in-review label, lifecycle moves that strip other status
// labels or keep an existing one, doctor with both labels defined, a malformed
// issue key and responses with no body.

import { describe, expect, it } from 'vitest'
import { GitHubIssuesProvider } from '../adapters/github-issues'
import { stubFetch } from './helpers'

function adapter(stub: ReturnType<typeof stubFetch>) {
  return new GitHubIssuesProvider({
    token: 't',
    repo: 'rando-id/rando',
    labels: { inProgress: 'status:in-progress', inReview: 'status:in-review' },
    fetch: stub.fetch,
    baseUrl: 'https://api.github.test',
  })
}

const RAW = {
  id: 1001,
  number: 7,
  title: 'Add search',
  state: 'open' as const,
  labels: [] as Array<{ name: string }>,
  assignee: null as { login: string; name?: string | null; email?: string | null } | null,
  updated_at: '2026-06-13T00:00:00Z',
  html_url: 'https://github.com/rando-id/rando/issues/7',
}

describe('GitHubIssuesProvider edges', () => {
  it('getMyself falls back to the login and omits a missing email', async () => {
    const stub = stubFetch([{ body: { login: 'octo', name: null, email: null } }])
    expect(await adapter(stub).getMyself()).toEqual({ id: 'octo', displayName: 'octo' })
  })

  it('searchIssues asks for every state and passes an explicit assignee', async () => {
    const stub = stubFetch([{ body: [] }])
    await adapter(stub).searchIssues({ openOnly: false, assignee: 'octo' })
    const url = stub.calls[0]?.url ?? ''
    expect(url).toContain('state=all')
    expect(url).toContain('assignee=octo')
  })

  it('mapIssue surfaces an in-review label and an assignee', async () => {
    const stub = stubFetch([
      {
        body: {
          ...RAW,
          labels: [{ name: 'status:in-review' }],
          assignee: { login: 'octo', name: 'Octo', email: 'o@x.com' },
        },
      },
    ])
    const issue = await adapter(stub).getIssue('#7')
    expect(issue.statusCategory).toBe('in-review')
    expect(issue.assignee).toEqual({ id: 'octo', displayName: 'Octo', emailAddress: 'o@x.com' })
  })

  it('applyLifecycle inReview strips other status labels and keeps the target when present', async () => {
    const stub = stubFetch([
      { body: { ...RAW, labels: [{ name: 'status:in-review' }, { name: 'status:in-progress' }] } },
      { body: {} }, // DELETE the other label
    ])
    const result = await adapter(stub).applyLifecycle({ key: '#7', slot: 'inReview' })
    expect(result.transitioned).toBe(true)
    expect(stub.calls.some((c) => c.method === 'DELETE')).toBe(true)
    // The target label was already there, so it is not added again.
    expect(stub.calls.some((c) => c.method === 'POST' && c.url.endsWith('/labels'))).toBe(false)
  })

  it('applyLifecycle inReview adds the label to an open issue with no status label', async () => {
    const stub = stubFetch([{ body: RAW }, { body: {} }])
    const result = await adapter(stub).applyLifecycle({ key: '#7', slot: 'inReview' })
    expect(result.status).toBe('open + status:in-review')
    expect(stub.calls.some((c) => c.method === 'POST' && c.url.endsWith('/labels'))).toBe(true)
  })

  it('doctor reports both labels as defined and falls back to the login with no email', async () => {
    const stub = stubFetch([
      { body: { login: 'octo', name: 'Octo' } },
      { body: { full_name: 'rando-id/rando' } },
      { body: [{ name: 'status:in-progress' }, { name: 'status:in-review' }] },
    ])
    const report = await adapter(stub).doctor()
    expect(report.authedAs).toBe('Octo (octo)')
    expect(report.lifecycle.filter((l) => l.resolved).length).toBeGreaterThanOrEqual(2)
    expect(report.lifecycle.every((l) => !l.note.includes('not defined'))).toBe(true)
  })

  it('rejects a key that is not a number', async () => {
    await expect(adapter(stubFetch([])).getIssue('abc')).rejects.toThrow(/Invalid GitHub issue key/)
  })

  it('returns undefined for a 204 and for an empty 200 body', async () => {
    const responses = [new Response(null, { status: 204 }), new Response('', { status: 200 })]
    const gh = new GitHubIssuesProvider({
      token: 't',
      repo: 'rando-id/rando',
      labels: { inProgress: 'status:in-progress', inReview: 'status:in-review' },
      fetch: (async () => responses.shift() as Response) as unknown as typeof fetch,
      baseUrl: 'https://api.github.test',
    })
    await expect(gh.addComment({ key: '#7', body: 'x' })).resolves.toBeUndefined()
    await expect(gh.addComment({ key: '#7', body: 'y' })).resolves.toBeUndefined()
  })
})
