import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/lib/api-client'
import type {
  ExpenseClaimDetail,
  ExpenseClaimItem,
  ExpenseExtractResponse,
  ExpenseSubmitRequest,
} from '@/types/expense'

export const myExpensesQueryKey = ['expenses', 'me'] as const
export const pendingExpensesQueryKey = ['expenses', 'pending'] as const
export const teamExpensesQueryKey = ['expenses', 'team'] as const

export function extractExpensePreview(description: string): Promise<ExpenseExtractResponse> {
  return apiClient.post<ExpenseExtractResponse>('/expenses/extract', { description })
}

export function submitExpenseClaim(payload: ExpenseSubmitRequest): Promise<ExpenseClaimItem> {
  return apiClient.post<ExpenseClaimItem>('/expenses', payload)
}

export function fetchMyExpenses(): Promise<ExpenseClaimItem[]> {
  return apiClient.get<ExpenseClaimItem[]>('/expenses/me')
}

export function fetchPendingExpenses(): Promise<ExpenseClaimItem[]> {
  return apiClient.get<ExpenseClaimItem[]>('/expenses/pending')
}

export function fetchTeamExpenses(employeeId?: string): Promise<ExpenseClaimItem[]> {
  return apiClient.get<ExpenseClaimItem[]>('/expenses/team', {
    params: employeeId ? { employee_id: employeeId } : undefined,
  })
}

export function fetchExpenseDetail(claimId: string): Promise<ExpenseClaimDetail> {
  return apiClient.get<ExpenseClaimDetail>(`/expenses/${claimId}`)
}

export function approveExpenseClaim(
  claimId: string,
  managerRemarks?: string,
): Promise<ExpenseClaimItem> {
  return apiClient.post<ExpenseClaimItem>(`/expenses/${claimId}/approve`, {
    manager_remarks: managerRemarks?.trim() || null,
  })
}

export function rejectExpenseClaim(
  claimId: string,
  managerRemarks?: string,
): Promise<ExpenseClaimItem> {
  return apiClient.post<ExpenseClaimItem>(`/expenses/${claimId}/reject`, {
    manager_remarks: managerRemarks?.trim() || null,
  })
}

export function useMyExpensesQuery() {
  return useQuery({
    queryKey: myExpensesQueryKey,
    queryFn: fetchMyExpenses,
  })
}

export function usePendingExpensesQuery(enabled: boolean) {
  return useQuery({
    queryKey: pendingExpensesQueryKey,
    queryFn: fetchPendingExpenses,
    enabled,
  })
}

export function useTeamExpensesQuery(enabled: boolean, employeeId?: string) {
  return useQuery({
    queryKey: [...teamExpensesQueryKey, employeeId ?? 'all'],
    queryFn: () => fetchTeamExpenses(employeeId),
    enabled,
  })
}

export function useExpenseDetailQuery(claimId: string | null) {
  return useQuery({
    queryKey: ['expenses', 'detail', claimId],
    queryFn: () => fetchExpenseDetail(claimId!),
    enabled: Boolean(claimId),
  })
}

export function useExtractExpenseMutation() {
  return useMutation({
    mutationFn: extractExpensePreview,
  })
}

export function useSubmitExpenseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: submitExpenseClaim,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expenses'] })
      void queryClient.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export function useApproveExpenseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ claimId, remarks }: { claimId: string; remarks?: string }) =>
      approveExpenseClaim(claimId, remarks),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expenses'] })
      void queryClient.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export function useRejectExpenseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ claimId, remarks }: { claimId: string; remarks?: string }) =>
      rejectExpenseClaim(claimId, remarks),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expenses'] })
      void queryClient.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}
