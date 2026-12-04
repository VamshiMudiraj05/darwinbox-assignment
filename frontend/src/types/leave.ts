import type { LeaveBalanceSummary } from '@/types/auth'

export type LeaveType = 'ANNUAL' | 'SICK' | 'CASUAL' | 'UNPAID'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface LeavePreviewRequest {
  start_date: string
  end_date: string
}

export interface LeavePreviewResponse {
  start_date: string
  end_date: string
  total_calendar_days: number
  working_days: number
  weekend_days: number
  is_valid: boolean
  validation_message: string | null
  available_balance_days: number | null
}

export interface LeaveSubmitRequest {
  start_date: string
  end_date: string
  leave_type: LeaveType
  reason: string
}

export interface LeaveEmployeeSummary {
  id: string
  employee_id: string
  full_name: string
  department: string
  designation: string
}

export interface AuditLogItem {
  id: string
  request_type: string
  request_id: string
  actor_id: string | null
  actor_type: 'USER' | 'SYSTEM'
  actor_name: string | null
  employee_code?: string | null
  employee_name?: string | null
  action: string
  previous_status: string | null
  new_status: string
  reason: string | null
  created_at: string
}

export interface LeaveRequestItem {
  id: string
  employee_id: string
  employee: LeaveEmployeeSummary | null
  start_date: string
  end_date: string
  leave_type: LeaveType
  calculated_working_days: number
  reason: string
  status: RequestStatus
  manager_remarks: string | null
  reviewed_by: string | null
  submitted_at: string
  reviewed_at: string | null
}

export interface LeaveRequestDetail extends LeaveRequestItem {
  employee_balance?: LeaveBalanceSummary | null
  audit_logs: AuditLogItem[]
}
