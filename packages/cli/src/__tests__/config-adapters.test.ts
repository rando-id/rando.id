import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAdapters } from '../config'
import { MissingConfigError } from '../domain/errors'
import { GhCliProvider } from '../adapters/gh-cli'
import { GhRestProvider } from '../adapters/gh-rest'
import { GitHubIssuesProvider } from '../adapters/github-issues'
import { OpCliProvider } from '../adapters/op-cli'
import { PostmanRestProvider } from '../adapters/postman'
import { VercelCliAdapter } from '../adapters/vercel-cli'

const env = (e: Record<string, string>) => e as NodeJS.ProcessEnv

describe('createAdapters (config-driven getters)', () => {
  let dir: string
  let cwdSpy: ReturnType<typeof vi.spyOn>

  function writeConfig(extra: Record<string, unknown> = {}, name = 'rando.config.json') {
    writeFileSync(
      join(dir, name),
      JSON.stringify({
        project: 'rando',
        repo: 'rando-id/rando',
        domains: { nonProd: 'a.dev', production: 'a.id' },
        apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
        ...extra,
      }),
    )
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'rando-config-adapters-'))
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(dir)
  })
  afterEach(() => {
    cwdSpy.mockRestore()
    rmSync(dir, { recursive: true, force: true })
  })

  describe('tracker', () => {
    it('builds a GitHub issues provider from config and GITHUB_TOKEN', () => {
      writeConfig({ tracker: { kind: 'github', github: { labels: { bug: 'bug' } } } })
      expect(createAdapters(env({ GITHUB_TOKEN: 't' })).tracker()).toBeInstanceOf(
        GitHubIssuesProvider,
      )
    })

    it('honours a custom config path', () => {
      writeConfig({ tracker: { kind: 'github', github: {} } }, 'other.json')
      expect(
        createAdapters(env({ GITHUB_TOKEN: 't' })).tracker({ configPath: 'other.json' }),
      ).toBeInstanceOf(GitHubIssuesProvider)
    })

    it('throws when the config declares no tracker', () => {
      writeConfig()
      expect(() => createAdapters(env({ GITHUB_TOKEN: 't' })).tracker()).toThrowError(
        MissingConfigError,
      )
    })

    it('throws when GITHUB_TOKEN is missing', () => {
      writeConfig({ tracker: { kind: 'github', github: {} } })
      expect(() => createAdapters(env({})).tracker()).toThrowError(MissingConfigError)
    })

    it('rejects a tracker kind the schema does not know', () => {
      // The schema only allows github today, so an unknown kind is a config error.
      writeFileSync(
        join(dir, 'rando.config.json'),
        JSON.stringify({
          project: 'rando',
          repo: 'rando-id/rando',
          domains: { nonProd: 'a.dev', production: 'a.id' },
          apps: [{ name: 'api', rootDirectory: 'apps/api', port: 4000 }],
          tracker: { kind: 'jira' },
        }),
      )
      expect(() => createAdapters(env({ GITHUB_TOKEN: 't' })).tracker()).toThrow(/invalid/i)
    })
  })

  describe('apiTesting / postman', () => {
    it('defaults to postman when the config has no testing block', () => {
      writeConfig()
      const a = createAdapters(env({ POSTMAN_API_KEY: 'k' }))
      expect(a.apiTesting()).toBeInstanceOf(PostmanRestProvider)
      expect(a.postman()).toBeInstanceOf(PostmanRestProvider)
    })

    it('defaults to postman when the config file is unreadable', () => {
      const a = createAdapters(env({ POSTMAN_API_KEY: 'k' }))
      expect(a.apiTesting()).toBeInstanceOf(PostmanRestProvider)
      expect(a.postman({ configPath: 'missing.json' })).toBeInstanceOf(PostmanRestProvider)
    })

    it('reads testing.api.kind from config', () => {
      writeConfig({ testing: { api: { kind: 'postman', workspaceId: 'w' } } })
      expect(createAdapters(env({ POSTMAN_API_KEY: 'k' })).postman()).toBeInstanceOf(
        PostmanRestProvider,
      )
    })

    it('throws MissingConfigError without POSTMAN_API_KEY', () => {
      writeConfig()
      const a = createAdapters(env({}))
      expect(() => a.apiTesting()).toThrowError(MissingConfigError)
      expect(() => a.postman()).toThrowError(MissingConfigError)
    })
  })

  it('secrets: passes the configured 1Password account, tolerates a missing config', () => {
    writeConfig({
      secrets: {
        kind: '1password',
        account: 'ACC',
        field: 'credential',
        environments: { local: 'v' },
      },
    })
    expect(createAdapters(env({})).secrets()).toBeInstanceOf(OpCliProvider)
    rmSync(join(dir, 'rando.config.json'))
    expect(createAdapters(env({})).secrets()).toBeInstanceOf(OpCliProvider)
  })

  it('gh, ghAdmin and vercelCli build their adapters', () => {
    const a = createAdapters(env({ VERCEL_TOKEN: 't', VERCEL_TEAM_ID: 'team' }))
    expect(a.gh()).toBeInstanceOf(GhCliProvider)
    expect(a.ghAdmin({ token: 'pat' })).toBeInstanceOf(GhRestProvider)
    expect(a.vercelCli()).toBeInstanceOf(VercelCliAdapter)
    expect(createAdapters(env({})).vercelCli()).toBeInstanceOf(VercelCliAdapter)
  })
})
