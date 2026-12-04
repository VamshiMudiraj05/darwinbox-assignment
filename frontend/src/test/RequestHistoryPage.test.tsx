import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { AuthProvider } from '@/context/AuthContext'
import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { RequestHistoryPage } from '@/pages/RequestHistoryPage'

describe('RequestHistoryPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    queryClient.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('filters unified leave & expense requests and opens detail audit drawer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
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
                leave_balance: null,
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/leaves/me')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'leave-1',
                  employee_id: 'emp-1',
                  employee: null,
                  start_date: '2026-12-14',
                  end_date: '2026-12-15',
                  leave_type: 'CASUAL',
                  calculated_working_days: 2,
                  reason: 'Family wedding',
                  status: 'PENDING',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: '2026-12-03T10:00:00Z',
                  reviewed_at: null,
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/expenses/me')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'exp-1',
                  employee_id: 'emp-1',
                  employee: null,
                  original_description: 'Airport cab INR 850',
                  total_amount_paise: 85000,
                  total_amount_inr: 'INR 850.00',
                  currency: 'INR',
                  status: 'APPROVED',
                  policy_validation_result: { passed: true },
                  approval_method: 'AUTO',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: '2026-12-04T10:00:00Z',
                  reviewed_at: '2026-12-04T10:00:01Z',
                  line_items: [
                    {
                      id: 'li-1',
                      category: 'TRAVEL',
                      expense_date: '2026-12-04',
                      amount_paise: 85000,
                      amount_inr: 'INR 850.00',
                      description: 'Airport cab',
                    },
                  ],
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/expenses/exp-1')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'exp-1',
                employee_id: 'emp-1',
                employee: null,
                original_description: 'Airport cab INR 850',
                total_amount_paise: 85000,
                total_amount_inr: 'INR 850.00',
                currency: 'INR',
                status: 'APPROVED',
                policy_validation_result: { passed: true },
                approval_method: 'AUTO',
                manager_remarks: null,
                reviewed_by: null,
                submitted_at: '2026-12-04T10:00:00Z',
                reviewed_at: '2026-12-04T10:00:01Z',
                line_items: [
                  {
                    id: 'li-1',
                    category: 'TRAVEL',
                    expense_date: '2026-12-04',
                    amount_paise: 85000,
                    amount_inr: 'INR 850.00',
                    description: 'Airport cab',
                  },
                ],
                audit_logs: [
                  {
                    id: 'aud-1',
                    request_type: 'EXPENSE',
                    request_id: 'exp-1',
                    actor_id: null,
                    actor_type: 'SYSTEM',
                    actor_name: 'SYSTEM',
                    action: 'AUTO_APPROVED',
                    previous_status: 'PENDING',
                    new_status: 'APPROVED',
                    reason: 'Within threshold',
                    created_at: '2026-12-04T10:00:01Z',
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response('{}', { status: 200 }))
      }),
    )

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter>
            <RequestHistoryPage />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Airport cab INR 850')).toBeInTheDocument()
    expect(screen.getByText('Family wedding')).toBeInTheDocument()

    // Filter by LEAVE type
    fireEvent.click(screen.getByRole('button', { name: 'LEAVE' }))
    expect(screen.queryByText('Airport cab INR 850')).not.toBeInTheDocument()
    expect(screen.getByText('Family wedding')).toBeInTheDocument()

    // Switch back to ALL and search for cab
    const typeGroup = screen.getByRole('group', { name: 'Filter by type' })
    fireEvent.click(within(typeGroup).getByRole('button', { name: 'ALL' }))
    fireEvent.change(screen.getByLabelText('Search requests'), { target: { value: 'cab' } })
    expect(screen.getByText('Airport cab INR 850')).toBeInTheDocument()

    // Open detail modal and verify audit timeline
    fireEvent.click(screen.getByRole('button', { name: /details/i }))
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Request Details' })).toBeInTheDocument()
    })
    expect(await screen.findByText('AUTO_APPROVED')).toBeInTheDocument()
  })
})
