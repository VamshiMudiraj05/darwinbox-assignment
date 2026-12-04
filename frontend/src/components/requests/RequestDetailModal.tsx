import { useEffect } from 'react'
import { CalendarDays, CheckCircle2, Clock, FileClock, Receipt, X, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MonoBadge } from '@/components/ui/MonoBadge'
import type { UnifiedRequestType } from '@/lib/request-history'
import { useExpenseDetailQuery } from '@/services/expenses'
import { useLeaveDetailQuery } from '@/services/leaves'
import type { RequestStatus } from '@/types/leave'

interface RequestDetailModalProps {
  requestId: string | null
  requestType: UnifiedRequestType | null
  onClose: () => void
}

function statusVariant(status: RequestStatus) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function RequestDetailModal({
  requestId,
  requestType,
  onClose,
}: RequestDetailModalProps) {
  const isLeave = requestType === 'LEAVE' && Boolean(requestId)
  const isExpense = requestType === 'EXPENSE' && Boolean(requestId)

  const leaveDetail = useLeaveDetailQuery(isLeave ? requestId : null)
  const expenseDetail = useExpenseDetailQuery(isExpense ? requestId : null)

  useEffect(() => {
    if (!requestId) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestId, onClose])

  if (!requestId || !requestType) {
    return null
  }

  const isLoading = isLeave ? leaveDetail.isLoading : expenseDetail.isLoading
  const isError = isLeave ? leaveDetail.isError : expenseDetail.isError
  const leaveData = leaveDetail.data
  const expenseData = expenseDetail.data
  const detail = isLeave ? leaveData : expenseData

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Request Details"
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-lg overflow-y-auto bg-white dark:bg-[#141414] border-l border-black/10 dark:border-white/10 p-6 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10">
          <div>
            <MonoBadge className="mb-1.5">
              {requestType === 'LEAVE' ? 'Leave Request Detail' : 'Expense Claim Detail'}
            </MonoBadge>
            <h2 className="font-instrument text-2xl sm:text-3xl font-semibold text-foreground">
              Request Summary &amp; Audit
            </h2>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {isLoading ? (
          <p className="py-8 text-sm text-muted-foreground">Loading request details...</p>
        ) : isError || !detail ? (
          <div className="py-8 space-y-3">
            <p className="text-sm text-red-600 dark:text-red-400">
              Unable to load request details. Please try again.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void (isLeave ? leaveDetail.refetch() : expenseDetail.refetch())}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Status & Timestamps */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(detail.status)}>
                {detail.status === 'APPROVED' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : detail.status === 'REJECTED' ? (
                  <XCircle className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {detail.status}
              </Badge>
              {isExpense && expenseData ? <MonoBadge>{expenseData.approval_method}</MonoBadge> : null}
              <span className="font-mono text-[11px] text-muted-foreground">
                ID: {detail.id.slice(0, 8)}...
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4 text-xs">
              <div>
                <p className="text-muted-foreground">Submitted</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {new Date(detail.submitted_at).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Reviewed</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {detail.reviewed_at ? new Date(detail.reviewed_at).toLocaleString() : 'Pending'}
                </p>
              </div>
            </div>

            {/* Domain Details */}
            {isLeave && leaveData ? (
              <div className="space-y-2 rounded-xl border border-black/8 dark:border-white/10 p-4">
                <div className="flex items-center justify-between">
                  <MonoBadge>{leaveData.leave_type}</MonoBadge>
                  <span className="font-mono text-xs font-semibold text-[#c2185b] dark:text-[#f3b9c8]">
                    {leaveData.calculated_working_days} working day(s)
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground pt-1">
                  <CalendarDays className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
                  <span>
                    {leaveData.start_date} → {leaveData.end_date}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">{leaveData.reason}</p>
              </div>
            ) : null}

            {isExpense && expenseData ? (
              <div className="space-y-3 rounded-xl border border-black/8 dark:border-white/10 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Total Claim
                  </span>
                  <span className="text-base font-bold text-[#c2185b] dark:text-[#f3b9c8]">
                    {expenseData.total_amount_inr}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{expenseData.original_description}</p>
                <div className="space-y-1.5 pt-2 border-t border-black/5 dark:border-white/10">
                  {expenseData.line_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        <Receipt className="h-3.5 w-3.5 text-[#c2185b] dark:text-[#f3b9c8]" />
                        {item.category} • {item.expense_date}
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {item.amount_inr}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Manager / Decision Remarks */}
            <div className="rounded-xl border border-black/8 dark:border-white/10 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Decision Remarks
              </h3>
              <p className="mt-1.5 text-sm text-foreground">
                {detail.manager_remarks || 'No manager remarks recorded.'}
              </p>
            </div>

            {/* Chronological Audit Timeline */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <FileClock className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
                <h3 className="text-sm font-semibold text-foreground">Audit Timeline</h3>
              </div>
              <div className="space-y-2.5">
                {detail.audit_logs.map((log, index) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.015] dark:bg-white/[0.025] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MonoBadge variant="sequence">
                          {String(index + 1).padStart(2, '0')}
                        </MonoBadge>
                        <span className="font-semibold text-foreground">{log.action}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-muted-foreground">
                      Transition: {log.previous_status ?? 'NEW'} → {log.new_status} • Actor:{' '}
                      <strong className="text-foreground">
                        {log.actor_name ?? log.actor_type}
                      </strong>
                    </p>
                    {log.reason ? (
                      <p className="mt-1 text-muted-foreground italic">{log.reason}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
