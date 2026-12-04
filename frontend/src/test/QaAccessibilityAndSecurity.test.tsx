import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'

import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AuthProvider } from '@/context/AuthContext'
import { normalizeApiBaseUrl } from '@/config/env'
import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { ApprovalsPage } from '@/pages/ApprovalsPage'
import { AuditTrailPage } from '@/pages/AuditTrailPage'
import { CompanyPoliciesPage } from '@/pages/CompanyPoliciesPage'
import { ExpensesPage } from '@/pages/ExpensesPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { TeamPage } from '@/pages/TeamPage'

const EMPLOYEE_USER = {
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
    total_allocated_days: 18,
    used_days: 2,
    reserved_pending_days: 1,
    available_days: 15,
    updated_at: '2026-12-01T00:00:00Z',
  },
}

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

function renderRoutes(initialEntries: string[]) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <Routes>
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />
            <Route path="/policies" element={<CompanyPoliciesPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/approvals" element={<ApprovalsPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/audit" element={<AuditTrailPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('QA Frontend Accessibility, Route Guards & Security', () => {
  beforeEach(() => {
    queryClient.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('blocks direct employee navigation to manager routes without console or API errors', async () => {
    setAccessToken('emp-jwt')
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchSpy = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify(EMPLOYEE_USER), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      throw new Error(`Unexpected unauthorized manager API request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchSpy)

    for (const path of ['/approvals', '/team', '/audit']) {
      const { unmount } = renderRoutes([path])
      expect(await screen.findByText(/Manager Role Required/i)).toBeInTheDocument()
      unmount()
    }

    expect(consoleErrSpy).not.toHaveBeenCalled()
  })

  it('renders NotFoundPage for broken routes and CompanyPoliciesPage limits', async () => {
    setAccessToken('emp-jwt')
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(EMPLOYEE_USER), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
      ),
    )

    const { unmount } = renderRoutes(['/nonexistent-broken-route'])
    expect(await screen.findByText(/Page Not Found/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Return to Dashboard/i })).toBeInTheDocument()
    unmount()

    renderRoutes(['/policies'])
    expect(await screen.findByText(/Company Leave & Expense Policies/i)).toBeInTheDocument()
    expect(screen.getByText(/INR 800\.00 \/ day/i)).toBeInTheDocument()
    expect(screen.getByText(/INR 2,500\.00 \/ day/i)).toBeInTheDocument()
    expect(screen.getByText(/up to and including/i)).toBeInTheDocument()
    expect(screen.getAllByText(/INR 1,500\.00/i).length).toBeGreaterThanOrEqual(1)
  })

  it('provides accessible keyboard buttons for Manager Pending Queue and escapes XSS in text', async () => {
    setAccessToken('mgr-jwt')
    const xssReason = `<script>window.__xss=1</script> Urgent family leave`

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(
            new Response(JSON.stringify(MANAGER_USER), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/leaves/pending')) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: 'leave-xss-1',
                  employee_id: 'emp-1',
                  employee: {
                    id: 'emp-1',
                    employee_id: 'EMP-001',
                    full_name: 'Aarav Sharma',
                    department: 'Engineering',
                    designation: 'Senior Software Engineer',
                  },
                  start_date: '2027-08-02',
                  end_date: '2027-08-03',
                  leave_type: 'CASUAL',
                  calculated_working_days: 2,
                  reason: xssReason,
                  status: 'PENDING',
                  manager_remarks: null,
                  reviewed_by: null,
                  submitted_at: '2026-12-03T10:00:00Z',
                  reviewed_at: null,
                },
              ]),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/leaves/leave-xss-1')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'leave-xss-1',
                employee_id: 'emp-1',
                employee: {
                  id: 'emp-1',
                  employee_id: 'EMP-001',
                  full_name: 'Aarav Sharma',
                  department: 'Engineering',
                  designation: 'Senior Software Engineer',
                },
                start_date: '2027-08-02',
                end_date: '2027-08-03',
                leave_type: 'CASUAL',
                calculated_working_days: 2,
                reason: xssReason,
                status: 'PENDING',
                manager_remarks: null,
                reviewed_by: null,
                submitted_at: '2026-12-03T10:00:00Z',
                reviewed_at: null,
                employee_balance: EMPLOYEE_USER.leave_balance,
                audit_logs: [],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/expenses/pending') || url.includes('/team') || url.includes('/audit')) {
          return Promise.resolve(
            new Response(JSON.stringify([]), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        }
        return Promise.resolve(new Response('{}', { status: 200 }))
      }),
    )

    renderRoutes(['/'])
    const queueButton = await screen.findByRole('button', { name: /Aarav Sharma/i })
    expect(queueButton).toBeInTheDocument()

    // Ensure XSS payload is escaped as literal text, never injected as a <script> tag
    expect(document.querySelector('script')).toBeNull()

    // Keyboard/click activation opens detail dialog; Escape closes it
    fireEvent.click(queueButton)
    expect(await screen.findByRole('dialog', { name: /Request Details/i })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Request Details/i })).not.toBeInTheDocument()
    })
  })

  it('re-evaluates expense policy banner accurately when employee edits an over-cap item', async () => {
    setAccessToken('emp-jwt')
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/auth/me')) {
          return Promise.resolve(
            new Response(JSON.stringify(EMPLOYEE_USER), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/expenses/me')) {
          return Promise.resolve(
            new Response(JSON.stringify([]), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        }
        if (url.endsWith('/expenses/extract')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                items: [
                  {
                    category: 'FOOD',
                    expense_date: '2026-12-03',
                    amount_inr: '900.00',
                    amount_paise: 90000,
                  },
                ],
                warnings: [],
                clarification_required: false,
                extractor_used: 'deterministic_fallback',
                total_amount_paise: 90000,
                total_amount_inr: 'INR 900.00',
                policy_preview_valid: false,
                policy_preview_message: 'FOOD daily cap exceeded',
                expected_approval_path: null,
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response('{}', { status: 200 }))
      }),
    )

    renderRoutes(['/expenses'])
    const input = await screen.findByLabelText(/Plain-English Description/i)
    fireEvent.change(input, { target: { value: 'Spent Rs 900 on lunch yesterday' } })
    fireEvent.click(screen.getByRole('button', { name: /Extract Expense Details/i }))

    expect(await screen.findByText(/exceeds the daily cap of INR 800\.00/i)).toBeInTheDocument()

    // Edit amount down to 700.00 via labeled input; stale failure banner clears cleanly
    const amountField = screen.getByLabelText(/^INR$/i)
    fireEvent.change(amountField, { target: { value: '700.00' } })
    expect(
      await screen.findByText(/Eligible for automatic approval/i),
    ).toBeInTheDocument()
  })

  it('normalizes VITE_API_BASE_URL cleanly whether or not /api/v1 is included', () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('http://localhost:8000/api/v1')
    expect(normalizeApiBaseUrl('https://policyflow-api-9iv3.onrender.com')).toBe(
      'https://policyflow-api-9iv3.onrender.com/api/v1',
    )
    expect(normalizeApiBaseUrl('https://policyflow-api-9iv3.onrender.com/')).toBe(
      'https://policyflow-api-9iv3.onrender.com/api/v1',
    )
    expect(normalizeApiBaseUrl('https://policyflow-api-9iv3.onrender.com/api/v1/')).toBe(
      'https://policyflow-api-9iv3.onrender.com/api/v1',
    )
  })
})
