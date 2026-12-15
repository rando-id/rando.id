import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '@rando/api-client'
import { renderWithTamagui } from '../../../test/render'

type Q<T> = { data?: T; isLoading: boolean; error: Error | null }
let listsQ: Q<unknown[]> = { data: [], isLoading: false, error: null }
let favQ: Q<unknown[]> = { data: [], isLoading: false, error: null }
const create = vi.fn()
let pending = false
vi.mock('../../contacts/hooks', () => ({
  useLists: () => listsQ,
  useFavorites: () => favQ,
  useCreateList: () => ({ mutateAsync: create, isPending: pending }),
}))

import { ListsIndex } from '../ListsIndex'

beforeEach(() => {
  create.mockReset()
  pending = false
  listsQ = { data: [], isLoading: false, error: null }
  favQ = { data: [], isLoading: false, error: null }
})

describe('ListsIndex', () => {
  it('shows empty state and favorites count with plural handling', () => {
    favQ = { data: [{}], isLoading: false, error: null }
    const { unmount } = renderWithTamagui(<ListsIndex />)
    expect(screen.getByText('No lists yet — create one below.')).toBeInTheDocument()
    expect(screen.getByText('1 contact')).toBeInTheDocument()
    unmount()
    favQ = { data: [{}, {}], isLoading: false, error: null }
    renderWithTamagui(<ListsIndex />)
    expect(screen.getByText('2 contacts')).toBeInTheDocument()
  })

  it('shows loading for favorites and for lists', () => {
    favQ = { isLoading: true, error: null }
    listsQ = { isLoading: true, error: null }
    renderWithTamagui(<ListsIndex />)
    expect(screen.getAllByText('Loading…')).toHaveLength(2)
  })

  it('shows a lists error', () => {
    listsQ = { isLoading: false, error: new Error('bad') }
    renderWithTamagui(<ListsIndex />)
    expect(screen.getByText(/Couldn't load lists: bad/)).toBeInTheDocument()
  })

  it('renders each list as a link with its member count', () => {
    listsQ = {
      data: [
        { id: 'a', name: 'Alpha', memberCount: 1 },
        { id: 'b', name: 'Beta', memberCount: 3 },
      ],
      isLoading: false,
      error: null,
    }
    renderWithTamagui(<ListsIndex />)
    expect(screen.getByText('Alpha').closest('a')).toHaveAttribute('href', '/lists/a')
    expect(screen.getByText('1 contact', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('3 contacts')).toBeInTheDocument()
  })

  it('requires a name, then creates and clears the field', async () => {
    const user = userEvent.setup()
    create.mockResolvedValue({})
    renderWithTamagui(<ListsIndex />)
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(screen.getByText('Give the list a name.')).toBeInTheDocument()
    const input = screen.getByPlaceholderText('e.g. School pickup')
    await user.type(input, ' Team ')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(create).toHaveBeenCalledWith({ name: 'Team' })
    expect(input).toHaveValue('')
  })

  it('reports create failures, ApiError or otherwise', async () => {
    const user = userEvent.setup()
    renderWithTamagui(<ListsIndex />)
    await user.type(screen.getByPlaceholderText('e.g. School pickup'), 'x')
    create.mockRejectedValueOnce(new ApiError(409, '/p', 'dup'))
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByText(/^API 409:/)).toBeInTheDocument()
    create.mockRejectedValueOnce('weird')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByText('weird')).toBeInTheDocument()
  })

  it('shows a busy label while creating', () => {
    pending = true
    renderWithTamagui(<ListsIndex />)
    expect(screen.getByRole('button', { name: 'Creating…' })).toBeInTheDocument()
  })
})
