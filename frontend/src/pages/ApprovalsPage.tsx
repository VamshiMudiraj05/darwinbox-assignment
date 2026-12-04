import { useState } from 'react'
import { AlertCircle, CalendarDays, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { ApiError } from '@/lib/api-client'
import {
  useApproveLeaveMutation,
  usePendingLeavesQuery,
  useRejectLeaveMutation,
  useTeamLeavesQuery,
} from '@/services/leaves'

export function ApprovalsPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const pendingQuery = usePendingLeavesQuery(isManager)
  const teamQuery = useTeamLeavesQuery(isManager)
  const approveMutation = useApproveLeaveMutation()
  const rejectMutation = useRejectLeaveMutation()

  const [remarksById, setRemarksById] = useState<Record<string, string>>({})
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
          Only managers can review and decide on assigned team leave requests.
        </p>
      </DashedCard>
    )
  }

  async function handleDecision(leaveId: string, decision: 'approve' | 'reject') {
    setActionError(null)
    setActionSuccess(null)
    const remarks = remarksById[leaveId]
    try {
      if (decision === 'approve') {
        await approveMutation.mutateAsync({ leaveId, remarks })
        setActionSuccess('Leave request approved and employee balance updated.')
      } else {
        await rejectMutation.mutateAsync({ leaveId, remarks })
        setActionSuccess('Leave request rejected and reserved balance released.')
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message)
      } else if (err instanceof Error) {
        setActionError(err.message)
      } else {
        setActionError('Failed to process leave decision.')
      }
    }
  }

  const isMutating = approveMutation.isPending || rejectMutation.isPending
  const pendingItems = pendingQuery.data ?? []
  const historyItems = (teamQuery.data ?? []).filter((item) => item.status !== 'PENDING')

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manager Workbench • Assigned Team"
        title="Leave Approval Queue"
        description="Review pending leave requests strictly for your directly assigned employees. Every approval or rejection atomically updates leave balances and writes an audit record."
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

      {/* Pending Queue */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-instrument text-2xl font-semibold text-foreground">
            Pending Decisions
          </h2>
          <Badge variant="warning">{pendingItems.length} pending</Badge>
        </div>

        {pendingQuery.isLoading ? (
          <DashedCard>
            <p className="text-sm text-muted-foreground">Loading pending requests...</p>
          </DashedCard>
        ) : pendingItems.length > 0 ? (
          <div className="space-y-4">
            {pendingItems.map((item, idx) => (
              <DashedCard key={item.id} delay={idx * 0.04}>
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
                      value={remarksById[item.id] ?? ''}
                      onChange={(e) =>
                        setRemarksById((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Optional remarks..."
                      aria-label={`Manager remarks for ${item.employee?.full_name ?? item.id}`}
                      className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-xs text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="rose"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleDecision(item.id, 'approve')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleDecision(item.id, 'reject')}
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
            <p className="text-sm text-muted-foreground">
              All caught up! No pending leave requests from your assigned team.
            </p>
          </DashedCard>
        )}
      </section>

      {/* Recent Team Decisions */}
      <section className="space-y-4">
        <h2 className="font-instrument text-2xl font-semibold text-foreground">
          Recent Team Decisions
        </h2>

        {historyItems.length > 0 ? (
          <div className="grid gap-3.5 md:grid-cols-2">
            {historyItems.map((item) => (
              <DashedCard key={item.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {item.employee?.full_name ?? item.employee_id}
                  </span>
                  <Badge variant={item.status === 'APPROVED' ? 'success' : 'destructive'}>
                    {item.status}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.leave_type} • {item.start_date} → {item.end_date} (
                  {item.calculated_working_days}d)
                </p>
                {item.manager_remarks ? (
                  <p className="mt-1.5 text-xs text-muted-foreground italic">
                    “{item.manager_remarks}”
                  </p>
                ) : null}
              </DashedCard>
            ))}
          </div>
        ) : (
          <DashedCard>
            <p className="text-xs text-muted-foreground">No processed team decisions yet.</p>
          </DashedCard>
        )}
      </section>
    </div>
  )
}
