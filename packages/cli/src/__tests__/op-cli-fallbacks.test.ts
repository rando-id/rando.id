// Fallback and error branches of the 1Password CLI adapter: identity
// candidates, empty stderr messages, an `op` that fails to start and output
// that arrives as undefined. The main suite (op-cli.test.ts) covers the
// argument shapes; this one covers what the adapter says when `op` misbehaves.

import { describe, expect, it, vi } from 'vitest'
import type { spawnSync as spawnSyncType, SpawnSyncReturns } from 'node:child_process'
import { OpCliProvider } from '../adapters/op-cli'

type Spawned = Partial<SpawnSyncReturns<string>>

function provider(...results: Spawned[]): OpCliProvider {
  const queue = [...results]
  const spawn = vi.fn(() => queue.shift() ?? { status: 0, stdout: '', stderr: '' })
  return new OpCliProvider({ spawn: spawn as unknown as typeof spawnSyncType })
}

const okOut = (stdout: string): Spawned => ({ status: 0, stdout, stderr: '' })
const failed = (stderr = '', status = 1): Spawned => ({ status, stdout: '', stderr })

describe('OpCliProvider fallbacks', () => {
  describe('whoami', () => {
    it.each([
      ['email', '{"url":"u","email":"e@x"}', 'e@x'],
      ['user_uuid', '{"url":"u","user_uuid":"uu"}', 'uu'],
      ['account_uuid', '{"url":"u","account_uuid":"au"}', 'au'],
      ['nothing', '{}', '<unknown>'],
    ])('falls through to %s', async (_label, stdout, account) => {
      const me = await provider(okOut(stdout)).whoami()
      expect(me.account).toBe(account)
    })

    it('reports an unknown url when the output has none', async () => {
      const me = await provider(okOut('{"email":"e@x"}')).whoami()
      expect(me.url).toBe('<unknown>')
    })

    it('uses a default message when op prints nothing to stderr', async () => {
      await expect(provider(failed('')).whoami()).rejects.toThrow('not signed in to op CLI')
    })
  })

  describe('listAccounts', () => {
    it('wraps a spawn error', async () => {
      const p = provider({ error: new Error('ENOENT op'), status: null })
      await expect(p.listAccounts()).rejects.toThrow('ENOENT op')
    })

    it('uses the stderr text on a non-zero exit', async () => {
      await expect(provider(failed('boom')).listAccounts()).rejects.toThrow('boom')
    })

    it('uses a default message on a non-zero exit with no stderr', async () => {
      await expect(provider({ status: 1 }).listAccounts()).rejects.toThrow('op account list failed')
    })

    it('returns an empty list when op prints nothing', async () => {
      expect(await provider({ status: 0 }).listAccounts()).toEqual([])
    })

    it('fills missing fields with empty strings', async () => {
      const list = await provider(
        okOut('[{"url":"u"},{"account_uuid":"a","user_uuid":"b","email":"e"}]'),
      ).listAccounts()
      expect(list).toEqual([
        { accountUuid: '', userUuid: '', url: 'u', email: '' },
        { accountUuid: 'a', userUuid: 'b', url: '', email: 'e' },
      ])
    })
  })

  describe('read', () => {
    it('names the reference when op prints nothing to stderr', async () => {
      await expect(provider(failed('')).read('op://v/i/f')).rejects.toThrow(
        'op read op://v/i/f failed',
      )
    })
  })

  describe('readEnvironment', () => {
    it('skips comments, blank lines and lines without an equals sign', async () => {
      const env = await provider(okOut('# comment\n\nNOEQ\nA=1\nB=x=y')).readEnvironment('env1')
      expect(env).toEqual({ A: '1', B: 'x=y' })
    })

    it('uses the stderr text, or names the environment, on failure', async () => {
      await expect(provider(failed('denied')).readEnvironment('env1')).rejects.toThrow('denied')
      await expect(provider(failed('')).readEnvironment('env1')).rejects.toThrow(
        'op environment read env1 failed',
      )
    })
  })

  describe('write', () => {
    const input = { vault: 'v', item: 'i', field: 'f', value: 'x' }

    it('names the item when an edit fails with no stderr', async () => {
      await expect(provider(okOut('{}'), failed('')).write(input)).rejects.toThrow(
        'op item edit i failed',
      )
    })

    it('uses the stderr text when an edit fails', async () => {
      await expect(provider(okOut('{}'), failed('locked')).write(input)).rejects.toThrow('locked')
    })

    it('names the item when a create fails with no stderr', async () => {
      await expect(provider(failed('missing'), failed('')).write(input)).rejects.toThrow(
        'op item create i failed',
      )
    })

    it('uses the stderr text when a create fails', async () => {
      await expect(provider(failed('missing'), failed('quota')).write(input)).rejects.toThrow(
        'quota',
      )
    })
  })

  describe('run', () => {
    it('reports an op that fails to start as a failure with its message', async () => {
      const p = provider({ error: new Error('spawn op ENOENT'), status: null })
      await expect(p.read('op://v/i/f')).rejects.toThrow('spawn op ENOENT')
    })

    it('treats missing stdout and stderr as empty', async () => {
      expect(await provider({ status: 0 }).read('op://v/i/f')).toBe('')
    })
  })
})
