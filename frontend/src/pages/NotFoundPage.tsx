import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function NotFoundPage() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Page Not Found</CardTitle>
        <CardDescription>The requested route does not exist in PolicyFlow.</CardDescription>
      </CardHeader>
      <CardContent>
        <Link to="/">
          <Button variant="default" size="sm">
            Return to Foundation Overview
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}
