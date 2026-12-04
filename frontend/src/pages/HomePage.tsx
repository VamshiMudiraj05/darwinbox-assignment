import { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileClock,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
  XCircle,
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
import { useManagerAuditQuery } from '@/services/audit'
import {
  useMyExpensesQuery,
  usePendingExpensesQuery,
  useTeamExpensesQuery,
} from '@/services/expenses'
import {
  useLeaveBalanceQuery,
  useMyLeavesQuery,
  usePendingLeavesQuery,
  useTeamLeavesQuery,
} from '@/services/leaves'

function statusVariant(status: string) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

function ManagerOverview() {
  const { user } = useAuth()
  const pendingLeavesQuery = usePendingLeavesQuery(true)
  const pendingExpensesQuery = usePendingExpensesQuery(true)
  const teamLeavesQuery = useTeamLeavesQuery(true)
  const teamExpensesQuery = useTeamExpensesQuery(true)
  const auditQuery = useManagerAuditQuery(true)

  const [selected, setSelected] = useState<{ id: string; type: UnifiedRequestType } | null>(null)
  const [bannerMessage, setBannerMessage] = useState<string | null>(null)

  const pendingLeaves = pendingLeavesQuery.data ?? []
  const pendingExpenses = pendingExpensesQuery.data ?? []
  const allTeamLeaves = teamLeavesQuery.data ?? []
  const allTeamExpenses = teamExpensesQuery.data ?? []
  const recentActivity = (auditQuery.data ?? []).slice(0, 6)

  const approvedCount =
    allTeamLeaves.filter((item) => item.status === 'APPROVED').length +
    allTeamExpenses.filter((item) => item.status === 'APPROVED').length
  const rejectedCount =
    allTeamLeaves.filter((item) => item.status === 'REJECTED').length +
    allTeamExpenses.filter((item) => item.status === 'REJECTED').length

  const totalPendingExpensePaise = pendingExpenses.reduce(
    (sum, claim) => sum + claim.total_amount_paise,
    0,
  )

  const pendingQueue = buildUnifiedRequestRows(pendingLeaves, pendingExpenses).slice(0, 5)
  const isLoading =
    pendingLeavesQuery.isLoading ||
    pendingExpensesQuery.isLoading ||
    teamLeavesQuery.isLoading ||
    teamExpensesQuery.isLoading
  const hasError =
    pendingLeavesQuery.isError ||
    pendingExpensesQuery.isError ||
    teamLeavesQuery.isError ||
    teamExpensesQuery.isError

  function refreshManagerData() {
    void pendingLeavesQuery.refetch()
    void pendingExpensesQuery.refetch()
    void teamLeavesQuery.refetch()
    void teamExpensesQuery.refetch()
    void auditQuery.refetch()
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Manager Overview • ${user?.department ?? 'Team Governance'}`}
        title={`Welcome back, ${user?.full_name ?? 'Manager'}`}
        description={`${user?.designation ?? ''} • ${user?.employee_id ?? ''} • Scoped strictly to your directly assigned employees`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/approvals">
              <Button variant="rose" size="sm">
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Open Approval Inbox</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link to="/team">
              <Button variant="outline" size="sm">
                <Users className="h-3.5 w-3.5" />
                <span>View Team</span>
              </Button>
            </Link>
            <Link to="/audit">
              <Button variant="outline" size="sm">
                <FileClock className="h-3.5 w-3.5" />
                <span>Audit Trail</span>
              </Button>
            </Link>
          </div>
        }
      />

      {bannerMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      ) : null}

      {hasError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Some manager metrics could not be loaded.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={refreshManagerData}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {/* Manager KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <DashedCard delay={0.03}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
              PENDING LEAVES
            </span>
            <CalendarDays className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {pendingLeavesQuery.isLoading ? '—' : pendingLeaves.length}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Awaiting manager decision</p>
        </DashedCard>

        <DashedCard delay={0.06}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#c2185b] dark:text-[#f3b9c8]">
              PENDING EXPENSES
            </span>
            <Receipt className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {pendingExpensesQuery.isLoading ? '—' : pendingExpenses.length}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Claims &gt; INR 1,500</p>
        </DashedCard>

        <DashedCard delay={0.09}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              APPROVED REQUESTS
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {teamLeavesQuery.isLoading || teamExpensesQuery.isLoading ? '—' : approvedCount}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Leave &amp; expense approvals</p>
        </DashedCard>

        <DashedCard delay={0.12}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">REJECTED REQUESTS</span>
            <XCircle className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-3 text-2xl font-bold text-foreground">
            {teamLeavesQuery.isLoading || teamExpensesQuery.isLoading ? '—' : rejectedCount}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Declined with remarks</p>
        </DashedCard>

        <DashedCard delay={0.15}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground">
              PENDING EXPENSE TOTAL
            </span>
            <Wallet className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-3 text-xl font-bold text-[#c2185b] dark:text-[#f3b9c8]">
            {pendingExpensesQuery.isLoading ? '—' : formatPaiseToInr(totalPendingExpensePaise)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Pending team claim value</p>
        </DashedCard>
      </div>

      {/* Pending Queue + Recent Team Activity */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <DashedCard delay={0.18} className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/5 dark:border-white/10">
              <div>
                <MonoBadge className="mb-1.5">Action Required</MonoBadge>
                <h2 className="font-instrument text-2xl font-semibold text-foreground">
                  Pending Approval Queue
                </h2>
              </div>
              <Link to="/approvals">
                <Button variant="outline" size="sm">
                  <span>Full Inbox</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            {isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading pending queue...</p>
            ) : pendingQueue.length > 0 ? (
              <div className="divide-y divide-black/5 dark:divide-white/8 pt-2">
                {pendingQueue.map((row) => (
                  <button
                    key={`${row.type}-${row.id}`}
                    type="button"
                    onClick={() => setSelected({ id: row.id, type: row.type })}
                    className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] px-2 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c2185b]"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <MonoBadge>{row.type}</MonoBadge>
                        <span className="text-sm font-semibold text-foreground">
                          {row.employeeName ?? row.employeeId}
                        </span>
                        {row.department ? (
                          <Badge variant="secondary">{row.department}</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-1">{row.title}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-semibold text-[#c2185b] dark:text-[#f3b9c8]">
                        {row.amountOrDays}
                      </span>
                      <Badge variant="warning">PENDING</Badge>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="py-6 text-sm text-muted-foreground">
                No pending requests awaiting your approval.
              </p>
            )}
          </DashedCard>
        </div>

        <div className="lg:col-span-5">
          <DashedCard delay={0.22} className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/5 dark:border-white/10">
              <div>
                <MonoBadge className="mb-1.5">Audit Feed</MonoBadge>
                <h2 className="font-instrument text-2xl font-semibold text-foreground">
                  Recent Team Activity
                </h2>
              </div>
              <Link to="/audit">
                <Button variant="outline" size="sm">
                  <span>Full Audit</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            {auditQuery.isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading team activity...</p>
            ) : recentActivity.length > 0 ? (
              <div className="space-y-3 pt-4">
                {recentActivity.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.015] dark:bg-white/[0.025] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <MonoBadge>{log.request_type}</MonoBadge>
                        <span className="font-semibold text-foreground">{log.action}</span>
                      </div>
                      <Badge variant={log.actor_type === 'SYSTEM' ? 'outline' : 'secondary'}>
                        {log.actor_type}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {log.employee_name ?? 'Team member'} • Actor:{' '}
                      <strong className="text-foreground">
                        {log.actor_name ?? log.actor_type}
                      </strong>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                      {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-sm text-muted-foreground">No recent team activity yet.</p>
            )}
          </DashedCard>
        </div>
      </div>

      <RequestDetailModal
        requestId={selected?.id ?? null}
        requestType={selected?.type ?? null}
        canReview={true}
        onDecisionSuccess={(msg) => setBannerMessage(msg)}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}

function EmployeeOverview() {
  const { user } = useAuth()
  const balanceQuery = useLeaveBalanceQuery()
  const myLeavesQuery = useMyLeavesQuery()
  const myExpensesQuery = useMyExpensesQuery()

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
            {balanceQuery.isLoading ? '—' : balance ? `${balance.available_days}d` : '0d'}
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
                      <th className="py-2.5 pr-3">Submitted</th>
                      <th className="py-2.5 text-right">Inspect</th>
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
                        <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {new Date(row.submittedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedRequest({ id: row.id, type: row.type })
                            }}
                          >
                            Details
                          </Button>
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

      <RequestDetailModal
        requestId={selectedRequest?.id ?? null}
        requestType={selectedRequest?.type ?? null}
        onClose={() => setSelectedRequest(null)}
      />
    </div>
  )
}

export function HomePage() {
  const { user } = useAuth()
  return user?.role === 'MANAGER' ? <ManagerOverview /> : <EmployeeOverview />
}
