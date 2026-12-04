import type { AuditLogItem, LeaveEmployeeSummary, RequestStatus } from '@/types/leave'

export type ExpenseCategory = 'FOOD' | 'TRAVEL'
export type ApprovalMethod = 'PENDING' | 'AUTO' | 'MANAGER'

export interface ExtractedLineItemPreview {
  category: ExpenseCategory
  expense_date: string
  amount_inr: string
  amount_paise: number
}

export interface ExpenseExtractResponse {
  items: ExtractedLineItemPreview[]
  warnings: string[]
  clarification_required: boolean
  extractor_used: string
  total_amount_paise: number
  total_amount_inr: string
  policy_preview_valid: boolean
  policy_preview_message: string | null
  expected_approval_path: 'AUTO' | 'MANAGER' | null
}

export interface ConfirmedExpenseItemInput {
  category: ExpenseCategory
  expense_date: string
  amount: string
  description?: string | null
}

export interface ExpenseSubmitRequest {
  original_description: string
  items: ConfirmedExpenseItemInput[]
}

export interface ExpenseLineItem {
  id: string
  category: ExpenseCategory
  expense_date: string
  amount_paise: number
  amount_inr: string
  description: string | null
}

export interface ExpenseClaimItem {
  id: string
  employee_id: string
  employee: LeaveEmployeeSummary | null
  original_description: string
  total_amount_paise: number
  total_amount_inr: string
  currency: string
  status: RequestStatus
  policy_validation_result: Record<string, unknown> | null
  approval_method: ApprovalMethod
  manager_remarks: string | null
  reviewed_by: string | null
  submitted_at: string
  reviewed_at: string | null
  line_items: ExpenseLineItem[]
}

export interface ExpenseClaimDetail extends ExpenseClaimItem {
  audit_logs: AuditLogItem[]
}
