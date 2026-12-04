import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'

import { App } from '@/App'
import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'

describe('PolicyFlow application shell and auth routing', () => {
  beforeEach(() => {
    clearAccessToken()
    queryClient.clear()
    window.history.pushState({}, '', '/')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
    document.documentElement.classList.remove('dark')
  })

  it('redirects unauthenticated users to login page and supports theme toggle', async () => {
    render(<App />)

    expect(await screen.findByText('Sign in to PolicyFlow')).toBeInTheDocument()
    expect(screen.getByText('Quick Demo Account Selector')).toBeInTheDocument()

    const toggleButton = screen.getByLabelText('Toggle dark mode')
    fireEvent.click(toggleButton)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('renders authenticated employee overview with real backend metrics', async () => {
    setAccessToken('valid-test-token')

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
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                leave_balance: {
                  total_allocated_days: 20,
                  used_days: 3,
                  reserved_pending_days: 2,
                  available_days: 15,
                  updated_at: new Date().toISOString(),
                },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/leaves/balance')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                total_allocated_days: 20,
                used_days: 3,
                reserved_pending_days: 2,
                available_days: 15,
                updated_at: new Date().toISOString(),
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
                  reason: 'Personal errands',
                  status: 'PENDING',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: new Date().toISOString(),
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
                  original_description: 'Airport cab and lunch',
                  total_amount_paise: 125000,
                  total_amount_inr: 'INR 1,250.00',
                  currency: 'INR',
                  status: 'APPROVED',
                  policy_validation_result: { passed: true },
                  approval_method: 'AUTO',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: new Date().toISOString(),
                  reviewed_at: new Date().toISOString(),
                  line_items: [],
                },
              ]),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: 'healthy',
              service: 'PolicyFlow API',
              version: '0.1.0',
              environment: 'test',
              database: 'connected',
              timestamp: new Date().toISOString(),
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        )
      }),
    )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Aarav Sharma')).toBeInTheDocument()
    })
    expect(await screen.findByText('15d')).toBeInTheDocument()
    expect((await screen.findAllByText('INR 1,250.00')).length).toBeGreaterThan(0)
    expect(screen.getByText('Recent Requests')).toBeInTheDocument()
  })
})
