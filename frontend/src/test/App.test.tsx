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

  it('renders authenticated workspace when a valid token is present', async () => {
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
      expect(screen.getByText('Welcome, Aarav Sharma')).toBeInTheDocument()
    })
    expect(screen.getByText('15 days available')).toBeInTheDocument()
  })
})
