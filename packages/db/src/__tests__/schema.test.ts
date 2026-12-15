// Table definitions carry lazy callbacks (`references(() => ...)` and the
// extra-config callback for composite keys and indexes) that drizzle only runs
// when something asks for the table's config. This reads every table's config,
// so the callbacks run and the keys they declare are asserted, with no database.

import { getTableName, is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import * as schema from '../schema'

const tables: PgTable[] = []
for (const value of Object.values(schema) as unknown[]) {
  if (is(value, PgTable)) tables.push(value)
}

describe('schema table configs', () => {
  it('finds every table the schema exports', () => {
    const names = tables.map((table) => getTableName(table)).sort()
    expect(names).toEqual(
      [
        'contact_addresses',
        'contact_emails',
        'contact_pets',
        'contact_phones',
        'contact_socials',
        'contacts',
        'interactions',
        'list_children',
        'list_locations',
        'list_members',
        'lists',
        'location_aliases',
        'locations',
        'user_theme_prefs',
        'users',
      ].sort(),
    )
  })

  it('resolves every foreign key to a table the schema declares', () => {
    const known = new Set(tables.map((table) => getTableName(table)))
    for (const table of tables) {
      for (const fk of getTableConfig(table).foreignKeys) {
        const ref = fk.reference()
        expect(known.has(getTableName(ref.foreignTable))).toBe(true)
        expect(ref.columns.length).toBe(ref.foreignColumns.length)
      }
    }
  })

  it('declares composite primary keys on the list join tables', () => {
    const pkColumns = (table: PgTable): string[] =>
      getTableConfig(table).primaryKeys.flatMap((pk) => pk.columns.map((column) => column.name))
    expect(pkColumns(schema.listLocations)).toEqual(['list_id', 'location_id'])
    expect(pkColumns(schema.listChildren)).toEqual(['parent_list_id', 'child_list_id'])
    expect(pkColumns(schema.listMembers)).toEqual(['list_id', 'contact_id'])
  })

  it('declares the gist index on locations.geo', () => {
    const names = getTableConfig(schema.locations).indexes.map((index) => index.config.name)
    expect(names).toContain('locations_geo_gist')
  })
})
