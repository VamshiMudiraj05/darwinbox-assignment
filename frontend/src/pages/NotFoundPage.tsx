import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'

export function NotFoundPage() {
  return (
    <DashedCard className="mx-auto max-w-md p-6 text-center space-y-4">
      <MonoBadge>404 • Route Not Found</MonoBadge>
      <div className="space-y-1.5">
        <h1 className="font-instrument text-3xl font-semibold text-foreground">Page Not Found</h1>
        <p className="text-sm text-muted-foreground">
          The requested route does not exist in PolicyFlow.
        </p>
      </div>
      <div>
        <Link to="/">
          <Button variant="rose" size="sm">
            Return to Dashboard
          </Button>
        </Link>
      </div>
    </DashedCard>
  )
}
