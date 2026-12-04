import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface MonoBadgeProps {
  children: ReactNode
  variant?: 'sequence' | 'category'
  className?: string
}

/**
 * Monospace sequence/category pill adapted from vamshionweb's JobCard badges.
 */
export function MonoBadge({ children, variant = 'category', className }: MonoBadgeProps) {
  if (variant === 'sequence') {
    return (
      <span
        className={cn(
          'font-mono text-xs font-semibold text-[#c2185b] dark:text-[#f3b9c8] bg-[#fdf0f4] dark:bg-[#25181f] px-2 py-0.5 rounded-md shrink-0 select-none',
          className,
        )}
      >
        {children}
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#c2185b] dark:text-[#f3b9c8] bg-[#fce7ec] dark:bg-[#2a1720] px-2 py-0.5 rounded border border-[#f3b9c8]/50 dark:border-[#c2185b]/40 uppercase tracking-wider',
        className,
      )}
    >
      {children}
    </span>
  )
}
