import { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { PageHeader } from '@/components/layout/PageHeader'
import { RequestDetailModal } from '@/components/requests/RequestDetailModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { formatPaiseToInr } from '@/lib/money'
import { buildUnifiedRequestRows, type UnifiedRequestType } from '@/lib/request-history'
import { useAssignedTeamQuery } from '@/services/auth'
import { useMyExpensesQuery } from '@/services/expenses'
import { useLeaveBalanceQuery, useMyLeavesQuery } from '@/services/leaves'

function statusVariant(status: string) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function HomePage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const balanceQuery = useLeaveBalanceQuery()
  const myLeavesQuery = useMyLeavesQuery()
  const myExpensesQuery = useMyExpensesQuery()
  const teamQuery = useAssignedTeamQuery(Boolean(isManager))

  const [selectedRequest, setSelectedRequest] = useState<{
    id: string
    type: UnifiedRequestType
  } | null>(null)

  const balance = balanceQuery.data ?? user?.leave_balance ?? null
  const leaves = myLeavesQuery.data ?? []
  const expenses = myExpensesQuery.data ?? []

  const pendingLeavesCount = leaves.filter((item) => item.status === 'PENDING').length
  const pendingExpensesCount = expenses.filter((item) => item.status === 'PENDING').length
  const totalPendingCount = pendingLeavesCount + pendingExpensesCount

  const approvedExpensePaise = expenses
    .filter((claim) => claim.status === 'APPROVED')
    .reduce((sum, claim) => sum + claim.total_amount_paise, 0)

  const recentRequests = buildUnifiedRequestRows(leaves, expenses).slice(0, 5)
  const isLoadingMetrics =
    balanceQuery.isLoading || myLeavesQuery.isLoading || myExpensesQuery.isLoading
  const hasLoadError = balanceQuery.isError || myLeavesQuery.isError || myExpensesQuery.isError

  function refreshDashboard() {
    void balanceQuery.refetch()
    void myLeavesQuery.refetch()
    void myExpensesQuery.refetch()
    if (isManager) {
      void teamQuery.refetch()
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Employee Self-Service • ${user?.department ?? 'Workspace'}`}
        title={`Welcome back, ${user?.full_name ?? 'Team Member'}`}
        description={`${user?.designation ?? ''} • ${user?.employee_id ?? ''} • ${user?.role ?? ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/leaves">
              <Button variant="rose" size="sm">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Apply for Leave</span>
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
          </div>
        }
      />

      {hasLoadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Some workspace metrics could not be loaded from the server.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={refreshDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {/* Core Employee Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <DashedCard delay={0.03}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#c2185b] dark:text-[#f3b9c8]">
              AVAILABLE LEAVE
            </span>
            <CalendarDays className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {balanceQuery.isLoading
              ? '—'
              : balance
                ? `${balance.available_days}d`
                : '0d'}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Of {balance?.total_allocated_days ?? 0} allocated days
          </p>
        </DashedCard>

        <DashedCard delay={0.06}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">USED LEAVE</span>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {balanceQuery.isLoading ? '—' : `${balance?.used_days ?? 0}d`}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Approved leave consumed</p>
        </DashedCard>

        <DashedCard delay={0.09}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">RESERVED PENDING</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {balanceQuery.isLoading ? '—' : `${balance?.reserved_pending_days ?? 0}d`}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Held by pending requests</p>
        </DashedCard>

        <DashedCard delay={0.12}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">PENDING REQUESTS</span>
            <Clock className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {myLeavesQuery.isLoading || myExpensesQuery.isLoading ? '—' : totalPendingCount}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {pendingLeavesCount} leave • {pendingExpensesCount} expense
          </p>
        </DashedCard>

        <DashedCard delay={0.15}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">APPROVED EXPENSES</span>
            <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 text-xl font-bold text-foreground">
            {myExpensesQuery.isLoading ? '—' : formatPaiseToInr(approvedExpensePaise)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Auto &amp; manager approved total
          </p>
        </DashedCard>
      </div>

      {/* Recent Requests + Policy Summary */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-8">
          <DashedCard delay={0.18} className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/5 dark:border-white/10">
              <div>
                <MonoBadge className="mb-1.5">Activity</MonoBadge>
                <h2 className="font-instrument text-2xl font-semibold text-foreground">
                  Recent Requests
                </h2>
              </div>
              <Link to="/history">
                <Button variant="outline" size="sm">
                  <span>View All History</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            {isLoadingMetrics ? (
              <p className="py-6 text-sm text-muted-foreground">Loading recent requests...</p>
            ) : recentRequests.length > 0 ? (
              <div className="overflow-x-auto pt-3">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-black/8 dark:border-white/10 text-[11px] font-mono uppercase text-muted-foreground">
                      <th className="py-2.5 pr-3">Type</th>
                      <th className="py-2.5 pr-3">Request</th>
                      <th className="py-2.5 pr-3">Volume</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/8">
                    {recentRequests.map((row) => (
                      <tr
                        key={`${row.type}-${row.id}`}
                        onClick={() => setSelectedRequest({ id: row.id, type: row.type })}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-3">
                          <MonoBadge>{row.type}</MonoBadge>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-foreground">{row.title}</p>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {row.subtitle}
                          </p>
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs font-semibold whitespace-nowrap">
                          {row.amountOrDays}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                        </td>
                        <td className="py-3 text-right font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {new Date(row.submittedAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-6 text-sm text-muted-foreground">
                No requests submitted yet. Use the quick actions above to apply for leave or submit
                an expense.
              </p>
            )}
          </DashedCard>
        </div>

        {/* Policy Summary Card */}
        <div className="lg:col-span-4">
          <DashedCard delay={0.22} className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <MonoBadge className="mb-1.5">Policy Quick Reference</MonoBadge>
                <h2 className="font-instrument text-2xl font-semibold text-foreground">
                  Company Policies
                </h2>
              </div>
              <BookOpen className="h-5 w-5 text-[#c2185b] dark:text-[#f3b9c8]" />
            </div>

            <div className="space-y-2.5 text-xs text-muted-foreground leading-relaxed">
              <div className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                <p className="font-semibold text-foreground">Weekends Excluded</p>
                <p>Leave working days exclude Saturdays and Sundays automatically.</p>
              </div>
              <div className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                <p className="font-semibold text-foreground">Daily Expense Caps</p>
                <p>FOOD ≤ INR 800/day • TRAVEL ≤ INR 2,500/day (split claims aggregated).</p>
              </div>
              <div className="rounded-xl border border-black/8 dark:border-white/10 p-3">
                <p className="font-semibold text-foreground">Auto-Approval Threshold</p>
                <p>Valid claims ≤ INR 1,500 auto-approve; &gt; INR 1,500 route to manager.</p>
              </div>
            </div>

            <Link to="/policies" className="block">
              <Button variant="outline" size="sm" className="w-full">
                <span>Read Full Policy Guide</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </DashedCard>
        </div>
      </div>

      {/* Manager Team Section */}
      {isManager ? (
        <DashedCard delay={0.25} className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/5 dark:border-white/10">
            <div>
              <MonoBadge className="mb-1.5">Manager RBAC Scope</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Assigned Direct Reports
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
              <span>{teamQuery.data?.length ?? 0} assigned employees</span>
            </div>
          </div>

          {teamQuery.isLoading ? (
            <p className="pt-4 text-sm text-muted-foreground">Loading assigned team...</p>
          ) : teamQuery.data && teamQuery.data.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-3 pt-4">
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
            <p className="pt-4 text-sm text-muted-foreground">No direct reports assigned.</p>
          )}
        </DashedCard>
      ) : null}

      <RequestDetailModal
        requestId={selectedRequest?.id ?? null}
        requestType={selectedRequest?.type ?? null}
        onClose={() => setSelectedRequest(null)}
      />
    </div>
  )
}
