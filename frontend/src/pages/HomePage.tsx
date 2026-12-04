import {
  ArrowRight,
  CalendarDays,
  Database,
  Receipt,
  RefreshCw,
  Server,
  Shield,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { useAssignedTeamQuery } from '@/services/auth'
import { useHealthQuery } from '@/services/health'

export function HomePage() {
  const { user } = useAuth()
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthQuery()
  const isManager = user?.role === 'MANAGER'
  const teamQuery = useAssignedTeamQuery(Boolean(isManager))

  const balance = user?.leave_balance

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Authenticated Workspace • ${user?.role ?? 'SESSION'}`}
        title={`Welcome, ${user?.full_name ?? 'User'}`}
        description={`${user?.designation ?? ''} • ${user?.department ?? ''} (${user?.employee_id ?? ''})`}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/leaves">
              <Button variant="rose" size="sm">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Manage Leave</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link to="/expenses">
              <Button variant="outline" size="sm">
                <Receipt className="h-3.5 w-3.5" />
                <span>Submit Expense</span>
              </Button>
            </Link>
            {isManager ? (
              <Link to="/approvals">
                <Button variant="outline" size="sm">
                  <span>Approval Queue</span>
                </Button>
              </Link>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh Health
            </Button>
          </div>
        }
      />

      <div className="grid gap-5 md:grid-cols-3">
        <DashedCard delay={0.05}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">01</MonoBadge>
              <span className="text-sm font-semibold text-foreground">Leave Balance</span>
            </div>
            <CalendarDays className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-4 text-2xl font-bold text-foreground">
            {balance ? `${balance.available_days} days available` : 'Not configured'}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            {balance
              ? `Allocated: ${balance.total_allocated_days} • Used: ${balance.used_days} • Reserved pending: ${balance.reserved_pending_days}`
              : 'Leave allocation pending setup'}
          </p>
        </DashedCard>

        <DashedCard delay={0.1}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">02</MonoBadge>
              <span className="text-sm font-semibold text-foreground">RBAC Scope</span>
            </div>
            <Shield className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Badge variant={isManager ? 'default' : 'secondary'}>{user?.role}</Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
            {isManager
              ? 'Manager access scoped strictly to directly assigned employees.'
              : 'Employee access restricted strictly to your own leave and expense records.'}
          </p>
        </DashedCard>

        <DashedCard delay={0.15}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">03</MonoBadge>
              <span className="text-sm font-semibold text-foreground">API &amp; Database</span>
            </div>
            {isError ? (
              <Server className="h-4 w-4 text-amber-500" />
            ) : (
              <Database className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
            )}
          </div>
          <div className="mt-4 text-2xl font-bold capitalize text-foreground">
            {isLoading ? 'Checking...' : isError ? 'Unavailable' : (data?.database ?? 'Unknown')}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            {isError
              ? error instanceof Error
                ? error.message
                : 'Backend unavailable'
              : `${data?.service ?? 'PolicyFlow API'} v${data?.version ?? '0.1.0'} (${data?.status ?? 'healthy'})`}
          </p>
        </DashedCard>
      </div>

      {isManager ? (
        <DashedCard delay={0.2} className="p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/5 dark:border-white/10">
            <div>
              <MonoBadge className="mb-2">Manager RBAC Scope</MonoBadge>
              <h2 className="font-instrument text-2xl sm:text-3xl font-semibold text-foreground">
                Assigned Direct Reports
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                Loaded from <code className="font-mono">GET /api/v1/users/team</code> with
                server-side manager filtering
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
              <span>{teamQuery.data?.length ?? 0} assigned employees</span>
            </div>
          </div>

          {teamQuery.isLoading ? (
            <p className="pt-5 text-sm text-muted-foreground">Loading assigned team...</p>
          ) : teamQuery.data && teamQuery.data.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-3 pt-5">
              {teamQuery.data.map((member, index) => (
                <div
                  key={member.id}
                  className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.015] dark:bg-white/[0.025] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <MonoBadge variant="sequence">
                      {String(index + 1).padStart(2, '0')}
                    </MonoBadge>
                    <Badge variant="secondary">{member.department}</Badge>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-foreground">{member.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {member.employee_id} • {member.designation}
                  </p>
                  {member.leave_balance ? (
                    <p className="mt-2 font-mono text-[11px] text-[#c2185b] dark:text-[#f3b9c8]">
                      Leave Available: {member.leave_balance.available_days}/
                      {member.leave_balance.total_allocated_days} days
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="pt-5 text-sm text-muted-foreground">
              No direct reports assigned to this manager.
            </p>
          )}
        </DashedCard>
      ) : null}
    </div>
  )
}
