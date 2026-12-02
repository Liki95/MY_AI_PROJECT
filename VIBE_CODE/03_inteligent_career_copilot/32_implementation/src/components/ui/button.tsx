import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        primary: 'bg-gradient-to-b from-indigo-500 to-primary text-white shadow-[0_6px_18px_-8px_rgb(var(--primary)/0.9)] hover:brightness-110',
        secondary: 'border border-border bg-elevated/70 text-foreground hover:bg-elevated hover:border-muted/40',
        ghost: 'text-muted hover:bg-foreground/5 hover:text-foreground',
        success: 'bg-success text-white hover:brightness-110',
        danger: 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20',
        outline: 'border border-border text-foreground hover:bg-foreground/5',
      },
      size: { sm: 'h-8 px-3 text-[13px]', md: 'h-10 px-4', lg: 'h-11 px-5 text-[15px]', icon: 'h-9 w-9' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
));
Button.displayName = 'Button';
