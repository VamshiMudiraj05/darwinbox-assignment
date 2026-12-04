import type { ExpenseClaimItem } from '@/types/expense'
import type { LeaveRequestItem, RequestStatus } from '@/types/leave'

export type UnifiedRequestType = 'LEAVE' | 'EXPENSE'

export interface UnifiedRequestRow {
  id: string
  type: UnifiedRequestType
  title: string
  subtitle: string
  amountOrDays: string
  status: RequestStatus
  approvalMethod: string
  submittedAt: string
  reviewedAt: string | null
  managerRemarks: string | null
  employeeId: string
  employeeCode: string | null
  employeeName: string | null
  department: string | null
  searchableText: string
}

export function buildUnifiedRequestRows(
  leaves: LeaveRequestItem[] = [],
  expenses: ExpenseClaimItem[] = [],
): UnifiedRequestRow[] {
  const leaveRows: UnifiedRequestRow[] = leaves.map((leave) => ({
    id: leave.id,
    type: 'LEAVE',
    title: `${leave.leave_type} Leave (${leave.start_date} → ${leave.end_date})`,
    subtitle: leave.reason,
    amountOrDays: `${leave.calculated_working_days} working day${leave.calculated_working_days === 1 ? '' : 's'}`,
    status: leave.status,
    approvalMethod: 'MANAGER',
    submittedAt: leave.submitted_at,
    reviewedAt: leave.reviewed_at,
    managerRemarks: leave.manager_remarks,
    employeeId: leave.employee_id,
    employeeCode: leave.employee?.employee_id ?? null,
    employeeName: leave.employee?.full_name ?? null,
    department: leave.employee?.department ?? null,
    searchableText: [
      leave.id,
      'leave',
      leave.leave_type,
      leave.start_date,
      leave.end_date,
      leave.reason,
      leave.status,
      leave.manager_remarks ?? '',
      leave.employee?.full_name ?? '',
      leave.employee?.employee_id ?? '',
      leave.employee?.department ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }))

  const expenseRows: UnifiedRequestRow[] = expenses.map((claim) => {
    const categories = Array.from(new Set(claim.line_items.map((i) => i.category))).join(', ')
    return {
      id: claim.id,
      type: 'EXPENSE',
      title: categories ? `${categories} Expense Claim` : 'Expense Claim',
      subtitle: claim.original_description,
      amountOrDays: claim.total_amount_inr,
      status: claim.status,
      approvalMethod: claim.approval_method,
      submittedAt: claim.submitted_at,
      reviewedAt: claim.reviewed_at,
      managerRemarks: claim.manager_remarks,
      employeeId: claim.employee_id,
      employeeCode: claim.employee?.employee_id ?? null,
      employeeName: claim.employee?.full_name ?? null,
      department: claim.employee?.department ?? null,
      searchableText: [
        claim.id,
        'expense',
        claim.original_description,
        claim.total_amount_inr,
        claim.status,
        claim.approval_method,
        claim.manager_remarks ?? '',
        claim.employee?.full_name ?? '',
        claim.employee?.employee_id ?? '',
        claim.employee?.department ?? '',
        ...claim.line_items.map((i) => `${i.category} ${i.expense_date} ${i.amount_inr}`),
      ]
        .join(' ')
        .toLowerCase(),
    }
  })

  return [...leaveRows, ...expenseRows].sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  )
}
