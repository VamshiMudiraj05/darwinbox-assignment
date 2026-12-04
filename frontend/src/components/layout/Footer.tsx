import { ShieldCheck } from 'lucide-react'

import { env } from '@/config/env'

/**
 * Minimal enterprise footer with radial blush aura adapted from vamshionweb.
 */
export function Footer() {
  return (
    <footer className="relative w-full pt-10 pb-24 md:pb-10 flex flex-col items-center justify-center bg-white/70 dark:bg-[#0b0b0d]/80 border-t border-black/5 dark:border-white/10 transition-colors duration-200 overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-20 bg-radial-blush pointer-events-none opacity-45" />

      <div className="relative z-10 flex flex-col items-center gap-1.5 px-6 text-center">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 dark:text-white/60">
          <ShieldCheck className="h-4 w-4 text-[#c2185b] dark:text-[#f3b9c8]" />
          <span className="font-medium text-gray-800 dark:text-white">{env.appName}</span>
          <span>•</span>
          <span>Employee Self-Service Platform</span>
        </div>
        <p className="font-mono text-[11px] text-gray-400 dark:text-white/40">
          ENV: {env.appEnv.toUpperCase()} • API: {env.apiBaseUrl}
        </p>
      </div>
    </footer>
  )
}
