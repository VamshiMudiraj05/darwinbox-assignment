import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/lib/api-client'
import type { LeaveBalanceSummary } from '@/types/auth'
import type {
  LeavePreviewRequest,
  LeavePreviewResponse,
  LeaveRequestDetail,
  LeaveRequestItem,
  LeaveSubmitRequest,
} from '@/types/leave'

export const leaveBalanceQueryKey = ['leaves', 'balance'] as const
export const myLeavesQueryKey = ['leaves', 'me'] as const
export const pendingLeavesQueryKey = ['leaves', 'pending'] as const
export const teamLeavesQueryKey = ['leaves', 'team'] as const

export function fetchLeaveBalance(): Promise<LeaveBalanceSummary> {
  return apiClient.get<LeaveBalanceSummary>('/leaves/balance')
}

export function previewLeaveDates(payload: LeavePreviewRequest): Promise<LeavePreviewResponse> {
  return apiClient.post<LeavePreviewResponse>('/leaves/preview', payload)
}

export function submitLeaveRequest(payload: LeaveSubmitRequest): Promise<LeaveRequestItem> {
  return apiClient.post<LeaveRequestItem>('/leaves', payload)
}

export function fetchMyLeaves(): Promise<LeaveRequestItem[]> {
  return apiClient.get<LeaveRequestItem[]>('/leaves/me')
}

export function fetchPendingLeaves(): Promise<LeaveRequestItem[]> {
  return apiClient.get<LeaveRequestItem[]>('/leaves/pending')
}

export function fetchTeamLeaves(employeeId?: string): Promise<LeaveRequestItem[]> {
  return apiClient.get<LeaveRequestItem[]>('/leaves/team', {
    params: employeeId ? { employee_id: employeeId } : undefined,
  })
}

export function fetchLeaveDetail(leaveId: string): Promise<LeaveRequestDetail> {
  return apiClient.get<LeaveRequestDetail>(`/leaves/${leaveId}`)
}

export function approveLeaveRequest(
  leaveId: string,
  managerRemarks?: string,
): Promise<LeaveRequestItem> {
  return apiClient.post<LeaveRequestItem>(`/leaves/${leaveId}/approve`, {
    manager_remarks: managerRemarks?.trim() || null,
  })
}

export function rejectLeaveRequest(
  leaveId: string,
  managerRemarks?: string,
): Promise<LeaveRequestItem> {
  return apiClient.post<LeaveRequestItem>(`/leaves/${leaveId}/reject`, {
    manager_remarks: managerRemarks?.trim() || null,
  })
}

export function useLeaveBalanceQuery() {
  return useQuery({
    queryKey: leaveBalanceQueryKey,
    queryFn: fetchLeaveBalance,
  })
}

export function useLeavePreviewQuery(startDate: string, endDate: string) {
  const enabled = Boolean(startDate && endDate)
  return useQuery({
    queryKey: ['leaves', 'preview', startDate, endDate],
    queryFn: () => previewLeaveDates({ start_date: startDate, end_date: endDate }),
    enabled,
    retry: false,
  })
}

export function useMyLeavesQuery() {
  return useQuery({
    queryKey: myLeavesQueryKey,
    queryFn: fetchMyLeaves,
  })
}

export function usePendingLeavesQuery(enabled: boolean) {
  return useQuery({
    queryKey: pendingLeavesQueryKey,
    queryFn: fetchPendingLeaves,
    enabled,
  })
}

export function useTeamLeavesQuery(enabled: boolean, employeeId?: string) {
  return useQuery({
    queryKey: [...teamLeavesQueryKey, employeeId ?? 'all'],
    queryFn: () => fetchTeamLeaves(employeeId),
    enabled,
  })
}

export function useLeaveDetailQuery(leaveId: string | null) {
  return useQuery({
    queryKey: ['leaves', 'detail', leaveId],
    queryFn: () => fetchLeaveDetail(leaveId!),
    enabled: Boolean(leaveId),
  })
}

export function useSubmitLeaveMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: submitLeaveRequest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leaves'] })
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
  })
}

export function useApproveLeaveMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ leaveId, remarks }: { leaveId: string; remarks?: string }) =>
      approveLeaveRequest(leaveId, remarks),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leaves'] })
      void queryClient.invalidateQueries({ queryKey: ['users', 'team'] })
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      void queryClient.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export function useRejectLeaveMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ leaveId, remarks }: { leaveId: string; remarks?: string }) =>
      rejectLeaveRequest(leaveId, remarks),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leaves'] })
      void queryClient.invalidateQueries({ queryKey: ['users', 'team'] })
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      void queryClient.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}
