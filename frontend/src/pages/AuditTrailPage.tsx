import { useState } from 'react'
import { AlertCircle, Bot, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useAuth } from '@/context/auth-context'
import { useManagerAuditQuery } from '@/services/audit'
import type { RequestStatus } from '@/types/leave'

const TYPE_OPTIONS: readonly ('ALL' | 'LEAVE' | 'EXPENSE')[] = ['ALL', 'LEAVE', 'EXPENSE']
const STATUS_OPTIONS: readonly ('ALL' | RequestStatus)[] = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
]

function statusVariant(status: string) {
  if (status === 'APPROVED') return 'success'
  if (status === 'REJECTED') return 'destructive'
  return 'warning'
}

export function AuditTrailPage() {
  const { user } = useAuth()
  const isManager = user?.role === 'MANAGER'

  const [requestType, setRequestType] = useState<'ALL' | 'LEAVE' | 'EXPENSE'>('ALL')
  const [status, setStatus] = useState<'ALL' | RequestStatus>('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const auditQuery = useManagerAuditQuery(isManager, {
    requestType,
    status,
    dateFrom,
    dateTo,
  })

  if (!isManager) {
    return (
      <DashedCard className="mx-auto max-w-lg p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#c2185b] dark:text-[#f3b9c8]" />
        <h2 className="mt-3 font-instrument text-2xl font-semibold text-foreground">
          Manager Role Required
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Only managers can view the team audit trail.
        </p>
      </DashedCard>
    )
  }

  const records = auditQuery.data ?? []

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Read-Only Governance Log"
        title="Team Audit Trail"
        description="Immutable chronological record of every status transition across your assigned team, distinguishing automated SYSTEM policy approvals from human manager decisions."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void auditQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        }
      />

      {/* Filter Bar */}
      <DashedCard className="p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4 space-y-1.5">
            <span className="block text-[11px] font-mono uppercase text-muted-foreground">
              Request Type
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter audit type">
              {TYPE_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRequestType(t)}
                  className={`glare-button px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                    requestType === t
                      ? 'bg-[#242424] text-white dark:bg-white dark:text-black'
                      : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <span className="block text-[11px] font-mono uppercase text-muted-foreground">
              New Status
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter audit status">
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`glare-button px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                    status === s
                      ? 'bg-[#c2185b] text-white'
                      : 'bg-white dark:bg-[#181818] border border-black/10 dark:border-white/15 text-muted-foreground'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label
                htmlFor="audit-from"
                className="block text-[11px] font-mono uppercase text-muted-foreground"
              >
                From Date
              </label>
              <input
                id="audit-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="audit-to"
                className="block text-[11px] font-mono uppercase text-muted-foreground"
              >
                To Date
              </label>
              <input
                id="audit-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>
      </DashedCard>

      {auditQuery.isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>Failed to load audit records.</span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void auditQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : null}

      <DashedCard className="p-6">
        {auditQuery.isLoading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading audit trail...</p>
        ) : records.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-black/8 dark:border-white/10 text-[11px] font-mono uppercase text-muted-foreground">
                  <th className="py-2.5 pr-3">Timestamp</th>
                  <th className="py-2.5 pr-3">Actor</th>
                  <th className="py-2.5 pr-3">Request</th>
                  <th className="py-2.5 pr-3">Action</th>
                  <th className="py-2.5 pr-3">Transition</th>
                  <th className="py-2.5">Remarks / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/8">
                {records.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="py-3 pr-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-1.5">
                        {log.actor_type === 'SYSTEM' ? (
                          <Badge variant="outline" className="gap-1">
                            <Bot className="h-3 w-3 text-[#c2185b] dark:text-[#f3b9c8]" />
                            SYSTEM
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="gap-1">
                            <UserCheck className="h-3 w-3" />
                            {log.actor_name ?? 'USER'}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-1.5">
                        <MonoBadge>{log.request_type}</MonoBadge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {log.request_id.slice(0, 8)}...
                        </span>
                      </div>
                      {log.employee_name ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {log.employee_name} ({log.employee_code})
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 font-semibold text-foreground whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {log.previous_status ?? 'NEW'} →{' '}
                      </span>
                      <Badge variant={statusVariant(log.new_status)}>{log.new_status}</Badge>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground max-w-xs">
                      {log.reason ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">
            No audit records match the selected filters.
          </p>
        )}
      </DashedCard>
    </div>
  )
}
