import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'

interface StatusBannerProps {
  isLoading: boolean
  isError: boolean
  status?: 'healthy' | 'degraded'
  database?: 'connected' | 'disconnected'
}

export function StatusBanner({ isLoading, isError, status, database }: StatusBannerProps) {
  if (isLoading) {
    return (
      <Badge variant="secondary" className="gap-1.5">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking API
      </Badge>
    )
  }

  if (isError || status === 'degraded' || database === 'disconnected') {
    return (
      <Badge variant="warning" className="gap-1.5">
        <AlertCircle className="h-3.5 w-3.5" />
        API Offline / Degraded
      </Badge>
    )
  }

  return (
    <Badge variant="success" className="gap-1.5">
      <CheckCircle2 className="h-3.5 w-3.5" />
      API Connected
    </Badge>
  )
}
