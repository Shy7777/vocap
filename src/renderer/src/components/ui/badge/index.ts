import { cva, type VariantProps } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors select-none',
  {
    variants: {
      variant: {
        default: 'border-primary/30 bg-primary/15 text-primary',
        secondary: 'border-contrast/10 bg-contrast/[0.08] text-foreground/85',
        outline: 'border-contrast/14 bg-transparent text-muted-foreground',
        success: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
        info: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
        warning: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
        destructive: 'border-rose-500/35 bg-rose-500/15 text-rose-300'
      }
    },
    defaultVariants: {
      variant: 'default'
    }
  }
)

export type BadgeVariants = VariantProps<typeof badgeVariants>
