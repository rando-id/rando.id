import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithTamagui } from '../../../test/render'

const replace = vi.fn()
let search = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(search),
}))

type Geo =
  | { status: 'pending' }
  | { status: 'unsupported' }
  | { status: 'ready'; lat: number; lng: number }
let geo: Geo = { status: 'ready', lat: 1, lng: 2 }
vi.mock('../use-geolocation', () => ({ useGeolocation: () => geo }))

type Result = { data?: unknown[]; isLoading: boolean; error: Error | null }
let result: Result = { data: [], isLoading: false, error: null }
const useContacts = vi.fn((..._args: unknown[]) => result)
vi.mock('../hooks', () => ({ useContacts: (...args: unknown[]) => useContacts(...args) }))

import { ContactsList } from '../ContactsList'

const contact = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  firstName: 'Jane',
  lastName: 'Doe',
  favorite: false,
  location: { name: 'Wilson Park', meters: 120 },
  ...over,
})

beforeEach(() => {
  replace.mockReset()
  useContacts.mockClear()
  search = ''
  geo = { status: 'ready', lat: 1, lng: 2 }
  result = { data: [], isLoading: false, error: null }
})

describe('ContactsList', () => {
  it('shows loading while geolocation is pending and queries without a position', () => {
    geo = { status: 'pending' }
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(useContacts).toHaveBeenCalledWith(undefined, undefined)
  })

  it('shows loading while the query loads', () => {
    result = { isLoading: true, error: null }
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText('Loading…')).toBeInTheDocument()
  })

  it('shows the error message', () => {
    result = { data: [], isLoading: false, error: new Error('boom') }
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText(/Couldn't load contacts: boom/)).toBeInTheDocument()
  })

  it('shows the empty state, and a query-specific one when searching', () => {
    const { unmount } = renderWithTamagui(<ContactsList />)
    expect(screen.getByText(/No contacts yet/)).toBeInTheDocument()
    unmount()
    search = 'q=zed'
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText('No contacts match "zed".')).toBeInTheDocument()
  })

  it('renders rows with favorite star, location and distance', () => {
    result = {
      data: [contact(), contact({ id: 'c2', firstName: 'Al', favorite: true, location: null })],
      isLoading: false,
      error: null,
    }
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText('Wilson Park')).toBeInTheDocument()
    expect(screen.getByText('No location yet')).toBeInTheDocument()
    expect(screen.getByText(/★/)).toBeInTheDocument()
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/contacts/c1')).toBe(
      true,
    )
  })

  it('notes that location is unavailable when geolocation is not ready', () => {
    geo = { status: 'unsupported' }
    renderWithTamagui(<ContactsList />)
    expect(screen.getByText(/Location unavailable/)).toBeInTheDocument()
  })

  it('passes a valid sort and query from the URL into the filter', () => {
    search = 'q=%20jan%20&sort=last_name'
    renderWithTamagui(<ContactsList />)
    expect(useContacts).toHaveBeenLastCalledWith(
      { lat: 1, lng: 2 },
      { q: 'jan', sort: 'last_name' },
    )
  })

  it('ignores an unknown sort value', () => {
    search = 'sort=bogus'
    renderWithTamagui(<ContactsList />)
    expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, undefined)
  })

  it('debounces typing into the URL and drops q when cleared', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderWithTamagui(<ContactsList />)
      await user.type(screen.getByLabelText('Search contacts'), 'ab')
      expect(replace).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300)
      })
      expect(replace).toHaveBeenLastCalledWith('?q=ab')
    } finally {
      vi.useRealTimers()
    }
  })

  it('removes q from the URL when the input is emptied', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      search = 'q=ab'
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderWithTamagui(<ContactsList />)
      await user.clear(screen.getByLabelText('Search contacts'))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300)
      })
      expect(replace).toHaveBeenLastCalledWith('?')
    } finally {
      vi.useRealTimers()
    }
  })
})
