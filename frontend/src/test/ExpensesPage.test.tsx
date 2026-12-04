import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { clearAccessToken, setAccessToken } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import { ExpensesPage } from '@/pages/ExpensesPage'

describe('ExpensesPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    queryClient.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it('extracts plain-English expense items, requires confirmation, and submits claim', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.endsWith('/expenses/me')) {
          return Promise.resolve(
            new Response(JSON.stringify([]), {
              status: 200,
              headers: { 'content-type': 'application/json' },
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
                    expense_date: '2027-01-10',
                    amount_inr: '600.00',
                    amount_paise: 60000,
                  },
                ],
                warnings: [],
                clarification_required: false,
                extractor_used: 'deterministic_fallback',
                total_amount_paise: 60000,
                total_amount_inr: 'INR 600.00',
                policy_preview_valid: true,
                policy_preview_message: 'Valid expense claim of INR 600.00; automatically approved.',
                expected_approval_path: 'AUTO',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        if (url.endsWith('/expenses') && init?.method === 'POST') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'claim-1',
                employee_id: 'emp-1',
                employee: null,
                original_description: 'I spent Rs 600 on lunch today.',
                total_amount_paise: 60000,
                total_amount_inr: 'INR 600.00',
                currency: 'INR',
                status: 'APPROVED',
                policy_validation_result: { passed: true },
                approval_method: 'AUTO',
                manager_remarks: null,
                reviewed_by: null,
                submitted_at: new Date().toISOString(),
                reviewed_at: new Date().toISOString(),
                line_items: [
                  {
                    id: 'li-1',
                    category: 'FOOD',
                    expense_date: '2027-01-10',
                    amount_paise: 60000,
                    amount_inr: 'INR 600.00',
                    description: null,
                  },
                ],
              }),
              { status: 201, headers: { 'content-type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response('{}', { status: 200 }))
      }),
    )

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExpensesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.change(screen.getByLabelText('Plain-English Description'), {
      target: { value: 'I spent Rs 600 on lunch today.' },
    })
    fireEvent.click(screen.getByRole('button', { name: /extract expense details/i }))

    expect(await screen.findByText('Confirm Extracted Line Items')).toBeInTheDocument()
    expect(screen.getByDisplayValue('600.00')).toBeInTheDocument()

    const submitBtn = screen.getByRole('button', { name: /confirm & submit claim/i })
    expect(submitBtn).toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(submitBtn).not.toBeDisabled()
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(
        screen.getByText(/claim of INR 600\.00 automatically APPROVED/i),
      ).toBeInTheDocument()
    })
  })
})
