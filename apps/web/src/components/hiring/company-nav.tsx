'use client';

import { clsx } from 'clsx';
import { ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Profile } from '@/lib/auth';
import { canRunHiring, ROLE_LABELS } from '@/lib/ats';

type Membership = Profile['memberships'][number];

export function CompanyNav({ membership, many }: { membership: Membership; many: boolean }) {
  const pathname = usePathname();
  const base = `/company/${membership.companyId}`;
  const inSection = (name: string) => pathname.startsWith(`${base}/${name}`);
  const tabs = [
    {
      href: `${base}/jobs`,
      label: 'Jobs',
      active: !['team', 'interviews', 'availability', 'numbers', 'hires', 'activity'].some(
        inSection,
      ),
    },
    { href: `${base}/interviews`, label: 'Interviews', active: inSection('interviews') },
    { href: `${base}/availability`, label: 'My hours', active: inSection('availability') },
    ...(canRunHiring(membership.role)
      ? [{ href: `${base}/numbers`, label: 'Numbers', active: inSection('numbers') }]
      : []),
    ...(membership.role === 'admin'
      ? [
          { href: `${base}/hires`, label: 'Past hires', active: inSection('hires') },
          { href: `${base}/team`, label: 'Team', active: inSection('team') },
          { href: `${base}/activity`, label: 'Activity', active: inSection('activity') },
        ]
      : []),
  ];

  return (
    <div className="sticky top-15 z-20 flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line bg-canvas/80 px-4 pt-2 backdrop-blur-xl sm:px-6 lg:top-0">
      <p className="flex min-w-0 items-center gap-2.5 pb-2 text-sm">
        <span
          aria-hidden
          className="font-display grid size-7 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-[13px] font-semibold text-accent shadow-[inset_0_0_0_1px_rgb(255_75_50/0.25)]"
        >
          {membership.name.charAt(0).toUpperCase()}
        </span>
        <span className="truncate font-semibold">{membership.name}</span>
        <span className="shrink-0 rounded-md border border-line px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-subtle uppercase">
          {ROLE_LABELS[membership.role]}
        </span>
        {many && (
          <Link
            href="/company?choose=1"
            aria-label="Change company"
            title="Change company"
            className="press grid size-7 shrink-0 place-items-center rounded-control text-muted hover:bg-raised hover:text-fg"
          >
            <ArrowLeftRight aria-hidden className="size-3.5" />
          </Link>
        )}
      </p>
      <nav aria-label="Company" className="-mb-px flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? 'page' : undefined}
            className={clsx(
              'press relative flex h-11 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap',
              tab.active ? 'text-fg' : 'text-muted hover:text-fg',
            )}
          >
            <span
              aria-hidden
              className={clsx(
                'station size-1.5 transition-[color,transform] duration-300 [box-shadow:none]',
                tab.active ? 'station-live scale-100 text-accent' : 'scale-0 text-rail',
              )}
            />
            {tab.label}
            {/* The lit stretch of rail under the current tab. */}
            <span
              aria-hidden
              className={clsx(
                'absolute inset-x-2 bottom-0 h-px origin-center bg-accent transition-transform duration-500 ease-[var(--ease-out)]',
                tab.active ? 'scale-x-100' : 'scale-x-0',
              )}
            />
          </Link>
        ))}
      </nav>
      <a
        href={`/c/${membership.slug}`}
        target="_blank"
        rel="noopener noreferrer"
        className="group/careers ml-auto inline-flex items-center gap-1.5 pb-2 text-sm font-medium text-muted transition-colors hover:text-accent"
      >
        Careers page
        <ArrowUpRight
          aria-hidden
          className="size-4 transition-transform duration-300 group-hover/careers:translate-x-0.5 group-hover/careers:-translate-y-0.5"
        />
      </a>
    </div>
  );
}
