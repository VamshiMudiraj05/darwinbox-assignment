import type { ReactNode } from 'react'
import { motion } from 'motion/react'

import { cn } from '@/lib/utils'

interface DashedCardProps {
  children: ReactNode
  className?: string
  delay?: number
}

/**
 * Dashed-border animated card adapted from vamshionweb's JobCard & ProjectCard containers.
 */
export function DashedCard({ children, className, delay = 0 }: DashedCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className={cn(
        'dashed-border-anim rounded-2xl bg-white dark:bg-[#141414] p-5 sm:p-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)]',
        className,
      )}
    >
      {children}
    </motion.div>
  )
}
