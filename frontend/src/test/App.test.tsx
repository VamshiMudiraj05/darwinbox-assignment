import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'

import { App } from '@/App'

describe('PolicyFlow foundation shell', () => {
  it('renders the application layout, vamshionweb UI components, and theme toggle', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 'healthy',
            service: 'PolicyFlow API',
            version: '0.1.0',
            environment: 'test',
            database: 'connected',
            timestamp: new Date().toISOString(),
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    )

    render(<App />)

    expect(screen.getByText('PolicyFlow Platform Foundation')).toBeInTheDocument()
    expect(screen.getByText('Architecture Layers')).toBeInTheDocument()

    const toggleButtons = screen.getAllByLabelText('Toggle dark mode')
    expect(toggleButtons.length).toBeGreaterThan(0)
    fireEvent.click(toggleButtons[0])
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    vi.unstubAllGlobals()
  })
})
