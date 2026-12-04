import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'

import { AuthProvider } from '@/context/AuthContext'
import { clearAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { LoginPage } from '@/pages/LoginPage'

function renderLogin() {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Dashboard Home</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    clearAccessToken()
    queryClient.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('fills credentials when a demo account is selected and logs in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            access_token: 'jwt-token-123',
            token_type: 'bearer',
            expires_in: 3600,
            user: {
              id: 'mgr-1',
              employee_id: 'MGR-001',
              full_name: 'Priya Nair',
              email: 'priya.nair@policyflow.demo',
              role: 'MANAGER',
              department: 'Engineering',
              designation: 'Engineering Manager',
              manager_id: null,
              is_active: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              leave_balance: null,
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )

    renderLogin()

    const fillButtons = screen.getAllByText('Fill credentials')
    fireEvent.click(fillButtons[0])

    expect(screen.getByLabelText('Work Email')).toHaveValue('priya.nair@policyflow.demo')
    expect(screen.getByLabelText('Password')).toHaveValue('Password@123')

    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument()
    })
  })

  it('shows backend error message on 401 unauthorized response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'Invalid email or password',
              details: [],
            },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )

    renderLogin()

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'aarav.sharma@policyflow.demo' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong-pass' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
  })

  it('redirects an employee logging in from a stale manager route (/team) to dashboard overview', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            access_token: 'emp-jwt-token',
            token_type: 'bearer',
            expires_in: 3600,
            user: {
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
              leave_balance: null,
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter
            initialEntries={[{ pathname: '/login', state: { from: { pathname: '/team' } } }]}
          >
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<div>Dashboard Home</div>} />
              <Route path="/team" element={<div>Manager Team Page</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    )

    const quickSignInButtons = screen.getAllByRole('button', { name: /quick sign in/i })
    fireEvent.click(quickSignInButtons[1])

    await waitFor(() => {
      expect(screen.getByText('Dashboard Home')).toBeInTheDocument()
    })
  })
})
