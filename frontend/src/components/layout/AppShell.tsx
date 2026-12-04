import {
  CalendarDays,
  ClipboardCheck,
  FileClock,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

import { StatusBanner } from '@/components/layout/StatusBanner'
import { Separator } from '@/components/ui/separator'
import { env } from '@/config/env'
import { cn } from '@/lib/utils'
import { useHealthQuery } from '@/services/health'

interface NavItem {
  label: string
  to?: string
  icon: React.ComponentType<{ className?: string }>
  upcoming?: boolean
}

const navigationItems: NavItem[] = [
  { label: 'Foundation Overview', to: '/', icon: LayoutDashboard },
  { label: 'Leave Requests', icon: CalendarDays, upcoming: true },
  { label: 'Expense Claims', icon: Receipt, upcoming: true },
  { label: 'Manager Approvals', icon: ClipboardCheck, upcoming: true },
  { label: 'Audit Trail', icon: FileClock, upcoming: true },
]

export function AppShell() {
  const { data, isLoading, isError } = useHealthQuery()

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-64 shrink-0 border-r bg-card md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2.5 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-tight">{env.appName}</span>
            <span className="text-[11px] text-muted-foreground">Leave &amp; Expense ESS</span>
          </div>
        </div>

        <Separator />

        <nav className="flex-1 space-y-1 p-4" aria-label="Primary navigation">
          {navigationItems.map((item) => {
            const Icon = item.icon
            if (item.upcoming || !item.to) {
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-muted-foreground/70"
                  title="Scheduled for upcoming implementation phase"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                    Phase 2+
                  </span>
                </div>
              )
            }

            return (
              <NavLink
                key={item.label}
                to={item.to}
                end
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            )
          })}
        </nav>

        <Separator />

        <div className="p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Environment: {env.appEnv}</p>
          <p className="mt-0.5 truncate" title={env.apiBaseUrl}>
            API: {env.apiBaseUrl}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b bg-card px-6">
          <div className="flex items-center gap-2 md:hidden">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span className="font-semibold">{env.appName}</span>
          </div>
          <div className="hidden text-sm text-muted-foreground md:block">
            Enterprise Employee Self-Service Platform
          </div>
          <StatusBanner
            isLoading={isLoading}
            isError={isError}
            status={data?.status}
            database={data?.database}
          />
        </header>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
