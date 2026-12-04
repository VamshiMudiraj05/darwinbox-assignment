import { CalendarDays, CheckCircle2, Receipt, ShieldCheck, UserCheck } from 'lucide-react'
import { Link } from 'react-router-dom'

import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'

export function CompanyPoliciesPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Governance • Deterministic Rules"
        title="Company Leave & Expense Policies"
        description="All PolicyFlow rules are enforced deterministically on the backend. Natural-language descriptions and AI extraction outputs never override company policy limits."
        actions={
          <div className="flex items-center gap-2">
            <Link to="/leaves">
              <Button variant="outline" size="sm">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Apply for Leave</span>
              </Button>
            </Link>
            <Link to="/expenses">
              <Button variant="rose" size="sm">
                <Receipt className="h-3.5 w-3.5" />
                <span>Submit Expense</span>
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid gap-5 md:grid-cols-2">
        {/* 01 Leave Rules */}
        <DashedCard delay={0.04} className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">01</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Leave Calculation Rules
              </h2>
            </div>
            <CalendarDays className="h-5 w-5 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            <li>• Start and end dates are inclusive; Saturdays and Sundays are excluded.</li>
            <li>• Working-day counts are computed exclusively on the backend.</li>
            <li>• Reversed date ranges and weekend-only (zero working day) requests are blocked.</li>
            <li>• Overlapping pending or approved leave requests are prevented.</li>
            <li>
              • Balance accounting: <strong className="text-foreground">Available = Allocated − Used − Reserved Pending</strong>.
              Pending requests reserve days; approvals move reserved → used; rejections release
              reserved days.
            </li>
          </ul>
        </DashedCard>

        {/* 02 Food & Travel Limits */}
        <DashedCard delay={0.08} className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">02</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Food &amp; Travel Daily Limits
              </h2>
            </div>
            <Receipt className="h-5 w-5 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3">
              <MonoBadge>FOOD</MonoBadge>
              <p className="mt-2 text-lg font-bold text-foreground">INR 800.00 / day</p>
              <p className="text-[11px] text-muted-foreground">Meals, lunch, dinner, coffee</p>
            </div>
            <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3">
              <MonoBadge>TRAVEL</MonoBadge>
              <p className="mt-2 text-lg font-bold text-foreground">INR 2,500.00 / day</p>
              <p className="text-[11px] text-muted-foreground">Cab, metro, train, fuel, flight</p>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed pt-1">
            <li>• Each expense date and category is validated separately.</li>
            <li>
              • Pending and approved claims for the same employee, date, and category are aggregated
              to prevent split-claim policy bypass.
            </li>
            <li>• Rejected claims never consume daily allowance.</li>
          </ul>
        </DashedCard>

        {/* 03 Automatic Approval Threshold */}
        <DashedCard delay={0.12} className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">03</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Automatic Approval Threshold
              </h2>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">
            Valid expense claims with a total amount up to and including{' '}
            <strong>INR 1,500.00</strong> are automatically approved upon submission.
          </div>
          <ul className="space-y-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            <li>• All line items must still satisfy FOOD (₹800/day) and TRAVEL (₹2,500/day) caps.</li>
            <li>
              • Automatic approvals are recorded in the immutable audit log with{' '}
              <code className="font-mono">SYSTEM</code> as the actor.
            </li>
            <li>• Exact integer-paise arithmetic prevents floating-point rounding anomalies.</li>
          </ul>
        </DashedCard>

        {/* 04 Manager Review & Security */}
        <DashedCard delay={0.16} className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">04</MonoBadge>
              <h2 className="font-instrument text-2xl font-semibold text-foreground">
                Manager Review &amp; Security
              </h2>
            </div>
            <UserCheck className="h-5 w-5 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            <li>
              • Valid expense claims above <strong className="text-foreground">INR 1,500.00</strong>{' '}
              and all valid leave requests require review by your assigned manager.
            </li>
            <li>
              • Managers can review only their directly assigned employees and cannot override
              daily policy limits.
            </li>
            <li>
              • Pending expense claims are revalidated against policy caps at the time of manager
              approval.
            </li>
            <li className="flex items-start gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#c2185b] dark:text-[#f3b9c8]" />
              <span>
                AI extraction is treated strictly as untrusted data; prompt injections or claims of
                prior authorization never bypass backend policy checks.
              </span>
            </li>
          </ul>
        </DashedCard>
      </div>
    </div>
  )
}
