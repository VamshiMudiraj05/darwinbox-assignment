import { createBrowserRouter } from 'react-router-dom'

import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { ApprovalsPage } from '@/pages/ApprovalsPage'
import { AuditTrailPage } from '@/pages/AuditTrailPage'
import { CompanyPoliciesPage } from '@/pages/CompanyPoliciesPage'
import { ExpensesPage } from '@/pages/ExpensesPage'
import { HomePage } from '@/pages/HomePage'
import { LeavesPage } from '@/pages/LeavesPage'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RequestHistoryPage } from '@/pages/RequestHistoryPage'
import { TeamPage } from '@/pages/TeamPage'

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'leaves',
        element: <LeavesPage />,
      },
      {
        path: 'expenses',
        element: <ExpensesPage />,
      },
      {
        path: 'history',
        element: <RequestHistoryPage />,
      },
      {
        path: 'policies',
        element: <CompanyPoliciesPage />,
      },
      {
        path: 'approvals',
        element: <ApprovalsPage />,
      },
      {
        path: 'team',
        element: <TeamPage />,
      },
      {
        path: 'audit',
        element: <AuditTrailPage />,
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
])
