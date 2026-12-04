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
  useExpenseDetailQuery,
  useExtractExpenseMutation,
  useMyExpensesQuery,
  useSubmitExpenseMutation,
} from '@/services/expenses'
import type { ConfirmedExpenseItemInput, ExpenseCategory, ExpenseExtractResponse } from '@/types/expense'
import type { RequestStatus } from '@/types/leave'

const EXAMPLE_DESCRIPTIONS = [
  'I spent Rs 600 on lunch during a client meeting today.',
  'I paid Rs 2,000 for a cab to the client office yesterday.',
  'I spent Rs 700 on food and Rs 1,200 on travel today.',
  'I spent Rs 2,000 on travel on Monday and Rs 1,800 on travel on Tuesday.',
]

function statusBadgeVariant(status: RequestStatus) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function ExpensesPage() {
  const [description, setDescription] = useState('')
  const [extractResult, setExtractResult] = useState<ExpenseExtractResponse | null>(null)
  const [confirmedItems, setConfirmedItems] = useState<ConfirmedExpenseItemInput[]>([])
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
    setExtractError(null)
    setSubmitError(null)
    setSuccessMsg(null)

    if (description.trim().length < 3) {
      setExtractError('Please enter a plain-English expense description.')
      return
    }

    try {
      const preview = await extractMutation.mutateAsync(description.trim())
      setExtractResult(preview)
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
    const todayIso = new Date().toISOString().slice(0, 10)
    setConfirmedItems((prev) => [
      ...prev,
      { category: 'FOOD', expense_date: todayIso, amount: '', description: '' },
    ])
  }

  function handleUpdateItem(
    index: number,
    patch: Partial<ConfirmedExpenseItemInput>,
  ) {
    setConfirmedItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  function handleRemoveItem(index: number) {
    setConfirmedItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmitConfirmed() {
    setSubmitError(null)
    setSuccessMsg(null)

    if (confirmedItems.length === 0) {
      setSubmitError('At least one confirmed FOOD or TRAVEL item is required.')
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

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Employee Self-Service • Plain-English Expenses"
        title="Expense Claims & Policy Guard"
        description="Describe your FOOD or TRAVEL expenses in plain English. AI/fallback extraction prepares a preview for confirmation; deterministic backend rules enforce all daily caps and approval thresholds."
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
            Above INR 1,500 routes to manager approval
          </p>
        </DashedCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Extract & Confirm Workflow */}
        <div className="lg:col-span-6 space-y-5">
          <DashedCard className="p-6">
            <div className="mb-4">
              <MonoBadge className="mb-2">Step 1 • Untrusted Extraction</MonoBadge>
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
                  {extractMutation.isPending ? 'Extracting...' : 'Extract & Preview Items'}
                </span>
              </Button>
            </form>
          </DashedCard>

          {/* Step 2: Confirmation & Policy Validation */}
          {extractResult ? (
            <DashedCard delay={0.05} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <MonoBadge className="mb-1.5">Step 2 • Confirm &amp; Submit</MonoBadge>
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

              {extractResult.policy_preview_message ? (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    extractResult.policy_preview_valid
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  }`}
                >
                  {extractResult.policy_preview_message}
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
                      <label className="text-[10px] font-semibold uppercase text-muted-foreground">
                        Category
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) =>
                          handleUpdateItem(idx, { category: e.target.value as ExpenseCategory })
                        }
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2 py-1.5 text-xs"
                      >
                        <option value="FOOD">FOOD</option>
                        <option value="TRAVEL">TRAVEL</option>
                      </select>
                    </div>
                    <div className="col-span-4 space-y-1">
                      <label className="text-[10px] font-semibold uppercase text-muted-foreground">
                        Date
                      </label>
                      <input
                        type="date"
                        value={item.expense_date}
                        onChange={(e) => handleUpdateItem(idx, { expense_date: e.target.value })}
                        className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <label className="text-[10px] font-semibold uppercase text-muted-foreground">
                        INR
                      </label>
                      <input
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={handleAddEmptyRow}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Line Item</span>
                </Button>

                <Button
                  type="button"
                  variant="rose"
                  size="sm"
                  disabled={submitMutation.isPending || confirmedItems.length === 0}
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
          <div className="flex items-center justify-between">
            <h2 className="font-instrument text-2xl font-semibold text-foreground">
              My Expense Claims
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              {myExpensesQuery.data?.length ?? 0} claim(s)
            </span>
          </div>

          {myExpensesQuery.isLoading ? (
            <DashedCard>
              <p className="text-sm text-muted-foreground">Loading expense history...</p>
            </DashedCard>
          ) : myExpensesQuery.data && myExpensesQuery.data.length > 0 ? (
            <div className="space-y-3.5">
              {myExpensesQuery.data.map((claim, idx) => {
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
                No expense claims submitted yet. Describe an expense on the left to begin.
              </p>
            </DashedCard>
          )}
        </div>
      </div>
    </div>
  )
}
