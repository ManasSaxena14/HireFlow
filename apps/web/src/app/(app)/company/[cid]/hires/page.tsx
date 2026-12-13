'use client';

import type { PastHire, PastRecruitment } from '@hireflow/shared';
import { Award } from 'lucide-react';
import Link from 'next/link';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { usePastHires } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { avatarColor } from '@/lib/format';
import { useCompanyRole } from '../use-membership';

const daysLabel = (days: number) => (days === 1 ? '1 day' : `${Math.round(days)} days`);
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function Summary({ rounds }: { rounds: PastRecruitment[] }) {
  const hires = rounds.flatMap((round) => round.hires);
  const typical = median(hires.map((hire) => hire.days));
  const items = [
    ['Rounds finished', String(rounds.length)],
    ['People hired', String(hires.length)],
    ['Typical time to hire', typical === null ? '–' : daysLabel(typical)],
    ['People who applied', String(rounds.reduce((sum, round) => sum + round.applicants, 0))],
  ];
  return (
    <dl className="surface grid grid-cols-2 overflow-hidden rounded-panel lg:grid-cols-4">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="border-line p-5 not-last:border-r max-lg:nth-2:border-r-0 max-lg:nth-[-n+2]:border-b"
        >
          <dt className="eyebrow text-subtle">{label}</dt>
          <dd className="font-display mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function HireRow({
  hire,
  cid,
  format,
}: {
  hire: PastHire;
  cid: string;
  format: Intl.DateTimeFormat;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <span
        aria-hidden
        className="font-display grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-sunken"
        style={{ backgroundColor: avatarColor(hire.candidateName) }}
      >
        {hire.candidateName.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/company/${cid}/candidates/${hire.applicationId}`}
          className="font-semibold hover:text-accent"
        >
          {hire.candidateName}
        </Link>
        <a
          href={`mailto:${hire.candidateEmail}`}
          className="block truncate text-[13px] text-muted hover:text-fg"
        >
          {hire.candidateEmail}
        </a>
      </div>
      <p className="font-mono text-[12px] text-muted tabular-nums sm:text-right">
        Hired {format.format(new Date(hire.hiredAt))}
        <span className="block text-subtle">
          {daysLabel(hire.days)} from applying
          {hire.hiredBy ? ` · by ${hire.hiredBy}` : ''}
        </span>
      </p>
    </li>
  );
}

function Round({
  round,
  cid,
  format,
}: {
  round: PastRecruitment;
  cid: string;
  format: Intl.DateTimeFormat;
}) {
  const dates = [
    round.openedAt ? `Opened ${format.format(new Date(round.openedAt))}` : null,
    round.closedAt
      ? `Closed ${format.format(new Date(round.closedAt))}`
      : 'Still taking applications',
  ].filter(Boolean);
  return (
    <li className="surface rounded-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold tracking-tight">
            <Link href={`/company/${cid}/jobs/${round.jobId}`} className="hover:text-accent">
              {round.title}
            </Link>
          </h2>
          <p className="mt-1 text-[13px] text-muted">
            {[round.location, ...dates].filter(Boolean).join(' · ')}
          </p>
        </div>
        <p className="font-mono text-[12px] text-subtle tabular-nums">
          {plural(round.applicants, 'applied', 'applied')} ·{' '}
          {plural(round.interviewed, 'interviewed', 'interviewed')} ·{' '}
          {plural(round.notSelected, 'not selected', 'not selected')}
        </p>
      </div>
      {round.hires.length === 0 ? (
        <p className="mt-4 border-t border-line pt-4 text-[14px] text-muted">
          Closed without a hire.
        </p>
      ) : (
        <ul
          className="mt-4 divide-y divide-line border-t border-line"
          aria-label={`Hired for ${round.title}`}
        >
          {round.hires.map((hire) => (
            <HireRow key={hire.applicationId} hire={hire} cid={cid} format={format} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function PastHiresPage() {
  const { cid, role } = useCompanyRole();
  const { profile } = useAuth();
  const report = usePastHires(cid, role === 'admin');

  if (role !== 'admin') {
    return (
      <div className="p-4 sm:p-6">
        <EmptyState title="For admins only" icon={<Award aria-hidden className="size-9" />}>
          Only company admins can see past hires, as they list people by name.
        </EmptyState>
      </div>
    );
  }

  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: profile?.timezone ?? 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 sm:p-6">
      <header>
        <h1 className="page-title">Past hires</h1>
        <p className="mt-2 text-[15px] text-muted">
          Every finished hiring round: who applied, who was hired and how long it took. Only admins
          see this page.
        </p>
      </header>

      {report.isPending ? (
        <div className="grid gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : report.isError ? (
        <ErrorState message="We could not load past hires." onRetry={() => report.refetch()} />
      ) : report.data.rounds.length === 0 ? (
        <EmptyState title="No finished rounds yet" icon={<Award aria-hidden className="size-9" />}>
          When you hire someone or close a job, the round shows up here.
        </EmptyState>
      ) : (
        <>
          <Summary rounds={report.data.rounds} />
          <ul className="grid gap-4">
            {report.data.rounds.map((round) => (
              <Round key={round.jobId} round={round} cid={cid} format={format} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
