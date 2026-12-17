import { useAuth } from '@clerk/clerk-expo'
import { type ApiClient, createApiClient } from '@rando/api-client'
import { useMemo } from 'react'

const BASE_URL =
	(process.env.EXPO_PUBLIC_RANDO_API_URL as string | undefined) ?? 'http://localhost:4000'

export function useApiClient(): ApiClient {
	const { getToken } = useAuth()
	return useMemo(
		() => createApiClient({ baseUrl: BASE_URL, getToken: () => getToken() }),
		[getToken],
	)
}
