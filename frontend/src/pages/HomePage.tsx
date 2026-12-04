import { Database, RefreshCw, Server, Shield } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useHealthQuery } from '@/services/health'

export function HomePage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthQuery()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Foundation"
        description="Modular React + FastAPI architecture ready for Leave, Expense, RBAC, and Policy Engine modules."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh Health
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">API Service</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {isLoading ? 'Checking...' : isError ? 'Unavailable' : data?.status ?? 'Unknown'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {isError
                ? error instanceof Error
                  ? error.message
                  : 'Start backend server to connect'
                : `${data?.service ?? 'PolicyFlow API'} v${data?.version ?? '0.1.0'}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Database Layer</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold capitalize">
              {isLoading ? 'Checking...' : isError ? 'Disconnected' : data?.database ?? 'Unknown'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              SQLAlchemy 2.0 + Alembic (SQLite dev / PostgreSQL prod)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Policy &amp; Auth Readiness</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">Phase 1 Foundation</Badge>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Deterministic policy contracts, structured error handling, and RBAC scaffolding ready.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Architecture Layers</CardTitle>
          <CardDescription>
            Clean separation of concerns across backend and frontend modules
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border p-4">
            <h4 className="text-sm font-semibold">Backend (FastAPI + SQLAlchemy)</h4>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              <li>• Versioned API routing under /api/v1 with OpenAPI Swagger docs</li>
              <li>• Environment settings, structured JSON logging, and request IDs</li>
              <li>• Centralized exception handlers with consistent error envelopes</li>
              <li>• Dedicated repositories, services, policies, models, and schemas</li>
            </ul>
          </div>
          <div className="rounded-lg border p-4">
            <h4 className="text-sm font-semibold">Frontend (React + TypeScript + Vite)</h4>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              <li>• Tailwind CSS + shadcn/ui components + Lucide icon system</li>
              <li>• TanStack Query client and typed Fetch API wrapper</li>
              <li>• React Router v6+ layout shell with role-ready navigation slots</li>
              <li>• Vitest + Testing Library foundation for component verification</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
