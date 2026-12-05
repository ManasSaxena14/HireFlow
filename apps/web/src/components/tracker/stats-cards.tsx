'use client';

import { CalendarDays, Rocket } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Skeleton } from '@/components/ui/states';
import { useCountUp } from '@/lib/motion';
import { STATUS_COLORS, useStats } from '@/lib/tracker';

const STEPS = [
  { key: 'applied', label: 'Applied' },
  { key: 'screening', label: 'First round' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
] as const;

const Count = ({ value }: { value: number }) => <>{useCountUp(value)}</>;

function Segment({
  children,
  className,
  delay,
}: {
  children: ReactNode;
  className?: string;
  delay: number;
}) {
  return (
    <div
      className={`animate-fade-up flex min-h-36 flex-col justify-between gap-4 p-5 ${className ?? ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/** One instrument panel: four readings that share a single surface. */
export function StatsCards() {
  const { data, isPending, isError } = useStats();

  if (isError) return null;
  if (isPending || !data) return <Skeleton className="h-36 rounded-panel" />;

  const { byStatus, perWeek, responseRate, funnel } = data;
  const active = byStatus.applied + byStatus.screening + byStatus.interview + byStatus.offer;
  const thisWeek = perWeek.at(-1)?.count ?? 0;
  const lastWeek = perWeek.at(-2)?.count ?? 0;
  const tallest = Math.max(...perWeek.map((week) => week.count), 1);
  const percent = responseRate === null ? null : Math.round(responseRate * 100);
  // How far along the route the furthest application got. The line fills up to that stop.
  const reached = STEPS.reduce((last, step, index) => (funnel[step.key] > 0 ? index : last), -1);

  return (
    <div
      data-testid="stats"
      className="surface grid grid-cols-2 overflow-hidden rounded-panel xl:grid-cols-[1fr_1.15fr_1fr_1.9fr] [&>*]:border-line max-xl:[&>*:nth-child(-n+3)]:border-b xl:[&>*:not(:last-child)]:border-r max-xl:[&>*:first-child]:border-r"
    >
      <Segment delay={0} className="relative overflow-hidden">
        <div
          aria-hidden
          className="orb pointer-events-none absolute -top-16 -left-16 size-56 text-accent/20"
        />
        <p className="relative flex items-center gap-2 text-[13px] font-semibold text-fg">
          <Rocket aria-hidden className="size-4 text-accent" />
          Active jobs
        </p>
        <div className="relative">
          <p className="font-display text-[56px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
            <Count value={active} />
          </p>
          <p className="mt-2 text-[13px] text-muted">{byStatus.saved} saved for later</p>
        </div>
      </Segment>

      <Segment delay={60}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-muted">
          <CalendarDays aria-hidden className="size-4" />
          Applied this week
        </p>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-display text-[56px] leading-none font-semibold tracking-[-0.04em] tabular-nums">
              <Count value={thisWeek} />
            </p>
            <p className="mt-2 text-[13px] text-muted">{lastWeek} last week</p>
          </div>
          <div aria-hidden className="hidden h-14 flex-1 items-end justify-end gap-[5px] sm:flex">
            {perWeek.map((week, index) => {
              const last = index === perWeek.length - 1;
              return (
                <span
                  key={week.weekStart}
                  className={`animate-bar-up w-[7px] origin-bottom rounded-[3px] transition-[height] duration-700 ${last ? 'bg-accent shadow-[0_0_12px_rgb(255_75_50/0.6)]' : 'bg-rail'}`}
                  style={{
                    height: `${Math.max((week.count / tallest) * 100, 8)}%`,
                    animationDelay: `${200 + index * 45}ms`,
                  }}
                />
              );
            })}
          </div>
        </div>
      </Segment>

      <Segment delay={120} className="flex-row! items-center justify-between max-xl:col-span-2">
        <div>
          <p className="text-[13px] font-semibold text-muted">Reply rate</p>
          <p className="mt-2 max-w-[16ch] text-[13px] leading-snug text-subtle">
            {percent === null ? 'Apply to a job to see this' : 'Companies that replied to you'}
          </p>
        </div>
        <div
          className="ring-chart grid size-[5.5rem] shrink-0 place-items-center rounded-full"
          style={{ '--ring': `${percent ?? 0}%` } as CSSProperties}
        >
          <span className="font-display grid size-[4.6rem] place-items-center rounded-full bg-raised text-[22px] font-semibold tabular-nums">
            {percent === null ? (
              '–'
            ) : (
              <>
                <Count value={percent} />%
              </>
            )}
          </span>
        </div>
      </Segment>

      <Segment delay={180} className="max-xl:col-span-2">
        <p className="text-[13px] font-semibold text-muted">How far you got</p>
        <dl className="relative grid grid-cols-4">
          <span
            aria-hidden
            className="absolute top-[5px] right-[12.5%] left-[12.5%] h-px bg-rail"
          />
          {reached > 0 && (
            <span
              aria-hidden
              className="animate-rail-in absolute top-[5px] left-[12.5%] h-px origin-left bg-gradient-to-r from-status-applied via-status-screening to-accent [animation-delay:400ms]"
              style={{ width: `${(reached / (STEPS.length - 1)) * 75}%` }}
            />
          )}
          {STEPS.map(({ key, label }, index) => {
            const lit = funnel[key] > 0;
            return (
              <div key={key} className="relative flex flex-col items-center text-center">
                <span
                  aria-hidden
                  className={`station order-1 size-[11px] transition-colors ${index === reached ? 'station-live' : ''}`}
                  style={{ color: lit ? STATUS_COLORS[key] : 'var(--color-rail)' }}
                />
                {/* The term comes first for screen readers; it shows under the number. */}
                <dt className="order-3 mt-1.5 text-[12px] font-medium text-muted">{label}</dt>
                <dd className="font-display order-2 mt-3 text-2xl leading-none font-semibold tabular-nums">
                  <Count value={funnel[key]} />
                </dd>
              </div>
            );
          })}
        </dl>
      </Segment>
    </div>
  );
}
