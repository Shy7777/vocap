import { cva, type VariantProps } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-[0.98]',
        soft: 'bg-accent text-accent-foreground border border-primary/30 hover:bg-primary/25 active:scale-[0.98]',
        destructive:
          'bg-destructive/15 text-red-400 border border-destructive/35 hover:bg-destructive/25',
        outline:
          'border border-contrast/12 bg-surface text-foreground hover:bg-contrast/[0.09] hover:border-contrast/20',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-contrast/[0.13]',
        ghost: 'text-muted-foreground hover:bg-contrast/[0.08] hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline'
      },
      size: {
        default: 'h-8 px-3 py-1.5',
        xs: 'h-6 rounded-md px-2 text-[11px]',
        sm: 'h-7 rounded-md px-2.5 text-xs',
        lg: 'h-9 rounded-xl px-4 text-sm',
        icon: 'h-7 w-7 rounded-lg',
        'icon-sm': 'h-6 w-6 rounded-md'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
