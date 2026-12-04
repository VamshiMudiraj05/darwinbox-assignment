import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { AuthProvider } from '@/context/AuthContext'
import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { ApprovalsPage } from '@/pages/ApprovalsPage'
import { AuditTrailPage } from '@/pages/AuditTrailPage'
import { TeamPage } from '@/pages/TeamPage'

const MANAGER_USER = {
  id: 'mgr-1',
  employee_id: 'MGR-001',
  full_name: 'Priya Nair',
  email: 'priya.nair@policyflow.demo',
  role: 'MANAGER',
  department: 'Engineering',
  designation: 'Engineering Manager',
  manager_id: null,
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  leave_balance: null,
}

function renderWithManagerAuth(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('Manager Workspace', () => {
  beforeEach(() => {
    setAccessToken('manager-jwt-token')
    queryClient.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('filters Approval Inbox, opens detail modal, requires rejection reason, and approves with confirmation', async () => {
    let pendingLeaves = [
      {
        id: 'leave-p1',
        employee_id: 'emp-1',
        employee: {
          id: 'emp-1',
          employee_id: 'EMP-001',
          full_name: 'Aarav Sharma',
          department: 'Engineering',
          designation: 'Senior Software Engineer',
        },
        start_date: '2026-12-14',
        end_date: '2026-12-15',
        leave_type: 'CASUAL',
        calculated_working_days: 2,
        reason: 'Personal errands',
        status: 'PENDING',
        manager_remarks: null,
        reviewed_by: null,
        submitted_at: '2026-12-02T10:00:00Z',
        reviewed_at: null,
      },
    ]

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(
            new Response(JSON.stringify(MANAGER_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/leaves/pending')) {
          return Promise.resolve(
            new Response(JSON.stringify(pendingLeaves), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/expenses/pending')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'exp-p1',
                  employee_id: 'emp-2',
                  employee: {
                    id: 'emp-2',
                    employee_id: 'EMP-002',
                    full_name: 'Meera Krishnan',
                    department: 'Product',
                    designation: 'Product Analyst',
                  },
                  original_description: 'Train INR 2,400 and dinner INR 800',
                  total_amount_paise: 320000,
                  total_amount_inr: 'INR 3,200.00',
                  currency: 'INR',
                  status: 'PENDING',
                  policy_validation_result: { reason: 'Within daily caps; > INR 1,500' },
                  approval_method: 'PENDING',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: '2026-12-03T10:00:00Z',
                  reviewed_at: null,
                  line_items: [],
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/leaves/leave-p1')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                ...pendingLeaves[0],
                status: pendingLeaves.length === 0 ? 'APPROVED' : 'PENDING',
                employee_balance: {
                  total_allocated_days: 20,
                  used_days: 3,
                  reserved_pending_days: 2,
                  available_days: 15,
                  updated_at: '2026-12-02T10:00:00Z',
                },
                audit_logs: [
                  {
                    id: 'aud-1',
                    request_type: 'LEAVE',
                    request_id: 'leave-p1',
                    actor_id: 'emp-1',
                    actor_type: 'USER',
                    actor_name: 'Aarav Sharma',
                    action: 'SUBMITTED',
                    previous_status: null,
                    new_status: 'PENDING',
                    reason: 'Leave submitted',
                    created_at: '2026-12-02T10:00:00Z',
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/leaves/leave-p1/approve') && init?.method === 'POST') {
          pendingLeaves = []
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'leave-p1',
                status: 'APPROVED',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response('[]', { status: 200 }))
      }),
    )

    renderWithManagerAuth(<ApprovalsPage />)

    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument()
    expect(screen.getByText('Meera Krishnan')).toBeInTheDocument()

    // Filter via Leave Requests tab
    fireEvent.click(screen.getByRole('tab', { name: /leave requests/i }))
    expect(screen.queryByText('Meera Krishnan')).not.toBeInTheDocument()
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument()

    // Open detail modal
    fireEvent.click(screen.getByRole('button', { name: /inspect & decide/i }))
    expect(await screen.findByText('Request Summary & Audit')).toBeInTheDocument()
    expect(await screen.findByText('15d')).toBeInTheDocument()

    // Reject without reason shows inline validation error
    fireEvent.click(screen.getByRole('button', { name: /^reject$/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirm rejection/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/rejection reason is required/i)

    // Cancel and approve with confirmation
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirm approval/i }))

    await waitFor(() => {
      expect(
        screen.getByText(/leave request approved and employee balance updated/i),
      ).toBeInTheDocument()
    })
  })

  it('renders TeamPage and AuditTrailPage with SYSTEM vs USER actor distinction', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(
            new Response(JSON.stringify(MANAGER_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/users/team')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'emp-1',
                  employee_id: 'EMP-001',
                  full_name: 'Aarav Sharma',
                  email: 'aarav.sharma@policyflow.demo',
                  role: 'EMPLOYEE',
                  department: 'Engineering',
                  designation: 'Senior Software Engineer',
                  manager_id: 'mgr-1',
                  is_active: true,
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-01T00:00:00Z',
                  leave_balance: {
                    total_allocated_days: 20,
                    used_days: 3,
                    reserved_pending_days: 2,
                    available_days: 15,
                    updated_at: '2026-12-01T00:00:00Z',
                  },
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.includes('/audit')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'aud-sys',
                  request_type: 'EXPENSE',
                  request_id: 'exp-1',
                  actor_id: null,
                  actor_type: 'SYSTEM',
                  actor_name: 'SYSTEM',
                  employee_code: 'EMP-001',
                  employee_name: 'Aarav Sharma',
                  action: 'AUTO_APPROVED',
                  previous_status: 'PENDING',
                  new_status: 'APPROVED',
                  reason: 'Auto-approved <= INR 1,500.00',
                  created_at: '2026-12-04T10:00:00Z',
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(
          new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }),
        )
      }),
    )

    const { unmount } = renderWithManagerAuth(<TeamPage />)
    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument()
    expect(screen.getByText('15d')).toBeInTheDocument()
    unmount()

    renderWithManagerAuth(<AuditTrailPage />)
    expect(await screen.findByText('AUTO_APPROVED')).toBeInTheDocument()
    expect(screen.getByText('SYSTEM')).toBeInTheDocument()
  })
})
