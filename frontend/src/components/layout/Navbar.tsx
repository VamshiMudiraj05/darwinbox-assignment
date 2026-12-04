import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileClock,
  History,
  LayoutDashboard,
  LogOut,
  Receipt,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'

import { StatusBanner } from '@/components/layout/StatusBanner'
import { Badge } from '@/components/ui/badge'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { env } from '@/config/env'
import { useAuth } from '@/context/auth-context'
import type { Theme } from '@/hooks/use-theme'
import type { HealthCheckResponse } from '@/types/api'

interface NavItem {
  label: string
  shortLabel: string
  to: string
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
}

const EMPLOYEE_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', shortLabel: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'My Leave', shortLabel: 'Leave', to: '/leaves', icon: CalendarDays },
  { label: 'My Expenses', shortLabel: 'Expenses', to: '/expenses', icon: Receipt },
  { label: 'Request History', shortLabel: 'History', to: '/history', icon: History },
  { label: 'Company Policies', shortLabel: 'Policies', to: '/policies', icon: BookOpen },
]

const MANAGER_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', shortLabel: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Approval Inbox', shortLabel: 'Inbox', to: '/approvals', icon: ClipboardCheck },
  { label: 'Team', shortLabel: 'Team', to: '/team', icon: Users },
  { label: 'Request History', shortLabel: 'History', to: '/history', icon: History },
  { label: 'Audit Trail', shortLabel: 'Audit', to: '/audit', icon: FileClock },
  { label: 'Company Policies', shortLabel: 'Policies', to: '/policies', icon: BookOpen },
]

interface NavbarProps {
  theme: Theme
  onToggleTheme: () => void
  healthData?: HealthCheckResponse
  isHealthLoading: boolean
  isHealthError: boolean
}

/**
 * Floating glass pill navigation & mobile bottom dock adapted from vamshionweb.
 */
export function Navbar({
  theme,
  onToggleTheme,
  healthData,
  isHealthLoading,
  isHealthError,
}: NavbarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const visibleNavItems = user?.role === 'MANAGER' ? MANAGER_NAV_ITEMS : EMPLOYEE_NAV_ITEMS

  function handleLogout() {
    navigate('/login', { replace: true, state: null })
    logout()
  }

  return (
    <>
      {/* Top-Left Brand Mark */}
      <NavLink
        to="/"
        className="fixed top-3.5 left-5 md:top-4 md:left-8 z-50 flex items-center gap-2.5 hover:opacity-80 transition-opacity duration-150 focus:outline-none"
        aria-label="PolicyFlow Home"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fce7ec] dark:bg-[#2a1720] text-[#c2185b] dark:text-[#f3b9c8] border border-[#f3b9c8]/60 dark:border-[#c2185b]/40 shadow-xs">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <span className="font-instrument text-2xl md:text-3xl font-semibold tracking-tight text-gray-900 dark:text-white">
          {env.appName}
        </span>
      </NavLink>

      {/* Mobile Top-Right Controls */}
      <div className="md:hidden fixed top-3.5 right-5 z-50 flex items-center gap-2">
        {user ? (
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-black/10 dark:border-white/15 bg-white/80 dark:bg-[#1a1a1a]/80 text-gray-700 dark:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <ThemeToggle theme={theme} onToggle={onToggleTheme} size="sm" />
      </div>

      {/* Desktop Top-Right Floating Glass Pill Nav */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex fixed top-4 right-6 lg:right-8 z-50 items-center gap-4 lg:gap-5 bg-white/80 dark:bg-[#111111]/80 backdrop-blur-md px-5 py-2 rounded-full border border-black/5 dark:border-white/10 shadow-sm"
      >
        {visibleNavItems.map((item) => {
          const isActive = location.pathname === item.to
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`group relative font-medium text-xs lg:text-sm whitespace-nowrap transition-colors duration-150 ${
                isActive
                  ? 'text-black dark:text-white'
                  : 'text-gray-600 dark:text-white/70 hover:text-black dark:hover:text-white'
              }`}
            >
              {item.label}
              <span
                className={`absolute -bottom-1 left-0 h-[1.5px] bg-[#F3B9C8] dark:bg-[#c2185b] transition-all duration-200 ease-out ${
                  isActive
                    ? 'w-full opacity-100'
                    : 'w-0 opacity-0 group-hover:w-full group-hover:opacity-100'
                }`}
              />
            </NavLink>
          )
        })}

        <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

        <div className="hidden xl:flex">
          <StatusBanner
            isLoading={isHealthLoading}
            isError={isHealthError}
            status={healthData?.status}
            database={healthData?.database}
          />
        </div>

        {user ? (
          <div className="flex items-center gap-2">
            <Badge variant={user.role === 'MANAGER' ? 'default' : 'secondary'}>
              {user.role}
            </Badge>
            <span className="text-xs font-medium text-gray-700 dark:text-white/85 hidden xl:inline">
              {user.full_name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-gray-600 dark:text-white/80 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <ThemeToggle theme={theme} onToggle={onToggleTheme} size="md" />
      </nav>

      {/* Mobile Bottom Floating Dock Bar */}
      <div className="md:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[360px] max-w-[95vw]">
        <div className="flex items-center justify-between bg-white/85 dark:bg-[#1a1a1a]/85 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.15)] border border-black/5 dark:border-white/10 rounded-[32px] p-1.5 w-full transition-colors duration-200">
          {visibleNavItems.map((item) => {
            const Icon = item.icon
            const isActive = location.pathname === item.to

            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label={item.label}
                className={`group relative flex items-center justify-center h-10 rounded-[24px] transition-colors duration-150 overflow-hidden ${
                  isActive
                    ? 'px-3 bg-black/10 dark:bg-white/15 gap-1.5'
                    : 'w-9 hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <motion.div layout className="shrink-0 flex items-center justify-center">
                  <Icon
                    size={16}
                    strokeWidth={isActive ? 2.2 : 1.75}
                    className={
                      isActive
                        ? 'text-black dark:text-white'
                        : 'text-black/45 dark:text-white/50'
                    }
                  />
                </motion.div>
                <AnimatePresence>
                  {isActive ? (
                    <motion.span
                      initial={{ opacity: 0, width: 0, scale: 0.85 }}
                      animate={{ opacity: 1, width: 'auto', scale: 1 }}
                      exit={{ opacity: 0, width: 0, scale: 0.85 }}
                      transition={{ duration: 0.2 }}
                      className="font-medium text-xs whitespace-nowrap text-black dark:text-white origin-left"
                    >
                      {item.shortLabel}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </NavLink>
            )
          })}
        </div>
      </div>
    </>
  )
}
