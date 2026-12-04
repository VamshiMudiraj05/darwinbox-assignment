import { ArrowRight, Database, RefreshCw, Server, Shield } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { useHealthQuery } from '@/services/health'

export function HomePage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthQuery()

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Phase 1 • Architecture Foundation"
        title="PolicyFlow Platform Foundation"
        description="Enterprise Leave & Expense Self-Service platform combining deterministic FastAPI policy boundaries with the vamshionweb component system."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh Health
          </Button>
        }
      />

      <div className="grid gap-5 md:grid-cols-3">
        <DashedCard delay={0.05}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">01</MonoBadge>
              <span className="text-sm font-semibold text-foreground">API Service</span>
            </div>
            <Server className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-4 text-2xl font-bold capitalize text-foreground">
            {isLoading ? 'Checking...' : isError ? 'Unavailable' : (data?.status ?? 'Unknown')}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            {isError
              ? error instanceof Error
                ? error.message
                : 'Start backend server to connect'
              : `${data?.service ?? 'PolicyFlow API'} v${data?.version ?? '0.1.0'}`}
          </p>
        </DashedCard>

        <DashedCard delay={0.1}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">02</MonoBadge>
              <span className="text-sm font-semibold text-foreground">Database Layer</span>
            </div>
            <Database className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-4 text-2xl font-bold capitalize text-foreground">
            {isLoading ? 'Checking...' : isError ? 'Disconnected' : (data?.database ?? 'Unknown')}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            SQLAlchemy 2.0 + Alembic (SQLite dev / PostgreSQL production)
          </p>
        </DashedCard>

        <DashedCard delay={0.15}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MonoBadge variant="sequence">03</MonoBadge>
              <span className="text-sm font-semibold text-foreground">Policy Readiness</span>
            </div>
            <Shield className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Badge variant="secondary">Phase 1 Foundation</Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
            Deterministic policy contracts, RBAC scaffolding, and audit-ready boundaries.
          </p>
        </DashedCard>
      </div>

      <DashedCard delay={0.2} className="p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-black/5 dark:border-white/10">
          <div>
            <MonoBadge className="mb-2">Modular Monorepo</MonoBadge>
            <h2 className="font-instrument text-2xl sm:text-3xl font-semibold text-foreground">
              Architecture Layers
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Clean separation across API routes, services, repositories, policies, and UI primitives
            </p>
          </div>
          <Button variant="rose" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <span>Verify Stack</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 pt-5">
          <div className="rounded-xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4">
            <h3 className="text-sm font-semibold text-foreground">
              Backend (FastAPI + SQLAlchemy)
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-muted-foreground leading-relaxed">
              <li>• Versioned API routing under /api/v1 with OpenAPI Swagger docs</li>
              <li>• Environment settings, structured JSON logging, and request IDs</li>
              <li>• Centralized exception handlers with consistent error envelopes</li>
              <li>• Dedicated repositories, services, policies, models, and schemas</li>
            </ul>
          </div>

          <div className="rounded-xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4">
            <h3 className="text-sm font-semibold text-foreground">
              Frontend (React + TypeScript + vamshionweb UI)
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-muted-foreground leading-relaxed">
              <li>• Tailwind CSS v4, shadcn/ui, Motion animations, and vamshionweb theme</li>
              <li>• Floating glass Navbar, mobile dock, DashedCard, GlareButton, ThemeToggle</li>
              <li>• TanStack Query client and typed Fetch API wrapper</li>
              <li>• Vitest + Testing Library foundation for component verification</li>
            </ul>
          </div>
        </div>
      </DashedCard>
    </div>
  )
}
