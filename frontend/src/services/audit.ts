import { useQuery } from '@tanstack/react-query'

import { apiClient } from '@/lib/api-client'
import type { AuditLogItem, RequestStatus } from '@/types/leave'

export interface AuditTrailFilters {
  requestType?: 'ALL' | 'LEAVE' | 'EXPENSE'
  status?: 'ALL' | RequestStatus
  dateFrom?: string
  dateTo?: string
}

export function fetchManagerAuditTrail(
  filters: AuditTrailFilters = {},
): Promise<AuditLogItem[]> {
  return apiClient.get<AuditLogItem[]>('/audit', {
    params: {
      request_type:
        filters.requestType && filters.requestType !== 'ALL' ? filters.requestType : undefined,
      status: filters.status && filters.status !== 'ALL' ? filters.status : undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
    },
  })
}

export function useManagerAuditQuery(enabled: boolean, filters: AuditTrailFilters = {}) {
  return useQuery({
    queryKey: [
      'audit',
      'manager',
      filters.requestType ?? 'ALL',
      filters.status ?? 'ALL',
      filters.dateFrom ?? '',
      filters.dateTo ?? '',
    ],
    queryFn: () => fetchManagerAuditTrail(filters),
    enabled,
  })
}
