import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const requestForegroundPermissionsAsync = vi.fn()
const getCurrentPositionAsync = vi.fn()
vi.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => requestForegroundPermissionsAsync(),
  getCurrentPositionAsync: (o: unknown) => getCurrentPositionAsync(o),
  Accuracy: { Balanced: 3 },
}))

import { useGeolocation } from '../use-geolocation'

describe('useGeolocation', () => {
  beforeEach(() => {
    requestForegroundPermissionsAsync.mockReset()
    getCurrentPositionAsync.mockReset()
  })

  it('starts pending, then reports the position once permission is granted', async () => {
    requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' })
    getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 40.7, longitude: -74 } })
    const { result } = renderHook(() => useGeolocation())
    expect(result.current).toEqual({ status: 'pending' })
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', lat: 40.7, lng: -74 }))
    expect(getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3 })
  })

  it('reports denied when permission is refused', async () => {
    requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' })
    const { result } = renderHook(() => useGeolocation())
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'denied', error: 'Permission not granted' }),
    )
    expect(getCurrentPositionAsync).not.toHaveBeenCalled()
  })

  it('reports an Error message, or stringifies a non-Error', async () => {
    requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' })
    getCurrentPositionAsync.mockRejectedValueOnce(new Error('gps off'))
    const a = renderHook(() => useGeolocation())
    await waitFor(() => expect(a.result.current).toEqual({ status: 'denied', error: 'gps off' }))
    getCurrentPositionAsync.mockRejectedValueOnce('weird')
    const b = renderHook(() => useGeolocation())
    await waitFor(() => expect(b.result.current).toEqual({ status: 'denied', error: 'weird' }))
  })

  it('ignores results that arrive after unmount', async () => {
    let grant: (v: { status: string }) => void = () => {}
    requestForegroundPermissionsAsync.mockReturnValue(new Promise((r) => (grant = r)))
    const { unmount } = renderHook(() => useGeolocation())
    unmount()
    grant({ status: 'granted' })
    await Promise.resolve()
    await Promise.resolve()
    expect(getCurrentPositionAsync).not.toHaveBeenCalled()
  })

  it('ignores a position that arrives after unmount', async () => {
    requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' })
    let resolvePos: (v: unknown) => void = () => {}
    getCurrentPositionAsync.mockReturnValue(new Promise((r) => (resolvePos = r)))
    const { result, unmount } = renderHook(() => useGeolocation())
    await waitFor(() => expect(getCurrentPositionAsync).toHaveBeenCalled())
    unmount()
    resolvePos({ coords: { latitude: 1, longitude: 2 } })
    await Promise.resolve()
    expect(result.current).toEqual({ status: 'pending' })
  })

  it('ignores an error that arrives after unmount', async () => {
    let fail: (e: unknown) => void = () => {}
    requestForegroundPermissionsAsync.mockReturnValue(new Promise((_, rej) => (fail = rej)))
    const { result, unmount } = renderHook(() => useGeolocation())
    unmount()
    fail(new Error('late'))
    await Promise.resolve()
    await Promise.resolve()
    expect(result.current).toEqual({ status: 'pending' })
  })
})
