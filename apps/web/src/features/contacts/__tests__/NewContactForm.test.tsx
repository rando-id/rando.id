import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '@rando/api-client'
import { renderWithTamagui } from '../../../test/render'

const push = vi.fn()
const back = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, back }) }))

type Geo =
  | { status: 'pending' }
  | { status: 'denied'; error: string }
  | { status: 'ready'; lat: number; lng: number }
let geo: Geo = { status: 'pending' }
vi.mock('../use-geolocation', () => ({ useGeolocation: () => geo }))

// MapPicker needs WebGL; the form's behaviour is what is under test here,
// so the picker is replaced by a button that reports a moved pin.
vi.mock('../MapPicker', () => ({
  MapPicker: ({
    lat,
    lng,
    onChange,
  }: {
    lat: number
    lng: number
    onChange: (p: { lat: number; lng: number }) => void
  }) => (
    <button type="button" data-testid="map" onClick={() => onChange({ lat: 10, lng: 20 })}>
      {lat},{lng}
    </button>
  ),
}))

const reverseGeocode = vi.fn()
vi.mock('../geocode', () => ({
  reverseGeocode: (...args: unknown[]) => reverseGeocode(...args),
}))

const mutateAsync = vi.fn()
let pending = false
vi.mock('../hooks', () => ({
  useCreateContact: () => ({ mutateAsync, isPending: pending }),
}))

import { NewContactForm } from '../NewContactForm'

beforeEach(() => {
  push.mockReset()
  back.mockReset()
  mutateAsync.mockReset()
  reverseGeocode.mockReset()
  reverseGeocode.mockResolvedValue(null)
  geo = { status: 'pending' }
  pending = false
})

async function flushGeocode() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700)
  })
}

describe('NewContactForm', () => {
  it('rejects an empty submission without calling the API', async () => {
    const user = userEvent.setup()
    renderWithTamagui(<NewContactForm />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Add at least a first or last name.')).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('asks for a location name once a name is given', async () => {
    const user = userEvent.setup()
    renderWithTamagui(<NewContactForm />)
    await user.type(screen.getByLabelText('First name'), 'Jane')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Give the location a name.')).toBeInTheDocument()
  })

  it('submits trimmed values with the pin and navigates on success', async () => {
    const user = userEvent.setup()
    mutateAsync.mockResolvedValue({ id: 'c1' })
    renderWithTamagui(<NewContactForm />)
    await user.type(screen.getByLabelText('First name'), ' Jane ')
    await user.type(screen.getByLabelText('Where you met them'), 'Park')
    await user.type(screen.getByLabelText('Notes (optional)'), 'coach')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(mutateAsync).toHaveBeenCalledWith({
      firstName: 'Jane',
      lastName: null,
      notes: 'coach',
      location: { lat: 34.0522, lng: -118.2437, name: 'Park' },
    })
    expect(push).toHaveBeenCalledWith('/contacts')
  })

  it('shows an ApiError with its status, and other errors as text', async () => {
    const user = userEvent.setup()
    renderWithTamagui(<NewContactForm />)
    await user.type(screen.getByLabelText('Last name'), 'Doe')
    await user.type(screen.getByLabelText('Where you met them'), 'Park')
    mutateAsync.mockRejectedValueOnce(new ApiError(500, '/v1/contacts', 'nope'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/^API 500: API 500/)).toBeInTheDocument()
    mutateAsync.mockRejectedValueOnce('plain')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('plain')).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it('Cancel goes back and Save shows a busy label while submitting', async () => {
    const user = userEvent.setup()
    pending = true
    renderWithTamagui(<NewContactForm />)
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeInTheDocument()
    pending = false
    renderWithTamagui(<NewContactForm />)
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[1]!)
    expect(back).toHaveBeenCalled()
  })

  it('moves the pin from the map and fills the name from reverse geocoding', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      reverseGeocode.mockResolvedValue({ displayName: 'Cafe', fullAddress: 'Cafe, LA' })
      renderWithTamagui(<NewContactForm />)
      await user.click(screen.getByTestId('map'))
      await flushGeocode()
      expect(reverseGeocode).toHaveBeenLastCalledWith(10, 20, expect.any(AbortSignal))
      expect(screen.getByLabelText('Where you met them')).toHaveValue('Cafe')
      expect(screen.getByText('10.00000, 20.00000')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not overwrite a name the user typed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      reverseGeocode.mockResolvedValue({ displayName: 'Cafe', fullAddress: 'x' })
      renderWithTamagui(<NewContactForm />)
      await user.type(screen.getByLabelText('Where you met them'), 'Mine')
      await user.click(screen.getByTestId('map'))
      await flushGeocode()
      expect(screen.getByLabelText('Where you met them')).toHaveValue('Mine')
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses the device location when ready and offers a button to return to it', async () => {
    const user = userEvent.setup()
    geo = { status: 'ready', lat: 1.5, lng: 2.5 }
    renderWithTamagui(<NewContactForm />)
    expect(screen.getByText('1.50000, 2.50000')).toBeInTheDocument()
    await user.click(screen.getByTestId('map'))
    expect(screen.getByText('10.00000, 20.00000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(screen.getByText('1.50000, 2.50000')).toBeInTheDocument()
  })

  it('says so when location permission is denied', () => {
    geo = { status: 'denied', error: 'no' }
    renderWithTamagui(<NewContactForm />)
    expect(screen.getByText('Location permission denied')).toBeInTheDocument()
  })

  it('shows a hint while the place lookup is in flight', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let release: (v: null) => void = () => {}
      reverseGeocode.mockReturnValue(new Promise<null>((r) => (release = r)))
      renderWithTamagui(<NewContactForm />)
      await flushGeocode()
      expect(screen.getByText('finding nearest place…')).toBeInTheDocument()
      await act(async () => release(null))
      expect(screen.queryByText('finding nearest place…')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
