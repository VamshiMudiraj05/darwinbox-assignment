import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'glare-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[#242424] text-white hover:bg-black dark:bg-white dark:text-black dark:hover:bg-gray-200 shadow-md',
        rose: 'bg-[#c2185b] text-white hover:bg-[#a0134a] dark:bg-[#f3b9c8] dark:text-[#181818] dark:hover:bg-[#e8a2b5] shadow-md',
        destructive:
          'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90',
        outline:
          'border border-black/10 dark:border-white/15 bg-white dark:bg-[#1a1a1a] text-gray-800 dark:text-white shadow-xs hover:border-black/25 dark:hover:border-white/30 hover:shadow-md',
        secondary: 'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-5 py-2',
        sm: 'h-8 px-3.5 text-xs',
        lg: 'h-10 px-6',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary:
          'border-[#f3b9c8]/50 dark:border-[#c2185b]/40 bg-[#FCE7EC]/70 dark:bg-[#2a1720] text-[#c2185b] dark:text-[#f3b9c8]',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
        outline: 'text-foreground border-black/10 dark:border-white/15',
        success:
          'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
        warning:
          'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)
