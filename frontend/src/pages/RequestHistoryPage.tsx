import { useMemo, useState } from 'react'
import { AlertCircle, Eye, RefreshCw, Search } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { RequestDetailModal } from '@/components/requests/RequestDetailModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { buildUnifiedRequestRows, type UnifiedRequestType } from '@/lib/request-history'
import { useMyExpensesQuery, useTeamExpensesQuery } from '@/services/expenses'
import { useMyLeavesQuery, useTeamLeavesQuery } from '@/services/leaves'
import type { RequestStatus } from '@/types/leave'

const STATUS_OPTIONS: readonly ('ALL' | RequestStatus)[] = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
]
const TYPE_OPTIONS: readonly ('ALL' | UnifiedRequestType)[] = ['ALL', 'LEAVE', 'EXPENSE']

function statusVariant(status: RequestStatus) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function RequestHistoryPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | UnifiedRequestType>('ALL')
  const [selected, setSelected] = useState<{ id: string; type: UnifiedRequestType } | null>(null)

  const myLeavesQuery = useMyLeavesQuery()
  const myExpensesQuery = useMyExpensesQuery()
  const teamLeavesQuery = useTeamLeavesQuery(isManager)
  const teamExpensesQuery = useTeamExpensesQuery(isManager)

  const unifiedRows = useMemo(
    () =>
      buildUnifiedRequestRows(
        isManager ? teamLeavesQuery.data : myLeavesQuery.data,
        isManager ? teamExpensesQuery.data : myExpensesQuery.data,
      ),
    [
      isManager,
      teamLeavesQuery.data,
      myLeavesQuery.data,
      teamExpensesQuery.data,
      myExpensesQuery.data,
    ],
  )

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return unifiedRows.filter((row) => {
      if (typeFilter !== 'ALL' && row.type !== typeFilter) return false
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false
      if (q && !row.searchableText.includes(q)) return false
      return true
    })
  }, [unifiedRows, typeFilter, statusFilter, searchQuery])

  const isLoading = isManager
    ? teamLeavesQuery.isLoading || teamExpensesQuery.isLoading
    : myLeavesQuery.isLoading || myExpensesQuery.isLoading
  const isError = isManager
    ? teamLeavesQuery.isError || teamExpensesQuery.isError
    : myLeavesQuery.isError || myExpensesQuery.isError

  function retryAll() {
    if (isManager) {
      void teamLeavesQuery.refetch()
      void teamExpensesQuery.refetch()
    } else {
      void myLeavesQuery.refetch()
      void myExpensesQuery.refetch()
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={isManager ? 'Team Audit Archive' : 'Unified Audit Archive'}
        title={isManager ? 'Team Request History' : 'Request History'}
        description={
          isManager
            ? 'Search and filter all leave and expense requests across your assigned employees.'
            : 'Search and filter all submitted leave and expense requests. Click any row to inspect decision remarks and the immutable audit timeline.'
        }
      />

      {/* Search & Filter Toolbar */}
      <DashedCard className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isManager
                  ? 'Search by employee, reason, category, or date...'
                  : 'Search by reason, category, date, or remarks...'
              }
              aria-label="Search requests"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] pl-9 pr-3.5 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5" role="group" aria-label="Filter by type">
              {TYPE_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`glare-button px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    typeFilter === t
                      ? 'bg-[#242424] text-white dark:bg-white dark:text-black'
                      : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="Filter by status">
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`glare-button px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    statusFilter === s
                      ? 'bg-[#c2185b] text-white'
                      : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </DashedCard>

      {isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Failed to load request history.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={retryAll}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      <DashedCard className="p-6">
        {isLoading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading unified request history...</p>
        ) : filteredRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-black/8 dark:border-white/10 text-[11px] font-mono uppercase text-muted-foreground">
                  {isManager ? <th className="py-2.5 pr-3">Employee</th> : null}
                  <th className="py-2.5 pr-3">Type</th>
                  <th className="py-2.5 pr-3">Details</th>
                  <th className="py-2.5 pr-3">Volume</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Submitted</th>
                  <th className="py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/8">
                {filteredRows.map((row) => (
                  <tr
                    key={`${row.type}-${row.id}`}
                    onClick={() => setSelected({ id: row.id, type: row.type })}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    {isManager ? (
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-foreground">
                          {row.employeeName ?? row.employeeId}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {row.department ?? ''}
                        </p>
                      </td>
                    ) : null}
                    <td className="py-3 pr-3">
                      <MonoBadge>{row.type}</MonoBadge>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-foreground">{row.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{row.subtitle}</p>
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
                          setSelected({ id: row.id, type: row.type })
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Details</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">
            No matching requests found for your current search and filters.
          </p>
        )}
      </DashedCard>

      <RequestDetailModal
        requestId={selected?.id ?? null}
        requestType={selected?.type ?? null}
        canReview={isManager}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}
