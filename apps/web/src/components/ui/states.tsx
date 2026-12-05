import type { ReactNode } from 'react';
import { Button } from './button';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="surface animate-pop-in flex flex-col items-start gap-5 rounded-panel p-7 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3.5">
        <span aria-hidden className="station station-live text-accent" />
        <p className="text-[15px] text-muted">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** An empty stretch of the route: a line waiting for its first stop. */
export function EmptyState({
  title,
  children,
  action,
  className,
  icon,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden rounded-sheet border border-line bg-sunken/60 px-6 py-20 text-center ${className ?? ''}`}
    >
      <div aria-hidden className="grid-lines fade-edges absolute inset-0 opacity-60" />
      <div className="relative flex flex-col items-center">
        <div aria-hidden className="mb-8 flex w-56 items-center">
          <span className="station text-rail" />
          <span className="animate-rail-in h-px flex-1 origin-left bg-gradient-to-r from-rail to-accent/70" />
          {icon ? (
            <span className="animate-pop-in grid size-16 place-items-center rounded-2xl border border-accent/30 [&_svg]:size-7 bg-accent-soft text-accent shadow-[0_0_40px_-8px_rgb(255_75_50/0.5)] [animation-delay:0.35s]">
              {icon}
            </span>
          ) : (
            <span className="station station-live text-accent" />
          )}
          <span className="h-px flex-1 border-t border-dashed border-rail" />
          <span className="station text-rail" />
        </div>
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
        {children && (
          <p className="mx-auto mt-3 max-w-md text-[17px] leading-relaxed text-muted">{children}</p>
        )}
        {action && <div className="mt-8 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={`skeleton rounded-control ${className ?? ''}`} />
);
