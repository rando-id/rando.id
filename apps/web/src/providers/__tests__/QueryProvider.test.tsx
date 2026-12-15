import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useQueryClient } from '@tanstack/react-query'
import { QueryProvider } from '../QueryProvider'

function Probe() {
  const { queries, mutations } = useQueryClient().getDefaultOptions()
  return <output>{JSON.stringify({ queries, mutations })}</output>
}

describe('QueryProvider', () => {
  it('renders its children inside a client with the app defaults', () => {
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    )
    expect(JSON.parse(screen.getByRole('status').textContent ?? '{}')).toEqual({
      queries: { staleTime: 30_000, gcTime: 300_000, refetchOnWindowFocus: false, retry: 1 },
      mutations: { retry: 0 },
    })
  })

  it('keeps one client across re-renders', () => {
    const seen: unknown[] = []
    function Grab() {
      seen.push(useQueryClient())
      return null
    }
    const tree = (
      <QueryProvider>
        <Grab />
      </QueryProvider>
    )
    const { rerender } = render(tree)
    rerender(tree)
    expect(new Set(seen).size).toBe(1)
  })
})
