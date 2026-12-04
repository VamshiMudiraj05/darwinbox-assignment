import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileClock,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { ApiError } from '@/lib/api-client'
import {
  useLeaveBalanceQuery,
  useLeaveDetailQuery,
  useLeavePreviewQuery,
  useMyLeavesQuery,
  useSubmitLeaveMutation,
} from '@/services/leaves'
import type { LeaveType, RequestStatus } from '@/types/leave'

const LEAVE_TYPES: readonly LeaveType[] = ['ANNUAL', 'SICK', 'CASUAL', 'UNPAID']
const STATUS_FILTERS: readonly ('ALL' | RequestStatus)[] = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
]

function statusBadgeVariant(status: RequestStatus) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function LeavesPage() {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [leaveType, setLeaveType] = useState<LeaveType>('ANNUAL')
  const [reason, setReason] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL')
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [expandedLeaveId, setExpandedLeaveId] = useState<string | null>(null)

  const balanceQuery = useLeaveBalanceQuery()
  const previewQuery = useLeavePreviewQuery(startDate, endDate)
  const myLeavesQuery = useMyLeavesQuery()
  const detailQuery = useLeaveDetailQuery(expandedLeaveId)
  const submitMutation = useSubmitLeaveMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitMutation.isPending) {
      return
    }
    setFormError(null)
    setSuccessMsg(null)

    if (!startDate || !endDate) {
      setFormError('Please select both start and end dates.')
      return
    }
    if (reason.trim().length < 3) {
      setFormError('Please enter a brief reason (at least 3 characters).')
      return
    }

    try {
      const created = await submitMutation.mutateAsync({
        start_date: startDate,
        end_date: endDate,
        leave_type: leaveType,
        reason: reason.trim(),
      })
      setSuccessMsg(
        `Leave request submitted for ${created.calculated_working_days} working day(s). Balance reserved.`,
      )
      setStartDate('')
      setEndDate('')
      setReason('')
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else if (err instanceof Error) {
        setFormError(err.message)
      } else {
        setFormError('Unable to submit leave request.')
      }
    }
  }

  const bal = balanceQuery.data
  const preview = previewQuery.data
  const projectedRemaining =
    bal && preview && preview.is_valid ? bal.available_days - preview.working_days : null

  const allLeaves = myLeavesQuery.data ?? []
  const filteredLeaves =
    statusFilter === 'ALL' ? allLeaves : allLeaves.filter((item) => item.status === statusFilter)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Employee Self-Service • My Leave"
        title="Leave Requests & Balance"
        description="Weekends (Saturday & Sunday) are excluded automatically on the backend. Available days update atomically on submission, approval, and rejection."
      />

      {balanceQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          <span>Unable to load your leave balance right now.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void balanceQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {/* Balance Metrics */}
      <div className="grid gap-4 sm:grid-cols-4">
        <DashedCard delay={0.03}>
          <span className="font-mono text-xs text-muted-foreground">TOTAL ALLOCATED</span>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {balanceQuery.isLoading ? '—' : bal ? `${bal.total_allocated_days}d` : '—'}
          </div>
        </DashedCard>
        <DashedCard delay={0.06}>
          <span className="font-mono text-xs text-muted-foreground">USED DAYS</span>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {balanceQuery.isLoading ? '—' : bal ? `${bal.used_days}d` : '—'}
          </div>
        </DashedCard>
        <DashedCard delay={0.09}>
          <span className="font-mono text-xs text-muted-foreground">RESERVED PENDING</span>
          <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {balanceQuery.isLoading ? '—' : bal ? `${bal.reserved_pending_days}d` : '—'}
          </div>
        </DashedCard>
        <DashedCard delay={0.12}>
          <span className="font-mono text-xs text-[#c2185b] dark:text-[#f3b9c8]">AVAILABLE</span>
          <div className="mt-2 text-2xl font-bold text-[#c2185b] dark:text-[#f3b9c8]">
            {balanceQuery.isLoading ? '—' : bal ? `${bal.available_days}d` : '—'}
          </div>
        </DashedCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Submit Leave Request Form */}
        <div className="lg:col-span-5">
          <DashedCard className="p-6">
            <div className="mb-5">
              <MonoBadge className="mb-2">New Request</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Request Time Off
              </h2>
            </div>

            {formError ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            ) : null}

            {successMsg ? (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="leave-start"
                    className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Start Date
                  </label>
                  <input
                    id="leave-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="leave-end"
                    className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    End Date
                  </label>
                  <input
                    id="leave-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                  />
                </div>
              </div>

              {/* Backend Working-Day Preview */}
              {startDate && endDate ? (
                <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 text-xs">
                  {previewQuery.isFetching ? (
                    <span className="text-muted-foreground">Calculating working days...</span>
                  ) : preview ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">
                          Calculated Working Days
                        </span>
                        <MonoBadge variant="sequence">{preview.working_days} day(s)</MonoBadge>
                      </div>
                      <p className="text-muted-foreground">
                        {preview.total_calendar_days} calendar day(s) • {preview.weekend_days}{' '}
                        weekend day(s) excluded (Saturdays &amp; Sundays do not count)
                      </p>
                      {projectedRemaining !== null ? (
                        <p className="font-medium text-emerald-700 dark:text-emerald-300">
                          Remaining balance after submission: {projectedRemaining} day(s)
                        </p>
                      ) : null}
                      {!preview.is_valid && preview.validation_message ? (
                        <p className="font-medium text-red-600 dark:text-red-400">
                          {preview.validation_message}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="leave-type"
                  className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Leave Type
                </label>
                <select
                  id="leave-type"
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                >
                  {LEAVE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="leave-reason"
                  className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Reason
                </label>
                <textarea
                  id="leave-reason"
                  rows={3}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe the reason for your leave request..."
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                />
              </div>

              <Button
                type="submit"
                variant="rose"
                className="w-full"
                disabled={submitMutation.isPending}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitMutation.isPending ? 'Submitting...' : 'Submit Leave Request'}</span>
              </Button>
            </form>
          </DashedCard>
        </div>

        {/* Personal Leave History with Status Filters */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-instrument text-2xl font-semibold text-foreground">
              My Leave History
            </h2>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter leave status">
              {STATUS_FILTERS.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`glare-button px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    statusFilter === status
                      ? 'bg-[#c2185b] text-white shadow-xs'
                      : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {myLeavesQuery.isLoading ? (
            <DashedCard>
              <p className="text-sm text-muted-foreground">Loading leave history...</p>
            </DashedCard>
          ) : myLeavesQuery.isError ? (
            <DashedCard>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-red-600 dark:text-red-400">
                  Failed to load leave history.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void myLeavesQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            </DashedCard>
          ) : filteredLeaves.length > 0 ? (
            <div className="space-y-3.5">
              {filteredLeaves.map((item, idx) => {
                const isExpanded = expandedLeaveId === item.id
                return (
                  <DashedCard key={item.id} delay={idx * 0.03}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <MonoBadge variant="sequence">
                          {String(idx + 1).padStart(2, '0')}
                        </MonoBadge>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <MonoBadge>{item.leave_type}</MonoBadge>
                            <Badge variant={statusBadgeVariant(item.status)}>
                              {item.status === 'APPROVED' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : item.status === 'REJECTED' ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              {item.status}
                            </Badge>
                          </div>

                          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                            <CalendarDays className="h-3.5 w-3.5 text-[#c2185b] dark:text-[#f3b9c8]" />
                            <span>
                              {item.start_date} → {item.end_date} ({item.calculated_working_days}{' '}
                              working day{item.calculated_working_days === 1 ? '' : 's'})
                            </span>
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>

                          {item.manager_remarks ? (
                            <p className="mt-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-1.5 text-xs text-muted-foreground italic">
                              Manager remarks: {item.manager_remarks}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setExpandedLeaveId((prev) => (prev === item.id ? null : item.id))
                        }
                      >
                        <FileClock className="h-3.5 w-3.5" />
                        <span>{isExpanded ? 'Hide Audit' : 'Audit Trail'}</span>
                      </Button>
                    </div>

                    {isExpanded ? (
                      <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/10 space-y-2">
                        {detailQuery.isLoading ? (
                          <p className="text-xs text-muted-foreground">Loading audit trail...</p>
                        ) : detailQuery.data?.audit_logs ? (
                          detailQuery.data.audit_logs.map((log) => (
                            <div
                              key={log.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                            >
                              <span>
                                <strong className="text-foreground">{log.action}</strong> (
                                {log.previous_status ?? 'NEW'} → {log.new_status}) by{' '}
                                {log.actor_name ?? log.actor_type}
                              </span>
                              <span className="font-mono text-[11px]">
                                {new Date(log.created_at).toLocaleString()}
                              </span>
                            </div>
                          ))
                        ) : null}
                      </div>
                    ) : null}
                  </DashedCard>
                )
              })}
            </div>
          ) : (
            <DashedCard>
              <p className="text-sm text-muted-foreground">
                {statusFilter === 'ALL'
                  ? 'No leave requests submitted yet. Use the form to create your first request.'
                  : `No ${statusFilter.toLowerCase()} leave requests found.`}
              </p>
            </DashedCard>
          )}
        </div>
      </div>
    </div>
  )
}
