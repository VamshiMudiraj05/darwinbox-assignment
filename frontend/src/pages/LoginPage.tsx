import { useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DashedCard } from '@/components/ui/DashedCard'
import { MonoBadge } from '@/components/ui/MonoBadge'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { env } from '@/config/env'
import { useAuth } from '@/context/auth-context'
import { useTheme } from '@/hooks/use-theme'
import { ApiError } from '@/lib/api-client'
import { DEMO_ACCOUNTS, type DemoAccountOption } from '@/services/auth'

const MANAGER_ONLY_ROUTES = ['/approvals', '/team', '/audit'] as const

function safeRedirectForRole(rawPath: string | undefined, role: string | undefined): string {
  const path = rawPath || '/'
  if (role !== 'MANAGER' && MANAGER_ONLY_ROUTES.some((prefix) => path.startsWith(prefix))) {
    return '/'
  }
  return path
}

export function LoginPage() {
  const { isAuthenticated, user, login, isLoggingIn } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const requestedRedirect = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname

  if (isAuthenticated) {
    return <Navigate to={safeRedirectForRole(requestedRedirect, user?.role)} replace />
  }

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setErrorMessage(null)
    try {
      const response = await login({ email: targetEmail.trim(), password: targetPassword })
      navigate(safeRedirectForRole(requestedRedirect, response.user.role), { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else if (err instanceof Error) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Unable to sign in. Please verify your credentials and try again.')
      }
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.')
      return
    }
    void submitCredentials(email, password)
  }

  function handleSelectDemoAccount(account: DemoAccountOption) {
    setSelectedDemoId(account.employeeId)
    setEmail(account.email)
    setPassword(account.password)
    setErrorMessage(null)
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-radial-blush opacity-80" />
      <div className="pointer-events-none fixed inset-0 bg-project-grid opacity-55" />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fce7ec] dark:bg-[#2a1720] text-[#c2185b] dark:text-[#f3b9c8] border border-[#f3b9c8]/60 dark:border-[#c2185b]/40 shadow-xs">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <span className="font-instrument text-2xl font-semibold tracking-tight text-foreground">
              {env.appName}
            </span>
            <p className="text-[11px] text-muted-foreground leading-none">
              Enterprise Leave &amp; Expense Self-Service
            </p>
          </div>
        </div>

        <ThemeToggle theme={theme} onToggle={toggleTheme} size="md" />
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-8">
        <div
          className={`grid w-full gap-8 lg:items-start ${
            env.enableDemoAccounts ? 'lg:grid-cols-12' : 'max-w-md mx-auto'
          }`}
        >
          {/* Left: Enterprise Login Card */}
          <div className={env.enableDemoAccounts ? 'lg:col-span-5' : 'w-full'}>
            <DashedCard className="p-6 sm:p-8 shadow-soft">
              <div className="space-y-2 mb-6">
                <MonoBadge>JWT Authentication</MonoBadge>
                <h1 className="font-instrument text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
                  Sign in to PolicyFlow
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Authenticate with your corporate credentials to access role-scoped leave, expense,
                  and approval workflows.
                </p>
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Work Email
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@policyflow.demo"
                    className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none focus:ring-2 focus:ring-[#c2185b]/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1d] px-3.5 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-[#c2185b] dark:focus:border-[#f3b9c8] focus:outline-none focus:ring-2 focus:ring-[#c2185b]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="rose"
                  className="w-full mt-2 h-10"
                  disabled={isLoggingIn}
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{isLoggingIn ? 'Signing in...' : 'Sign In'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <p className="mt-5 pt-4 border-t border-black/5 dark:border-white/10 text-[11px] text-muted-foreground leading-relaxed">
                Protected by Argon2id password verification, signed JWT expiration, and server-side
                RBAC enforcement on all API resources.
              </p>
            </DashedCard>
          </div>

          {/* Right: Assessment Demo Account Selector */}
          {env.enableDemoAccounts ? (
            <div className="lg:col-span-7">
              <DashedCard delay={0.08} className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <MonoBadge>Assessment Demo Access</MonoBadge>
                    <Badge variant="warning">Non-Production Seed</Badge>
                  </div>
                  <h2 className="font-instrument text-2xl sm:text-3xl font-semibold text-foreground">
                    Quick Demo Account Selector
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                    Select any seeded persona below to pre-fill credentials, or sign in directly to
                    inspect role-based access control.
                  </p>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => {
                  const isSelected = selectedDemoId === account.employeeId
                  return (
                    <div
                      key={account.employeeId}
                      className={`rounded-xl border p-4 transition-all ${
                        isSelected
                          ? 'border-[#c2185b] dark:border-[#f3b9c8] bg-[#fdf0f4]/70 dark:bg-[#25181f]/70 shadow-xs'
                          : 'border-black/8 dark:border-white/10 bg-black/[0.015] dark:bg-white/[0.02] hover:border-[#f3b9c8] dark:hover:border-[#c2185b]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MonoBadge variant="sequence">{account.code}</MonoBadge>
                          <div>
                            <p className="text-sm font-semibold text-foreground leading-tight">
                              {account.fullName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {account.employeeId} • {account.department}
                            </p>
                          </div>
                        </div>
                        <Badge variant={account.role === 'MANAGER' ? 'default' : 'secondary'}>
                          {account.role}
                        </Badge>
                      </div>

                      <p className="mt-2.5 text-xs text-muted-foreground leading-relaxed">
                        {account.summary}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-black/5 dark:border-white/10 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectDemoAccount(account)}
                          className="text-xs font-medium text-[#c2185b] dark:text-[#f3b9c8] hover:underline cursor-pointer"
                        >
                          Fill credentials
                        </button>
                        <Button
                          type="button"
                          size="sm"
                          variant={account.role === 'MANAGER' ? 'rose' : 'outline'}
                          disabled={isLoggingIn}
                          onClick={() => {
                            handleSelectDemoAccount(account)
                            void submitCredentials(account.email, account.password)
                          }}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Quick Sign In</span>
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="mt-5 rounded-xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] px-4 py-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Production Separation:</span> Demo
                accounts are seeded explicitly via <code className="font-mono">python -m app.db.seed</code>{' '}
                for local/assessment evaluation only and are never auto-reset on server startup.
              </div>
              </DashedCard>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  )
}
