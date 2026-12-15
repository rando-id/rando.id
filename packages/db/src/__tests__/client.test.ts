// createDb / createPostgresClient build lazily (no connection until the
// first query), so they run without a database.

import { describe, expect, it } from 'vitest'
import { createDb, createPostgresClient } from '../client'

const URL = 'postgres://u:p@127.0.0.1:5432/none'

describe('client factories', () => {
  it('createDb returns a drizzle instance bound to the schema', () => {
    const db = createDb(URL)
    expect(typeof db.select).toBe('function')
    expect(typeof db.transaction).toBe('function')
  })

  it('createPostgresClient returns a postgres.js client and passes onnotice through', async () => {
    const onnotice = () => {}
    const client = createPostgresClient(URL, { onnotice })
    expect(typeof client.end).toBe('function')
    expect((client.options as { onnotice?: unknown }).onnotice).toBe(onnotice)
    await client.end()
  })

  it('createPostgresClient works with no options', async () => {
    const client = createPostgresClient(URL)
    expect(typeof client.unsafe).toBe('function')
    await client.end()
  })
})
