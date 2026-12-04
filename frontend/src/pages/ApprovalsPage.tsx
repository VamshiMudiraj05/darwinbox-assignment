import { useState } from 'react'
import { AlertCircle, CalendarDays, CheckCircle2, Receipt, ShieldAlert, XCircle } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { ApiError } from '@/lib/api-client'
import {
  useApproveExpenseMutation,
  usePendingExpensesQuery,
  useRejectExpenseMutation,
  useTeamExpensesQuery,
} from '@/services/expenses'
import {
  useApproveLeaveMutation,
  usePendingLeavesQuery,
  useRejectLeaveMutation,
  useTeamLeavesQuery,
} from '@/services/leaves'

export function ApprovalsPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const pendingLeavesQuery = usePendingLeavesQuery(isManager)
  const teamLeavesQuery = useTeamLeavesQuery(isManager)
  const approveLeaveMutation = useApproveLeaveMutation()
  const rejectLeaveMutation = useRejectLeaveMutation()

  const pendingExpensesQuery = usePendingExpensesQuery(isManager)
  const teamExpensesQuery = useTeamExpensesQuery(isManager)
  const approveExpenseMutation = useApproveExpenseMutation()
  const rejectExpenseMutation = useRejectExpenseMutation()

  const [leaveRemarks, setLeaveRemarks] = useState<Record<string, string>>({})
  const [expenseRemarks, setExpenseRemarks] = useState<Record<string, string>>({})
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  if (!isManager) {
    return (
      <DashedCard className="mx-auto max-w-lg p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#c2185b] dark:text-[#f3b9c8]" />
        <h2 className="mt-3 font-instrument text-2xl font-semibold text-foreground">
          Manager Role Required
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Only managers can review and decide on assigned team leave and expense requests.
        </p>
      </DashedCard>
    )
  }

  async function handleLeaveDecision(leaveId: string, decision: 'approve' | 'reject') {
    setActionError(null)
    setActionSuccess(null)
    const remarks = leaveRemarks[leaveId]
    try {
      if (decision === 'approve') {
        await approveLeaveMutation.mutateAsync({ leaveId, remarks })
        setActionSuccess('Leave request approved and employee balance updated.')
      } else {
        await rejectLeaveMutation.mutateAsync({ leaveId, remarks })
        setActionSuccess('Leave request rejected and reserved balance released.')
      }
    } catch (err) {
      setActionError(err instanceof ApiError || err instanceof Error ? err.message : 'Action failed.')
    }
  }

  async function handleExpenseDecision(claimId: string, decision: 'approve' | 'reject') {
    setActionError(null)
    setActionSuccess(null)
    const remarks = expenseRemarks[claimId]
    try {
      if (decision === 'approve') {
        await approveExpenseMutation.mutateAsync({ claimId, remarks })
        setActionSuccess('Expense claim approved after policy revalidation.')
      } else {
        await rejectExpenseMutation.mutateAsync({ claimId, remarks })
        setActionSuccess('Expense claim rejected.')
      }
    } catch (err) {
      setActionError(err instanceof ApiError || err instanceof Error ? err.message : 'Action failed.')
    }
  }

  const isMutating =
    approveLeaveMutation.isPending ||
    rejectLeaveMutation.isPending ||
    approveExpenseMutation.isPending ||
    rejectExpenseMutation.isPending

  const pendingLeaves = pendingLeavesQuery.data ?? []
  const pendingExpenses = pendingExpensesQuery.data ?? []
  const leaveHistory = (teamLeavesQuery.data ?? []).filter((item) => item.status !== 'PENDING')
  const expenseHistory = (teamExpensesQuery.data ?? []).filter((item) => item.status !== 'PENDING')

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Manager Workbench • Assigned Team"
        title="Team Approval Queue"
        description="Review pending leave requests and expense claims above INR 1,500 strictly for your directly assigned employees. Policy limits cannot be overridden."
      />

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {actionSuccess ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      ) : null}

      {/* Pending Leave Queue */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-instrument text-2xl font-semibold text-foreground">
            Pending Leave Requests
          </h2>
          <Badge variant="warning">{pendingLeaves.length} pending</Badge>
        </div>

        {pendingLeavesQuery.isLoading ? (
          <DashedCard>
            <p className="text-sm text-muted-foreground">Loading pending leave requests...</p>
          </DashedCard>
        ) : pendingLeaves.length > 0 ? (
          <div className="space-y-3.5">
            {pendingLeaves.map((item, idx) => (
              <DashedCard key={item.id} delay={idx * 0.03}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <MonoBadge variant="sequence">{String(idx + 1).padStart(2, '0')}</MonoBadge>
                      <span className="text-sm font-semibold text-foreground">
                        {item.employee?.full_name ?? item.employee_id}
                      </span>
                      {item.employee ? (
                        <Badge variant="secondary">
                          {item.employee.employee_id} • {item.employee.department}
                        </Badge>
                      ) : null}
                      <MonoBadge>{item.leave_type}</MonoBadge>
                    </div>

                    <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <CalendarDays className="h-3.5 w-3.5 text-[#c2185b] dark:text-[#f3b9c8]" />
                      <span>
                        {item.start_date} → {item.end_date} ({item.calculated_working_days} working
                        day{item.calculated_working_days === 1 ? '' : 's'})
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">{item.reason}</p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:min-w-[380px]">
                    <input
                      type="text"
                      value={leaveRemarks[item.id] ?? ''}
                      onChange={(e) =>
                        setLeaveRemarks((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Optional remarks..."
                      className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-xs text-foreground"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="rose"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleLeaveDecision(item.id, 'approve')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleLeaveDecision(item.id, 'reject')}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </DashedCard>
            ))}
          </div>
        ) : (
          <DashedCard>
            <p className="text-sm text-muted-foreground">No pending leave requests.</p>
          </DashedCard>
        )}
      </section>

      {/* Pending Expense Queue */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-instrument text-2xl font-semibold text-foreground">
            Pending Expense Claims
          </h2>
          <Badge variant="warning">{pendingExpenses.length} pending</Badge>
        </div>

        {pendingExpensesQuery.isLoading ? (
          <DashedCard>
            <p className="text-sm text-muted-foreground">Loading pending expense claims...</p>
          </DashedCard>
        ) : pendingExpenses.length > 0 ? (
          <div className="space-y-3.5">
            {pendingExpenses.map((claim, idx) => (
              <DashedCard key={claim.id} delay={idx * 0.03}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <MonoBadge variant="sequence">{String(idx + 1).padStart(2, '0')}</MonoBadge>
                      <span className="text-sm font-semibold text-foreground">
                        {claim.employee?.full_name ?? claim.employee_id}
                      </span>
                      {claim.employee ? (
                        <Badge variant="secondary">
                          {claim.employee.employee_id} • {claim.employee.department}
                        </Badge>
                      ) : null}
                      <span className="font-mono text-sm font-bold text-[#c2185b] dark:text-[#f3b9c8]">
                        {claim.total_amount_inr}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground">{claim.original_description}</p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {claim.line_items.map((li) => (
                        <span
                          key={li.id}
                          className="inline-flex items-center gap-1 rounded-md bg-black/5 dark:bg-white/8 px-2 py-0.5 font-mono text-[11px]"
                        >
                          <Receipt className="h-3 w-3 text-[#c2185b] dark:text-[#f3b9c8]" />
                          {li.category} • {li.expense_date} • {li.amount_inr}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:min-w-[380px]">
                    <input
                      type="text"
                      value={expenseRemarks[claim.id] ?? ''}
                      onChange={(e) =>
                        setExpenseRemarks((prev) => ({ ...prev, [claim.id]: e.target.value }))
                      }
                      placeholder="Optional remarks..."
                      className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-xs text-foreground"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="rose"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleExpenseDecision(claim.id, 'approve')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleExpenseDecision(claim.id, 'reject')}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </DashedCard>
            ))}
          </div>
        ) : (
          <DashedCard>
            <p className="text-sm text-muted-foreground">No pending expense claims.</p>
          </DashedCard>
        )}
      </section>

      {/* Recent Processed Decisions */}
      <section className="space-y-4">
        <h2 className="font-instrument text-2xl font-semibold text-foreground">
          Recent Team Decisions
        </h2>
        <div className="grid gap-3.5 md:grid-cols-2">
          {leaveHistory.map((item) => (
            <DashedCard key={`leave-${item.id}`} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {item.employee?.full_name ?? item.employee_id} (Leave)
                </span>
                <Badge variant={item.status === 'APPROVED' ? 'success' : 'destructive'}>
                  {item.status}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {item.leave_type} • {item.start_date} → {item.end_date} (
                {item.calculated_working_days}d)
              </p>
            </DashedCard>
          ))}
          {expenseHistory.map((claim) => (
            <DashedCard key={`exp-${claim.id}`} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {claim.employee?.full_name ?? claim.employee_id} (Expense)
                </span>
                <Badge variant={claim.status === 'APPROVED' ? 'success' : 'destructive'}>
                  {claim.status}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {claim.total_amount_inr} • {claim.approval_method}
              </p>
            </DashedCard>
          ))}
        </div>
      </section>
    </div>
  )
}
