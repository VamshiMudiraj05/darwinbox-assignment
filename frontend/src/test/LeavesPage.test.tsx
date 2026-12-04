import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { LeavesPage } from '@/pages/LeavesPage'

describe('LeavesPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    queryClient.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('displays balance, fetches backend working-day preview, and submits without client day count', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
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
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        )
      }
      if (url.endsWith('/leaves/preview')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              start_date: '2027-01-08',
              end_date: '2027-01-11',
              total_calendar_days: 4,
              working_days: 2,
              weekend_days: 2,
              is_valid: true,
              validation_message: null,
              available_balance_days: 15,
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        )
      }
      if (url.endsWith('/leaves') && init?.method === 'POST') {
        const parsedBody = JSON.parse(String(init.body))
        expect(parsedBody).not.toHaveProperty('calculated_working_days')
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'leave-123',
              employee_id: 'emp-1',
              employee: null,
              start_date: '2027-01-08',
              end_date: '2027-01-11',
              leave_type: 'ANNUAL',
              calculated_working_days: 2,
              reason: 'Weekend trip',
              status: 'PENDING',
              manager_remarks: null,
              reviewed_by: null,
              submitted_at: new Date().toISOString(),
              reviewed_at: null,
            }),
            { status: 201, headers: { 'content-type': 'application/json' } },
          ),
        )
      }
      return Promise.resolve(new Response('{}', { status: 200 }))
    })

    vi.stubGlobal('fetch', fetchMock)

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LeavesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('15d')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2027-01-08' } })
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2027-01-11' } })

    expect(await screen.findByText('2 day(s)')).toBeInTheDocument()
    expect(screen.getByText(/2 weekend day\(s\) excluded/i)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Weekend trip' } })
    fireEvent.click(screen.getByRole('button', { name: /submit leave request/i }))

    await waitFor(() => {
      expect(
        screen.getByText(/leave request submitted for 2 working day\(s\)/i),
      ).toBeInTheDocument()
    })
  })
})
