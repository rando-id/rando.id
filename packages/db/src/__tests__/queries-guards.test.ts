// Defensive branches of the query helpers that a real database cannot reach:
// an insert that returns no row, and a lookup that finds nothing. They run on a
// stub `db`, so they count in the no-database coverage run too.

import { describe, expect, it } from 'vitest'
import type { Db } from '../client'
import { createContactWithLocation, createList, getContactById } from '../queries'

type Stub = { execute: () => Promise<unknown[]>; transaction?: unknown; insert?: unknown }

function insertReturning(rows: unknown[]) {
  return () => ({ values: () => ({ returning: async () => rows }) })
}

const asDb = (stub: unknown): Db => stub as Db

describe('queries guards (stub db)', () => {
  const input = {
    ownerUserId: 'u1',
    location: { lat: 1, lng: 2, name: 'Somewhere' },
  }

  it('createContactWithLocation throws when the location insert returns no row', async () => {
    const tx: Stub = { execute: async () => [], insert: insertReturning([]) }
    const db = asDb({ transaction: async (fn: (tx: Stub) => unknown) => fn(tx) })
    await expect(createContactWithLocation(db, input)).rejects.toThrow(
      'location insert returned no row',
    )
  })

  it('createContactWithLocation throws when the contact insert returns no row', async () => {
    const tx: Stub = { execute: async () => [{ id: 'loc-1' }], insert: insertReturning([]) }
    const db = asDb({ transaction: async (fn: (tx: Stub) => unknown) => fn(tx) })
    await expect(createContactWithLocation(db, input)).rejects.toThrow(
      'contact insert returned no row',
    )
  })

  it('createList throws when the insert returns no row', async () => {
    const db = asDb({ insert: insertReturning([]) })
    await expect(createList(db, 'u1', 'Friends')).rejects.toThrow('list insert returned no row')
  })

  it('getContactById returns null when nothing matches', async () => {
    const db = asDb({ execute: async () => [] })
    expect(await getContactById(db, 'u1', 'c1', null)).toBeNull()
    expect(await getContactById(db, 'u1', 'c1', { lat: 1, lng: 2 })).toBeNull()
  })
})
