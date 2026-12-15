import { describe, expect, it } from 'vitest'
import * as barrel from '../index'
import { SYNC_SCHEMA_VERSION } from '../schema'

describe('@rando/sync', () => {
  it('exposes the client schema version as a positive integer', () => {
    expect(Number.isInteger(SYNC_SCHEMA_VERSION)).toBe(true)
    expect(SYNC_SCHEMA_VERSION).toBeGreaterThan(0)
  })

  it('re-exports the schema from the package entry', () => {
    expect(barrel.SYNC_SCHEMA_VERSION).toBe(SYNC_SCHEMA_VERSION)
  })
})
