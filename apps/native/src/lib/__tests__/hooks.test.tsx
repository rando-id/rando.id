import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = { id: 'fake-client' }
const listContacts = vi.fn()
const getContact = vi.fn()
const createContact = vi.fn()
const updateContact = vi.fn()
vi.mock('@rando/api-client', () => ({
  listContacts: (...a: unknown[]) => listContacts(...a),
  getContact: (...a: unknown[]) => getContact(...a),
  createContact: (...a: unknown[]) => createContact(...a),
  updateContact: (...a: unknown[]) => updateContact(...a),
}))
vi.mock('../client-api', () => ({ useApiClient: () => api }))

import { contactKeys, useContact, useContacts, useCreateContact, useUpdateContact } from '../hooks'

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 0 } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe('contactKeys', () => {
  it('builds stable keys with null placeholders', () => {
    expect(contactKeys.all).toEqual(['contacts'])
    expect(contactKeys.list()).toEqual(['contacts', 'list', null, null])
    expect(contactKeys.list({ lat: 1, lng: 2 }, { q: 'x' })).toEqual([
      'contacts',
      'list',
      { lat: 1, lng: 2 },
      { q: 'x' },
    ])
    expect(contactKeys.detail('c1')).toEqual(['contacts', 'detail', 'c1', null])
    expect(contactKeys.detail('c1', { lat: 1, lng: 2 })).toEqual([
      'contacts',
      'detail',
      'c1',
      { lat: 1, lng: 2 },
    ])
  })
})

describe('query hooks', () => {
  beforeEach(() => {
    for (const m of [listContacts, getContact, createContact, updateContact]) m.mockReset()
  })

  it('useContacts merges the location and filter into the list call', async () => {
    listContacts.mockResolvedValue([{ id: 'c1' }])
    const { wrapper } = setup()
    const { result } = renderHook(
      () => useContacts({ lat: 1, lng: 2 }, { favorites: true, sort: 'distance' }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ id: 'c1' }])
    expect(listContacts).toHaveBeenCalledWith(api, {
      lat: 1,
      lng: 2,
      favorites: true,
      sort: 'distance',
    })
  })

  it('useContacts works with no location or filter', async () => {
    listContacts.mockResolvedValue([])
    const { wrapper } = setup()
    const { result } = renderHook(() => useContacts(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listContacts).toHaveBeenCalledWith(api, {})
  })

  it('useContact fetches one contact, and stays idle without an id', async () => {
    getContact.mockResolvedValue({ id: 'c1' })
    const { wrapper } = setup()
    const { result } = renderHook(() => useContact('c1', { lat: 1, lng: 2 }), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(getContact).toHaveBeenCalledWith(api, 'c1', { lat: 1, lng: 2 })
    getContact.mockClear()
    const idle = renderHook(() => useContact(''), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')
    expect(getContact).not.toHaveBeenCalled()
  })
})

describe('mutation hooks', () => {
  beforeEach(() => {
    createContact.mockReset()
    updateContact.mockReset()
  })

  it('useCreateContact posts the input and invalidates every contacts query', async () => {
    createContact.mockResolvedValue({ id: 'new' })
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useCreateContact(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ firstName: 'Ada' } as never)
    })
    expect(createContact).toHaveBeenCalledWith(api, { firstName: 'Ada' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['contacts'] })
  })

  it('useUpdateContact patches, caches the result as the detail and invalidates lists', async () => {
    const updated = { id: 'c1', firstName: 'Grace' }
    updateContact.mockResolvedValue(updated)
    const { client, wrapper } = setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const near = { lat: 1, lng: 2 }
    const { result } = renderHook(() => useUpdateContact('c1', near), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ firstName: 'Grace' } as never)
    })
    expect(updateContact).toHaveBeenCalledWith(api, 'c1', { firstName: 'Grace' }, near)
    expect(client.getQueryData(contactKeys.detail('c1', near))).toEqual(updated)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['contacts', 'list'] })
  })
})
