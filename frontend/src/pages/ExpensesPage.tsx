import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileClock,
  Plus,
  Receipt,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { ApiError } from '@/lib/api-client'
import {
  AUTO_APPROVAL_THRESHOLD_PAISE,
  FOOD_DAILY_CAP_PAISE,
  formatPaiseToInr,
  parseInrToPaise,
  TRAVEL_DAILY_CAP_PAISE,
} from '@/lib/money'
import {
  useExpenseDetailQuery,
  useExtractExpenseMutation,
  useMyExpensesQuery,
  useSubmitExpenseMutation,
} from '@/services/expenses'
import type {
  ConfirmedExpenseItemInput,
  ExpenseCategory,
  ExpenseExtractResponse,
} from '@/types/expense'
import type { RequestStatus } from '@/types/leave'

const EXAMPLE_DESCRIPTIONS = [
  'I spent Rs 600 on lunch during a client meeting today.',
  'I paid Rs 2,000 for a cab to the client office yesterday.',
  'I spent Rs 700 on food and Rs 1,200 on travel today.',
  'I spent Rs 2,000 on travel on Monday and Rs 1,800 on travel on Tuesday.',
]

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

function evaluateConfirmedItemsPreview(items: ConfirmedExpenseItemInput[]) {
  if (items.length === 0) {
    return {
      totalPaise: 0,
      hasInvalidAmount: false,
      dailyExceededMsg: null as string | null,
      eligibleForAutoApproval: false,
    }
  }

  const grouped = new Map<string, { category: ExpenseCategory; date: string; paise: number }>()
  let totalPaise = 0

  for (const item of items) {
    const paise = parseInrToPaise(item.amount)
    if (paise === null) {
      return {
        totalPaise: 0,
        hasInvalidAmount: true,
        dailyExceededMsg: 'Enter a valid positive INR amount for each line item.',
        eligibleForAutoApproval: false,
      }
    }
    totalPaise += paise
    const key = `${item.category}:${item.expense_date}`
    const current = grouped.get(key)
    grouped.set(key, {
      category: item.category,
      date: item.expense_date,
      paise: (current?.paise ?? 0) + paise,
    })
  }

  for (const entry of grouped.values()) {
    const cap = entry.category === 'FOOD' ? FOOD_DAILY_CAP_PAISE : TRAVEL_DAILY_CAP_PAISE
    if (entry.paise > cap) {
      return {
        totalPaise,
        hasInvalidAmount: false,
        dailyExceededMsg: `${entry.category} total on ${entry.date} (${formatPaiseToInr(entry.paise)}) exceeds the daily cap of ${formatPaiseToInr(cap)}.`,
        eligibleForAutoApproval: false,
      }
    }
  }

  return {
    totalPaise,
    hasInvalidAmount: false,
    dailyExceededMsg: null,
    eligibleForAutoApproval: totalPaise <= AUTO_APPROVAL_THRESHOLD_PAISE,
  }
}

export function ExpensesPage() {
  const [description, setDescription] = useState('')
  const [extractResult, setExtractResult] = useState<ExpenseExtractResponse | null>(null)
  const [confirmedItems, setConfirmedItems] = useState<ConfirmedExpenseItemInput[]>([])
  const [hasEditedItems, setHasEditedItems] = useState(false)
  const [isConfirmed, setIsConfirmed] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL')
  const [extractError, setExtractError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [expandedClaimId, setExpandedClaimId] = useState<string | null>(null)

  const extractMutation = useExtractExpenseMutation()
  const submitMutation = useSubmitExpenseMutation()
  const myExpensesQuery = useMyExpensesQuery()
  const detailQuery = useExpenseDetailQuery(expandedClaimId)

  async function handleExtract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (extractMutation.isPending) {
      return
    }
    setExtractError(null)
    setSubmitError(null)
    setSuccessMsg(null)
    setIsConfirmed(false)

    if (description.trim().length < 3) {
      setExtractError('Please enter a plain-English expense description.')
      return
    }

    try {
      const preview = await extractMutation.mutateAsync(description.trim())
      setExtractResult(preview)
      setHasEditedItems(false)
      setConfirmedItems(
        preview.items.map((item) => ({
          category: item.category,
          expense_date: item.expense_date,
          amount: item.amount_inr,
          description: '',
        })),
      )
    } catch (err) {
      if (err instanceof ApiError) {
        setExtractError(err.message)
      } else if (err instanceof Error) {
        setExtractError(err.message)
      } else {
        setExtractError('Unable to extract expense details.')
      }
    }
  }

  function handleAddEmptyRow() {
    const now = new Date()
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    setHasEditedItems(true)
    setIsConfirmed(false)
    setConfirmedItems((prev) => [
      ...prev,
      { category: 'FOOD', expense_date: todayIso, amount: '', description: '' },
    ])
  }

  function handleUpdateItem(index: number, patch: Partial<ConfirmedExpenseItemInput>) {
    setHasEditedItems(true)
    setIsConfirmed(false)
    setConfirmedItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  function handleRemoveItem(index: number) {
    setHasEditedItems(true)
    setIsConfirmed(false)
    setConfirmedItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmitConfirmed() {
    if (submitMutation.isPending || !isConfirmed) {
      return
    }
    setSubmitError(null)
    setSuccessMsg(null)

    if (confirmedItems.length === 0) {
      setSubmitError('At least one confirmed FOOD or TRAVEL item is required.')
      return
    }
    if (liveEval.hasInvalidAmount) {
      setSubmitError('Please enter a valid positive INR amount (max 2 decimal places) for every item.')
      return
    }

    try {
      const created = await submitMutation.mutateAsync({
        original_description: description.trim(),
        items: confirmedItems.map((item) => ({
          category: item.category,
          expense_date: item.expense_date,
          amount: item.amount.trim(),
          description: item.description?.trim() || null,
        })),
      })

      setSuccessMsg(
        created.approval_method === 'AUTO'
          ? `Claim of ${created.total_amount_inr} automatically APPROVED by policy engine.`
          : `Claim of ${created.total_amount_inr} submitted as PENDING for manager approval.`,
      )
      setDescription('')
      setExtractResult(null)
      setConfirmedItems([])
      setIsConfirmed(false)
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message)
      } else if (err instanceof Error) {
        setSubmitError(err.message)
      } else {
        setSubmitError('Unable to submit expense claim.')
      }
    }
  }

  const liveEval = evaluateConfirmedItemsPreview(confirmedItems)
  const allClaims = myExpensesQuery.data ?? []
  const filteredClaims =
    statusFilter === 'ALL' ? allClaims : allClaims.filter((c) => c.status === statusFilter)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Employee Self-Service • My Expenses"
        title="Expense Claims & Policy Guard"
        description="Describe your FOOD or TRAVEL expenses in plain English. Review and confirm extracted details before submission; deterministic backend rules enforce all daily caps and approval thresholds."
      />

      {/* Policy Limits Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <DashedCard delay={0.03}>
          <span className="font-mono text-xs text-muted-foreground">FOOD DAILY CAP</span>
          <div className="mt-2 text-2xl font-bold text-foreground">INR 800.00</div>
          <p className="mt-1 text-xs text-muted-foreground">Per employee, per expense date</p>
        </DashedCard>
        <DashedCard delay={0.06}>
          <span className="font-mono text-xs text-muted-foreground">TRAVEL DAILY CAP</span>
          <div className="mt-2 text-2xl font-bold text-foreground">INR 2,500.00</div>
          <p className="mt-1 text-xs text-muted-foreground">Per employee, per expense date</p>
        </DashedCard>
        <DashedCard delay={0.09}>
          <span className="font-mono text-xs text-[#c2185b] dark:text-[#f3b9c8]">
            AUTO-APPROVAL THRESHOLD
          </span>
          <div className="mt-2 text-2xl font-bold text-[#c2185b] dark:text-[#f3b9c8]">
            ≤ INR 1,500.00
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Valid claims above INR 1,500 require manager approval
          </p>
        </DashedCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Extract & Confirm Workflow */}
        <div className="lg:col-span-6 space-y-5">
          <DashedCard className="p-6">
            <div className="mb-4">
              <MonoBadge className="mb-2">Step 1 • Extract Details</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Describe Your Expense
              </h2>
            </div>

            {extractError ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{extractError}</span>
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

            <form onSubmit={handleExtract} className="space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="expense-description"
                  className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Plain-English Description
                </label>
                <textarea
                  id="expense-description"
                  rows={3}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. I spent Rs 700 on food and Rs 1,200 on travel today."
                  className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3.5 py-2.5 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_DESCRIPTIONS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setDescription(sample)}
                    className="rounded-full border border-black/10 dark:border-white/15 px-2.5 py-1 text-[11px] text-muted-foreground hover:border-[#c2185b] hover:text-foreground transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <Button
                type="submit"
                variant="rose"
                className="w-full"
                disabled={extractMutation.isPending}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {extractMutation.isPending ? 'Extracting...' : 'Extract Expense Details'}
                </span>
              </Button>
            </form>
          </DashedCard>

          {/* Step 2: Confirmation & Deterministic Policy Preview */}
          {extractResult ? (
            <DashedCard delay={0.05} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <MonoBadge className="mb-1.5">Step 2 • Review &amp; Confirm</MonoBadge>
                  <h3 className="font-instrument text-2xl font-semibold text-foreground">
                    Confirm Extracted Line Items
                  </h3>
                </div>
                <Badge variant="outline">{extractResult.extractor_used}</Badge>
              </div>

              {extractResult.warnings.length > 0 ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  {extractResult.warnings.map((w) => (
                    <p key={w}>• {w}</p>
                  ))}
                </div>
              ) : null}

              {submitError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              <div className="space-y-3">
                {confirmedItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-end rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3"
                  >
                    <div className="col-span-4 space-y-1">
                      <label
                        htmlFor={`expense-category-${idx}`}
                        className="text-[10px] font-semibold uppercase text-muted-foreground"
                      >
                        Category
                      </label>
                      <select
                        id={`expense-category-${idx}`}
                        value={item.category}
                        onChange={(e) =>
                          handleUpdateItem(idx, { category: e.target.value as ExpenseCategory })
                        }
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2 py-1.5 text-xs"
                      >
                        <option value="FOOD">FOOD (≤ ₹800/d)</option>
                        <option value="TRAVEL">TRAVEL (≤ ₹2,500/d)</option>
                      </select>
                    </div>
                    <div className="col-span-4 space-y-1">
                      <label
                        htmlFor={`expense-date-${idx}`}
                        className="text-[10px] font-semibold uppercase text-muted-foreground"
                      >
                        Date
                      </label>
                      <input
                        id={`expense-date-${idx}`}
                        type="date"
                        value={item.expense_date}
                        onChange={(e) => handleUpdateItem(idx, { expense_date: e.target.value })}
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <label
                        htmlFor={`expense-amount-${idx}`}
                        className="text-[10px] font-semibold uppercase text-muted-foreground"
                      >
                        INR
                      </label>
                      <input
                        id={`expense-amount-${idx}`}
                        type="text"
                        value={item.amount}
                        onChange={(e) => handleUpdateItem(idx, { amount: e.target.value })}
                        placeholder="600.00"
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label="Remove item"
                        className="p-1.5 text-muted-foreground hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Total & Deterministic Policy Outcome Preview */}
              {confirmedItems.length > 0 ? (
                <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">Total Claim Amount</span>
                    <span className="font-mono text-sm font-bold text-[#c2185b] dark:text-[#f3b9c8]">
                      {liveEval.hasInvalidAmount ? 'Invalid amount' : formatPaiseToInr(liveEval.totalPaise)}
                    </span>
                  </div>
                  {liveEval.dailyExceededMsg ? (
                    <p className="font-medium text-red-600 dark:text-red-400">
                      {liveEval.dailyExceededMsg}
                    </p>
                  ) : !hasEditedItems &&
                    !extractResult.policy_preview_valid &&
                    extractResult.policy_preview_message ? (
                    <p className="font-medium text-red-600 dark:text-red-400">
                      {extractResult.policy_preview_message}
                    </p>
                  ) : (
                    <p className="text-emerald-700 dark:text-emerald-300 font-medium">
                      {liveEval.eligibleForAutoApproval
                        ? 'Eligible for automatic approval (total ≤ INR 1,500.00 and within daily limits).'
                        : 'Eligible for submission — routes to manager approval (total > INR 1,500.00).'}
                    </p>
                  )}
                </div>
              ) : null}

              {/* Explicit Confirmation Required Before Final Submission */}
              {confirmedItems.length > 0 ? (
                <label className="flex items-start gap-2.5 rounded-xl border border-black/8 dark:border-white/10 p-3 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isConfirmed}
                    onChange={(e) => setIsConfirmed(e.target.checked)}
                    className="mt-0.5 accent-[#c2185b]"
                  />
                  <span>
                    I confirm that the extracted categories, dates, and INR amounts above are
                    accurate and ready for backend policy validation.
                  </span>
                </label>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={handleAddEmptyRow}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Line Item</span>
                </Button>

                <Button
                  type="button"
                  variant="rose"
                  size="sm"
                  disabled={
                    submitMutation.isPending || confirmedItems.length === 0 || !isConfirmed
                  }
                  onClick={() => void handleSubmitConfirmed()}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {submitMutation.isPending ? 'Submitting...' : 'Confirm & Submit Claim'}
                  </span>
                </Button>
              </div>
            </DashedCard>
          ) : null}
        </div>

        {/* Right: Employee Expense History */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-instrument text-2xl font-semibold text-foreground">
              My Expense Claims
            </h2>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter expense status">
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

          {myExpensesQuery.isLoading ? (
            <DashedCard>
              <p className="text-sm text-muted-foreground">Loading expense history...</p>
            </DashedCard>
          ) : myExpensesQuery.isError ? (
            <DashedCard>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-red-600 dark:text-red-400">
                  Failed to load expense claims.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void myExpensesQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            </DashedCard>
          ) : filteredClaims.length > 0 ? (
            <div className="space-y-3.5">
              {filteredClaims.map((claim, idx) => {
                const isExpanded = expandedClaimId === claim.id
                return (
                  <DashedCard key={claim.id} delay={idx * 0.03}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <MonoBadge variant="sequence">
                          {String(idx + 1).padStart(2, '0')}
                        </MonoBadge>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-foreground">
                              {claim.total_amount_inr}
                            </span>
                            <Badge variant={statusBadgeVariant(claim.status)}>
                              {claim.status === 'APPROVED' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : claim.status === 'REJECTED' ? (
                                <XCircle className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              {claim.status}
                            </Badge>
                            <MonoBadge>{claim.approval_method}</MonoBadge>
                          </div>

                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {claim.original_description}
                          </p>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {claim.line_items.map((li) => (
                              <span
                                key={li.id}
                                className="inline-flex items-center gap-1 rounded-md bg-black/5 dark:bg-white/8 px-2 py-0.5 font-mono text-[11px] text-foreground"
                              >
                                <Receipt className="h-3 w-3 text-[#c2185b] dark:text-[#f3b9c8]" />
                                {li.category} • {li.expense_date} • {li.amount_inr}
                              </span>
                            ))}
                          </div>

                          {claim.manager_remarks ? (
                            <p className="mt-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-1.5 text-xs text-muted-foreground italic">
                              Manager remarks: {claim.manager_remarks}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setExpandedClaimId((prev) => (prev === claim.id ? null : claim.id))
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
                  ? 'No expense claims submitted yet. Describe an expense on the left to begin.'
                  : `No ${statusFilter.toLowerCase()} expense claims found.`}
              </p>
            </DashedCard>
          )}
        </div>
      </div>
    </div>
  )
}
