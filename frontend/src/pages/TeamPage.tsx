import { useMemo, useState } from 'react'
import { AlertCircle, Eye, History, ShieldAlert, Users } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { RequestDetailModal } from '@/components/requests/RequestDetailModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { buildUnifiedRequestRows, type UnifiedRequestType } from '@/lib/request-history'
import { useAssignedTeamQuery } from '@/services/auth'
import { useTeamExpensesQuery } from '@/services/expenses'
import { useTeamLeavesQuery } from '@/services/leaves'

function statusVariant(status: string) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function TeamPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const teamQuery = useAssignedTeamQuery(isManager)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null)
  const [selectedRequest, setSelectedRequest] = useState<{
    id: string
    type: UnifiedRequestType
  } | null>(null)

  const empLeavesQuery = useTeamLeavesQuery(
    Boolean(isManager && selectedEmployeeId),
    selectedEmployeeId ?? undefined,
  )
  const empExpensesQuery = useTeamExpensesQuery(
    Boolean(isManager && selectedEmployeeId),
    selectedEmployeeId ?? undefined,
  )

  const selectedEmployee = useMemo(
    () => (teamQuery.data ?? []).find((emp) => emp.id === selectedEmployeeId) ?? null,
    [teamQuery.data, selectedEmployeeId],
  )

  const employeeHistory = useMemo(
    () => buildUnifiedRequestRows(empLeavesQuery.data ?? [], empExpensesQuery.data ?? []),
    [empLeavesQuery.data, empExpensesQuery.data],
  )

  if (!isManager) {
    return (
      <DashedCard className="mx-auto max-w-lg p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#c2185b] dark:text-[#f3b9c8]" />
        <h2 className="mt-3 font-instrument text-2xl font-semibold text-foreground">
          Manager Role Required
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Only managers can view assigned direct reports and their request histories.
        </p>
      </DashedCard>
    )
  }

  const members = teamQuery.data ?? []

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manager Workbench • Direct Reports"
        title="Assigned Team"
        description="Only employees directly assigned to you are visible here. Select any employee to inspect their leave balance and authorized request history."
        actions={
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
            <span>{members.length} assigned employee(s)</span>
          </div>
        }
      />

      {teamQuery.isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>Failed to load assigned team members.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void teamQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : null}

      {teamQuery.isLoading ? (
        <DashedCard>
          <p className="text-sm text-muted-foreground">Loading assigned employees...</p>
        </DashedCard>
      ) : members.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-3">
          {members.map((member, idx) => {
            const isSelected = selectedEmployeeId === member.id
            const bal = member.leave_balance
            return (
              <DashedCard
                key={member.id}
                delay={idx * 0.04}
                className={
                  isSelected
                    ? 'border-[#c2185b] dark:border-[#f3b9c8] bg-[#fdf0f4]/40 dark:bg-[#25181f]/40'
                    : ''
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <MonoBadge variant="sequence">{String(idx + 1).padStart(2, '0')}</MonoBadge>
                  <Badge variant="secondary">{member.department}</Badge>
                </div>

                <h2 className="mt-3 text-lg font-semibold text-foreground">{member.full_name}</h2>
                <p className="text-xs text-muted-foreground">
                  {member.employee_id} • {member.designation}
                </p>

                {bal ? (
                  <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-2.5 text-center text-[11px]">
                    <div>
                      <p className="text-[9px] text-muted-foreground">ALLOC</p>
                      <p className="font-mono font-semibold">{bal.total_allocated_days}d</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-muted-foreground">USED</p>
                      <p className="font-mono font-semibold">{bal.used_days}d</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-muted-foreground">PEND</p>
                      <p className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                        {bal.reserved_pending_days}d
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-muted-foreground">AVAIL</p>
                      <p className="font-mono font-semibold text-[#c2185b] dark:text-[#f3b9c8]">
                        {bal.available_days}d
                      </p>
                    </div>
                  </div>
                ) : null}

                <Button
                  type="button"
                  variant={isSelected ? 'rose' : 'outline'}
                  size="sm"
                  className="w-full mt-4"
                  onClick={() =>
                    setSelectedEmployeeId((prev) => (prev === member.id ? null : member.id))
                  }
                >
                  <History className="h-3.5 w-3.5" />
                  <span>{isSelected ? 'Hide Request History' : 'View Request History'}</span>
                </Button>
              </DashedCard>
            )
          })}
        </div>
      ) : (
        <DashedCard>
          <p className="text-sm text-muted-foreground">No employees are assigned to you.</p>
        </DashedCard>
      )}

      {/* Selected Employee Request History */}
      {selectedEmployee ? (
        <DashedCard className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/5 dark:border-white/10">
            <div>
              <MonoBadge className="mb-1.5">Authorized Employee History</MonoBadge>
              <h3 className="font-instrument text-2xl font-semibold text-foreground">
                {selectedEmployee.full_name} ({selectedEmployee.employee_id})
              </h3>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              {employeeHistory.length} request(s)
            </span>
          </div>

          {empLeavesQuery.isLoading || empExpensesQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading employee request history...</p>
          ) : employeeHistory.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-black/8 dark:border-white/10 text-[11px] font-mono uppercase text-muted-foreground">
                    <th className="py-2.5 pr-3">Type</th>
                    <th className="py-2.5 pr-3">Details</th>
                    <th className="py-2.5 pr-3">Volume</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Submitted</th>
                    <th className="py-2.5 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/8">
                  {employeeHistory.map((row) => (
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
                        <p className="text-xs text-muted-foreground line-clamp-1">{row.subtitle}</p>
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs font-semibold">
                        {row.amountOrDays}
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground">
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
            <p className="text-sm text-muted-foreground">
              No leave or expense requests submitted by this employee yet.
            </p>
          )}
        </DashedCard>
      ) : null}

      <RequestDetailModal
        requestId={selectedRequest?.id ?? null}
        requestType={selectedRequest?.type ?? null}
        canReview={true}
        onClose={() => setSelectedRequest(null)}
      />
    </div>
  )
}
