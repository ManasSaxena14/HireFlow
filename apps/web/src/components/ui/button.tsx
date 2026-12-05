import { clsx } from 'clsx';
import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
type Size = 'sm' | 'md' | 'lg' | 'xl';

const VARIANTS: Record<Variant, string> = {
  primary: 'glow-button bg-accent text-on-accent hover:bg-accent-hover font-semibold',
  secondary:
    'bg-raised text-fg font-semibold shadow-[0_0_0_1px_var(--color-line-strong),inset_0_1px_0_rgb(255_255_255/0.04)] hover:bg-overlay',
  ghost: 'text-muted hover:text-fg hover:bg-raised font-semibold',
  danger:
    'text-danger font-semibold shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-danger-soft hover:shadow-[0_0_0_1px_rgb(255_138_122/0.35)]',
  dark: 'bg-sunken text-fg hover:bg-canvas font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[13px] gap-1.5',
  md: 'h-10 px-4.5 text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2',
  xl: 'h-14 px-8 text-base gap-2.5',
};

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md') =>
  clsx(
    'press inline-flex shrink-0 items-center justify-center rounded-control whitespace-nowrap tracking-[-0.005em] disabled:opacity-50 disabled:pointer-events-none',
    VARIANTS[variant],
    SIZES[size],
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(buttonClass(variant, size), className)}
      {...rest}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}
