import { useQuery } from '@tanstack/react-query'

import { apiClient } from '@/lib/api-client'
import type { LoginRequest, LoginResponse, UserProfile, UserRole } from '@/types/auth'

export const currentUserQueryKey = ['auth', 'me'] as const
export const assignedTeamQueryKey = ['users', 'team'] as const

export interface DemoAccountOption {
  code: string
  employeeId: string
  fullName: string
  role: UserRole
  department: string
  designation: string
  email: string
  password: string
  summary: string
}

export const DEMO_ACCOUNTS: readonly DemoAccountOption[] = [
  {
    code: '01',
    employeeId: 'MGR-001',
    fullName: 'Priya Nair',
    role: 'MANAGER',
    department: 'Engineering',
    designation: 'Engineering Manager',
    email: 'priya.nair@policyflow.demo',
    password: 'Password@123',
    summary: 'Reviews assigned team leave & expense requests across 3 departments',
  },
  {
    code: '02',
    employeeId: 'EMP-001',
    fullName: 'Aarav Sharma',
    role: 'EMPLOYEE',
    department: 'Engineering',
    designation: 'Senior Software Engineer',
    email: 'aarav.sharma@policyflow.demo',
    password: 'Password@123',
    summary: '20 days allocated • 15 available • Approved & pending samples',
  },
  {
    code: '03',
    employeeId: 'EMP-002',
    fullName: 'Meera Krishnan',
    role: 'EMPLOYEE',
    department: 'Product',
    designation: 'Product Analyst',
    email: 'meera.krishnan@policyflow.demo',
    password: 'Password@123',
    summary: '18 days allocated • Rejected leave & pending high-value expense',
  },
  {
    code: '04',
    employeeId: 'EMP-003',
    fullName: 'Rohan Verma',
    role: 'EMPLOYEE',
    department: 'Finance',
    designation: 'Financial Operations Specialist',
    email: 'rohan.verma@policyflow.demo',
    password: 'Password@123',
    summary: '15 days allocated • Pending leave & rejected expense claim',
  },
]

export function loginWithCredentials(payload: LoginRequest): Promise<LoginResponse> {
  return apiClient.post<LoginResponse>('/auth/login', payload, { skipAuth: true })
}

export function fetchCurrentUser(): Promise<UserProfile> {
  return apiClient.get<UserProfile>('/auth/me')
}

export function fetchAssignedTeam(): Promise<UserProfile[]> {
  return apiClient.get<UserProfile[]>('/users/team')
}

export function useAssignedTeamQuery(enabled: boolean) {
  return useQuery({
    queryKey: assignedTeamQueryKey,
    queryFn: fetchAssignedTeam,
    enabled,
  })
}
