import { useQuery } from '@tanstack/react-query'

import { apiClient } from '@/lib/api-client'
import type { HealthCheckResponse } from '@/types/api'

export const healthQueryKey = ['system', 'health'] as const

export function fetchHealthStatus(): Promise<HealthCheckResponse> {
  return apiClient.get<HealthCheckResponse>('/health')
}

export function useHealthQuery() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: fetchHealthStatus,
    retry: false,
  })
}
