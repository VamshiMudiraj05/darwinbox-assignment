import { useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { RequestDetailModal } from '@/components/requests/RequestDetailModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { buildUnifiedRequestRows, type UnifiedRequestType } from '@/lib/request-history'
import { usePendingExpensesQuery } from '@/services/expenses'
import { usePendingLeavesQuery } from '@/services/leaves'

type InboxTab = 'ALL' | 'LEAVE' | 'EXPENSE'

export function ApprovalsPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const pendingLeavesQuery = usePendingLeavesQuery(isManager)
  const pendingExpensesQuery = usePendingExpensesQuery(isManager)

  const [activeTab, setActiveTab] = useState<InboxTab>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL')
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [selected, setSelected] = useState<{ id: string; type: UnifiedRequestType } | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const unifiedPending = useMemo(
    () =>
      buildUnifiedRequestRows(
        pendingLeavesQuery.data ?? [],
        pendingExpensesQuery.data ?? [],
      ),
    [pendingLeavesQuery.data, pendingExpensesQuery.data],
  )

  const departments = useMemo(() => {
    const unique = new Set<string>()
    for (const row of unifiedPending) {
      if (row.department) unique.add(row.department)
    }
    return ['ALL', ...Array.from(unique).sort()]
  }, [unifiedPending])

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = unifiedPending.filter((row) => {
      if (activeTab !== 'ALL' && row.type !== activeTab) return false
      if (departmentFilter !== 'ALL' && row.department !== departmentFilter) return false
      if (q) {
        const matchesName = (row.employeeName ?? '').toLowerCase().includes(q)
        const matchesCode = (row.employeeCode ?? '').toLowerCase().includes(q)
        const matchesId = row.id.toLowerCase().includes(q)
        if (!matchesName && !matchesCode && !matchesId) return false
      }
      return true
    })

    return filtered.sort((a, b) => {
      const diff = new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      return sortOrder === 'asc' ? diff : -diff
    })
  }, [unifiedPending, activeTab, departmentFilter, searchQuery, sortOrder])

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

  const isLoading = pendingLeavesQuery.isLoading || pendingExpensesQuery.isLoading
  const isError = pendingLeavesQuery.isError || pendingExpensesQuery.isError

  const leaveCount = unifiedPending.filter((r) => r.type === 'LEAVE').length
  const expenseCount = unifiedPending.filter((r) => r.type === 'EXPENSE').length

  function refreshAll() {
    void pendingLeavesQuery.refetch()
    void pendingExpensesQuery.refetch()
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manager Workbench • Approval Inbox"
        title="Approval Inbox"
        description="Unified pending leave and expense queue strictly scoped to your assigned direct reports. Inspect each request to review policies and audit logs before confirming a decision."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Queue</span>
          </Button>
        }
      />

      {successMsg ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Unable to load pending requests.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Tabs + Search + Filters */}
      <DashedCard className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Approval inbox tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ALL'}
              onClick={() => setActiveTab('ALL')}
              className={`glare-button px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-[#c2185b] text-white shadow-xs'
                  : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
              }`}
            >
              All Requests ({unifiedPending.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'LEAVE'}
              onClick={() => setActiveTab('LEAVE')}
              className={`glare-button px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'LEAVE'
                  ? 'bg-[#c2185b] text-white shadow-xs'
                  : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
              }`}
            >
              Leave Requests ({leaveCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'EXPENSE'}
              onClick={() => setActiveTab('EXPENSE')}
              className={`glare-button px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'EXPENSE'
                  ? 'bg-[#c2185b] text-white shadow-xs'
                  : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground hover:text-foreground'
              }`}
            >
              Expense Claims ({expenseCount})
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-7">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by employee name, employee ID, or request ID..."
              aria-label="Search approval inbox"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] pl-9 pr-3.5 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3 py-2 text-sm text-foreground focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none"
            >
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === 'ALL' ? 'All Departments' : dept}
                </option>
              ))}
            </select>
          </div>
        </div>
      </DashedCard>

      {/* Pending Requests Table */}
      <DashedCard className="p-6">
        {isLoading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading pending requests...</p>
        ) : filteredRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-black/8 dark:border-white/10 text-[11px] font-mono uppercase text-muted-foreground">
                  <th className="py-2.5 pr-3">Employee</th>
                  <th className="py-2.5 pr-3">Department</th>
                  <th className="py-2.5 pr-3">Type</th>
                  <th className="py-2.5 pr-3">Requested</th>
                  <th className="py-2.5 pr-3">Submitted</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/8">
                {filteredRows.map((row) => (
                  <tr
                    key={`${row.type}-${row.id}`}
                    onClick={() => setSelected({ id: row.id, type: row.type })}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-foreground">
                        {row.employeeName ?? row.employeeId}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {row.employeeCode ?? row.id.slice(0, 8)}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <Badge variant="secondary">{row.department ?? '—'}</Badge>
                    </td>
                    <td className="py-3 pr-3">
                      <MonoBadge>{row.type}</MonoBadge>
                    </td>
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#c2185b] dark:text-[#f3b9c8] whitespace-nowrap">
                      {row.amountOrDays}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {new Date(row.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-3">
                      <Badge variant="warning">{row.status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        type="button"
                        variant="rose"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelected({ id: row.id, type: row.type })
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect &amp; Decide</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">
            {unifiedPending.length === 0
              ? 'All caught up! No pending requests from your assigned team.'
              : 'No pending requests match your search and filters.'}
          </p>
        )}
      </DashedCard>

      <RequestDetailModal
        requestId={selected?.id ?? null}
        requestType={selected?.type ?? null}
        canReview={true}
        onDecisionSuccess={(msg) => setSuccessMsg(msg)}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}
