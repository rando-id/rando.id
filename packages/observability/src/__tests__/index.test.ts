import { describe, expect, it } from 'vitest'
import { ANALYTICS_EVENTS, type AnalyticsEvent } from '../index'

describe('ANALYTICS_EVENTS', () => {
  it('has no duplicate names', () => {
    expect(new Set(ANALYTICS_EVENTS).size).toBe(ANALYTICS_EVENTS.length)
  })

  it('uses lower snake_case names so analytics queries stay predictable', () => {
    for (const name of ANALYTICS_EVENTS) {
      expect(name).toMatch(/^[a-z]+(_[a-z]+)+$/)
    }
  })

  it('keeps the events the apps already emit', () => {
    const required: AnalyticsEvent[] = [
      'contact_created',
      'contact_updated',
      'contact_deleted',
      'list_created',
      'list_deleted',
    ]
    expect(ANALYTICS_EVENTS).toEqual(expect.arrayContaining(required))
  })
})
