import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileClock,
  Receipt,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { ApiError } from '@/lib/api-client'
import type { UnifiedRequestType } from '@/lib/request-history'
import {
  useApproveExpenseMutation,
  useExpenseDetailQuery,
  useRejectExpenseMutation,
} from '@/services/expenses'
import {
  useApproveLeaveMutation,
  useLeaveDetailQuery,
  useRejectLeaveMutation,
} from '@/services/leaves'
import type { RequestStatus } from '@/types/leave'

interface RequestDetailModalProps {
  requestId: string | null
  requestType: UnifiedRequestType | null
  canReview?: boolean
  onDecisionSuccess?: (message: string) => void
  onClose: () => void
}

function statusVariant(status: RequestStatus) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

function RequestDetailModalBody({
  requestId,
  requestType,
  canReview,
  onDecisionSuccess,
  onClose,
}: {
  requestId: string
  requestType: UnifiedRequestType
  canReview: boolean
  onDecisionSuccess?: (message: string) => void
  onClose: () => void
}) {
  const isLeave = requestType === 'LEAVE'
  const leaveDetail = useLeaveDetailQuery(isLeave ? requestId : null)
  const expenseDetail = useExpenseDetailQuery(!isLeave ? requestId : null)

  const approveLeaveMutation = useApproveLeaveMutation()
  const rejectLeaveMutation = useRejectLeaveMutation()
  const approveExpenseMutation = useApproveExpenseMutation()
  const rejectExpenseMutation = useRejectExpenseMutation()

  const [remarks, setRemarks] = useState('')
  const [pendingAction, setPendingAction] = useState<'APPROVE' | 'REJECT' | null>(null)
  const [decisionError, setDecisionError] = useState<string | null>(null)

  const isLoading = isLeave ? leaveDetail.isLoading : expenseDetail.isLoading
  const isError = isLeave ? leaveDetail.isError : expenseDetail.isError
  const leaveData = leaveDetail.data
  const expenseData = expenseDetail.data
  const detail = isLeave ? leaveData : expenseData

  const isMutating =
    approveLeaveMutation.isPending ||
    rejectLeaveMutation.isPending ||
    approveExpenseMutation.isPending ||
    rejectExpenseMutation.isPending

  async function handleConfirmDecision() {
    if (!detail || !pendingAction || isMutating) {
      return
    }
    setDecisionError(null)

    if (pendingAction === 'REJECT' && !remarks.trim()) {
      setDecisionError('A rejection reason is required before rejecting this request.')
      return
    }

    try {
      if (isLeave) {
        if (pendingAction === 'APPROVE') {
          await approveLeaveMutation.mutateAsync({ leaveId: detail.id, remarks })
          await leaveDetail.refetch()
          onDecisionSuccess?.('Leave request approved and employee balance updated.')
        } else {
          await rejectLeaveMutation.mutateAsync({ leaveId: detail.id, remarks })
          await leaveDetail.refetch()
          onDecisionSuccess?.('Leave request rejected and reserved balance released.')
        }
      } else if (pendingAction === 'APPROVE') {
        await approveExpenseMutation.mutateAsync({ claimId: detail.id, remarks })
        await expenseDetail.refetch()
        onDecisionSuccess?.('Expense claim approved after policy revalidation.')
      } else {
        await rejectExpenseMutation.mutateAsync({ claimId: detail.id, remarks })
        await expenseDetail.refetch()
        onDecisionSuccess?.('Expense claim rejected.')
      }
      setPendingAction(null)
    } catch (err) {
      if (err instanceof ApiError) {
        setDecisionError(err.message)
        if (err.status === 409) {
          void (isLeave ? leaveDetail.refetch() : expenseDetail.refetch())
        }
      } else if (err instanceof Error) {
        setDecisionError(err.message)
      } else {
        setDecisionError('Unable to process decision.')
      }
    }
  }

  const policyValidationReason =
    expenseData?.policy_validation_result &&
    typeof expenseData.policy_validation_result.reason === 'string'
      ? expenseData.policy_validation_result.reason
      : null

  return (
    <div
      className="relative h-full w-full max-w-xl overflow-y-auto bg-white dark:bg-[#141414] border-l border-black/10 dark:border-white/10 p-6 sm:p-7 shadow-2xl"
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
        <div className="mt-5 space-y-5">
          {detail.employee ? (
            <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
                  <span className="text-sm font-semibold text-foreground">
                    {detail.employee.full_name}
                  </span>
                </div>
                <Badge variant="secondary">{detail.employee.department}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {detail.employee.employee_id} • {detail.employee.designation}
              </p>
            </div>
          ) : null}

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
            {!isLeave && expenseData ? <MonoBadge>{expenseData.approval_method}</MonoBadge> : null}
            <span className="font-mono text-[11px] text-muted-foreground">ID: {detail.id}</span>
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

          {isLeave && leaveData ? (
            <div className="space-y-3 rounded-xl border border-black/8 dark:border-white/10 p-4">
              <div className="flex items-center justify-between">
                <MonoBadge>{leaveData.leave_type}</MonoBadge>
                <span className="font-mono text-xs font-semibold text-[#c2185b] dark:text-[#f3b9c8]">
                  {leaveData.calculated_working_days} working day(s) (weekends excluded)
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <CalendarDays className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
                <span>
                  {leaveData.start_date} → {leaveData.end_date}
                </span>
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">{leaveData.reason}</p>

              {leaveData.employee_balance ? (
                <div className="mt-2 pt-3 border-t border-black/5 dark:border-white/10 grid grid-cols-4 gap-2 text-center text-xs">
                  <div>
                    <p className="text-[10px] text-muted-foreground">ALLOCATED</p>
                    <p className="font-mono font-semibold">
                      {leaveData.employee_balance.total_allocated_days}d
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">USED</p>
                    <p className="font-mono font-semibold">
                      {leaveData.employee_balance.used_days}d
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">RESERVED</p>
                    <p className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {leaveData.employee_balance.reserved_pending_days}d
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">AVAILABLE</p>
                    <p className="font-mono font-semibold text-[#c2185b] dark:text-[#f3b9c8]">
                      {leaveData.employee_balance.available_days}d
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {!isLeave && expenseData ? (
            <div className="space-y-3 rounded-xl border border-black/8 dark:border-white/10 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Claim
                </span>
                <span className="text-base font-bold text-[#c2185b] dark:text-[#f3b9c8]">
                  {expenseData.total_amount_inr}
                </span>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Original Description
                </p>
                <p className="mt-0.5 text-xs text-foreground">
                  {expenseData.original_description}
                </p>
              </div>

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

              {policyValidationReason ? (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{policyValidationReason}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {canReview && detail.status === 'PENDING' ? (
            <div className="rounded-xl border border-[#f3b9c8] dark:border-[#c2185b]/50 bg-[#fdf0f4]/50 dark:bg-[#25181f]/50 p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#c2185b] dark:text-[#f3b9c8]">
                Manager Decision
              </h3>

              {decisionError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{decisionError}</span>
                </div>
              ) : null}

              <textarea
                rows={2}
                maxLength={1000}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Approval remarks (optional) or rejection reason (required)..."
                aria-label="Decision remarks"
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-xs text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
              />

              {pendingAction === null ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="rose"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => {
                      setDecisionError(null)
                      setPendingAction('APPROVE')
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => {
                      setDecisionError(null)
                      setPendingAction('REJECT')
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </Button>
                </div>
              ) : (
                <div className="rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#18181b] p-3 space-y-2">
                  <p className="text-xs font-medium text-foreground">
                    {pendingAction === 'APPROVE'
                      ? 'Confirm approving this request? Policies and balances will update atomically.'
                      : 'Confirm rejecting this request? A rejection reason is required.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={pendingAction === 'APPROVE' ? 'rose' : 'destructive'}
                      size="sm"
                      disabled={isMutating}
                      onClick={() => void handleConfirmDecision()}
                    >
                      <span>
                        {isMutating
                          ? 'Processing...'
                          : pendingAction === 'APPROVE'
                            ? 'Confirm Approval'
                            : 'Confirm Rejection'}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => setPendingAction(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-black/8 dark:border-white/10 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Decision Remarks
              </h3>
              <p className="mt-1.5 text-sm text-foreground">
                {detail.manager_remarks || 'No manager remarks recorded.'}
              </p>
            </div>
          )}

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
                      <Badge variant={log.actor_type === 'SYSTEM' ? 'outline' : 'secondary'}>
                        {log.actor_type}
                      </Badge>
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
  )
}

export function RequestDetailModal({
  requestId,
  requestType,
  canReview = false,
  onDecisionSuccess,
  onClose,
}: RequestDetailModalProps) {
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

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Request Details"
      onClick={onClose}
    >
      <RequestDetailModalBody
        key={`${requestType}:${requestId}`}
        requestId={requestId}
        requestType={requestType}
        canReview={canReview}
        onDecisionSuccess={onDecisionSuccess}
        onClose={onClose}
      />
    </div>,
    document.body,
  )
}
