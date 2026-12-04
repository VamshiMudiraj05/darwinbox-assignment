export type UserRole = 'EMPLOYEE' | 'MANAGER'

export interface LeaveBalanceSummary {
  total_allocated_days: number
  used_days: number
  reserved_pending_days: number
  available_days: number
  updated_at: string
}

export interface UserProfile {
  id: string
  employee_id: string
  full_name: string
  email: string
  role: UserRole
  department: string
  designation: string
  manager_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  leave_balance: LeaveBalanceSummary | null
}

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user: UserProfile
}
