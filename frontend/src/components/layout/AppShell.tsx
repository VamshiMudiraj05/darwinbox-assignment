import { Outlet } from 'react-router-dom'

import { Footer } from '@/components/layout/Footer'
import { Navbar } from '@/components/layout/Navbar'
import { useTheme } from '@/hooks/use-theme'
import { useHealthQuery } from '@/services/health'

export function AppShell() {
  const { theme, toggleTheme } = useTheme()
  const { data, isLoading, isError } = useHealthQuery()

  return (
    <div className="relative min-h-screen flex flex-col bg-background text-foreground">
      {/* Subtle vamshionweb radial blush & grid backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-radial-blush opacity-80" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-project-grid opacity-55" />

      <Navbar
        theme={theme}
        onToggleTheme={toggleTheme}
        healthData={data}
        isHealthLoading={isLoading}
        isHealthError={isError}
      />

      <main className="relative flex-1 pt-8 md:pt-10 pb-24 md:pb-16 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      <Footer />
    </div>
  )
}
