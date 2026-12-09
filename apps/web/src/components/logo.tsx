import { clsx } from 'clsx';

/**
 * The HireFlow mark: an H drawn as a route. Two stems, joined by one bar that flows from the
 * low stop on the left up to the high stop on the right, where the lit vermilion stop sits.
 * The geometry is shared with `app/icon.svg` and `app/apple-icon.tsx`, so keep them in step.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      fill="none"
      className={clsx('size-[1.45em] shrink-0', className)}
    >
      <g stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.5 25V9" />
        <path d="M24.5 25V9" />
        <path d="M7.5 19.5C13.5 19.5 18.5 14.5 24.5 14.5" />
      </g>
      <circle cx="24.5" cy="8.5" r="3.4" fill="var(--color-accent)" />
    </svg>
  );
}

/** The mark and the name. The size comes from the surrounding text size. */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        'font-display inline-flex items-center gap-[0.5em] leading-none tracking-[-0.045em]',
        className,
      )}
    >
      <LogoMark />
      <span>
        <span className="font-semibold">Hire</span>
        <span className="font-normal">Flow</span>
      </span>
    </span>
  );
}
