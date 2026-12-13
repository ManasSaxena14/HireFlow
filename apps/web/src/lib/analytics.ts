'use client';

import type {
  FunnelReport,
  PastHiresReport,
  SourcesReport,
  TimeToHireReport,
} from '@hireflow/shared';
import { useQuery } from '@tanstack/react-query';
import { livePoll, POLL } from './live';
import { api } from './api';

export interface AnalyticsFilters {
  from: string;
  to: string;
  jobId: string;
}

const query = (filters: AnalyticsFilters) => {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.jobId) params.set('jobId', filters.jobId);
  return params.toString();
};

const useReport = <T>(cid: string, name: string, filters: AnalyticsFilters) =>
  useQuery({
    queryKey: ['ats', cid, 'analytics', name, filters],
    queryFn: () => api<T>(`/companies/${cid}/analytics/${name}?${query(filters)}`),
    placeholderData: (previous) => previous,
    refetchInterval: livePoll(POLL.numbers),
  });

export const useFunnel = (cid: string, filters: AnalyticsFilters) =>
  useReport<FunnelReport>(cid, 'funnel', filters);
export const useTimeToHire = (cid: string, filters: AnalyticsFilters) =>
  useReport<TimeToHireReport>(cid, 'time-to-hire', filters);
/** Only company admins may load this, so the page asks only when it is shown to one. */
export const usePastHires = (cid: string, enabled: boolean) =>
  useQuery({
    queryKey: ['ats', cid, 'analytics', 'past-hires'],
    queryFn: () => api<PastHiresReport>(`/companies/${cid}/analytics/past-hires`),
    enabled,
    refetchInterval: livePoll(POLL.numbers),
  });
export const useSources = (cid: string, filters: AnalyticsFilters) =>
  useReport<SourcesReport>(cid, 'sources', filters);
