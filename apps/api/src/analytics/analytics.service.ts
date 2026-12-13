import { Injectable } from '@nestjs/common';
import {
  type AnalyticsQuery,
  type AnalyticsRange,
  FUNNEL_STEPS,
  type FunnelReport,
  type PastHiresReport,
  type SourcesReport,
  type TimeToHireReport,
} from '@hireflow/shared';
import { DateTime } from 'luxon';
import { sql } from 'kysely';
import { Database } from '../database/database.js';

const DEFAULT_DAYS = 90;
const PAST_ROUNDS_SHOWN = 50;
const roundDays = (value: number | string | null) =>
  value === null ? null : Math.round(Number(value) * 10) / 10;

/**
 * Hiring numbers for one company. Every query filters on the company id that the tenant guard
 * checked, never one from the request body. Dates are whole UTC days, both ends included.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly db: Database) {}

  private range(query: AnalyticsQuery): AnalyticsRange {
    const to = query.to ?? (DateTime.utc().toISODate() as string);
    const from =
      query.from ??
      (DateTime.fromISO(to)
        .minus({ days: DEFAULT_DAYS - 1 })
        .toISODate() as string);
    return { from, to };
  }

  private within(column: string, range: AnalyticsRange) {
    return sql<boolean>`${sql.ref(column)} >= ${range.from}::date
      AND ${sql.ref(column)} < ${range.to}::date + 1`;
  }

  /** Counts people by the furthest step they reached, so a person rejected after an interview still counts as interviewed. */
  async funnel(companyId: string, query: AnalyticsQuery): Promise<FunnelReport> {
    const range = this.range(query);
    const steps = sql.raw(
      `ARRAY[${FUNNEL_STEPS.map((step) => `'${step}'`).join(',')}]::stage_kind[]`,
    );
    const { rows } = await sql<{ level: number | null; rejected: boolean; count: number }>`
      WITH reached AS (
        SELECT a.id,
               max(array_position(${steps}, s.kind)) AS level,
               bool_or(cur.kind = 'rejected') AS rejected
          FROM applications a
          JOIN pipeline_stages cur ON cur.id = a.stage_id
          LEFT JOIN application_stage_events e ON e.application_id = a.id
          LEFT JOIN pipeline_stages s ON s.id = coalesce(e.to_stage_id, a.stage_id)
         WHERE a.company_id = ${companyId}
           AND ${this.within('a.applied_at', range)}
           ${query.jobId ? sql`AND a.job_id = ${query.jobId}` : sql``}
         GROUP BY a.id
      )
      SELECT coalesce(level, 1) AS level, rejected, count(*)::int AS count
        FROM reached GROUP BY 1, 2`.execute(this.db);

    const atLeast = (step: number) =>
      rows.filter((row) => (row.level ?? 1) >= step).reduce((sum, row) => sum + row.count, 0);
    return {
      range,
      total: rows.reduce((sum, row) => sum + row.count, 0),
      steps: FUNNEL_STEPS.map((step, index) => ({ step, count: atLeast(index + 1) })),
      rejected: rows.filter((row) => row.rejected).reduce((sum, row) => sum + row.count, 0),
    };
  }

  /** From applying to being moved to a hired step, for people hired in the date range. */
  async timeToHire(companyId: string, query: AnalyticsQuery): Promise<TimeToHireReport> {
    const range = this.range(query);
    const hired = this.db
      .selectFrom('applications as a')
      .innerJoin('pipelineStages as s', 's.id', 'a.stageId')
      .innerJoin('jobs as j', 'j.id', 'a.jobId')
      .where('a.companyId', '=', companyId)
      .where('s.kind', '=', 'hired')
      .where('a.decidedAt', 'is not', null)
      .where(this.within('a.decided_at', range))
      .$if(Boolean(query.jobId), (builder) => builder.where('a.jobId', '=', query.jobId as string));
    const days = sql<number>`extract(epoch FROM a.decided_at - a.applied_at) / 86400`;

    const totals = await hired
      .select(sql<number>`count(*)::int`.as('hires'))
      .select(sql<string | null>`percentile_cont(0.5) WITHIN GROUP (ORDER BY ${days})`.as('median'))
      .select(sql<string | null>`avg(${days})`.as('average'))
      .select(sql<string | null>`min(${days})`.as('fastest'))
      .select(sql<string | null>`max(${days})`.as('slowest'))
      .executeTakeFirstOrThrow();
    const byJob = await hired
      .select(['j.id as jobId', 'j.title'])
      .select(sql<number>`count(*)::int`.as('hires'))
      .select(sql<string>`percentile_cont(0.5) WITHIN GROUP (ORDER BY ${days})`.as('median'))
      .groupBy(['j.id', 'j.title'])
      .orderBy(sql`count(*)`, 'desc')
      .orderBy('j.title')
      .execute();

    return {
      range,
      hires: totals.hires,
      medianDays: roundDays(totals.median),
      averageDays: roundDays(totals.average),
      fastestDays: roundDays(totals.fastest),
      slowestDays: roundDays(totals.slowest),
      byJob: byJob.map(({ median, ...row }) => ({ ...row, medianDays: roundDays(median) ?? 0 })),
    };
  }

  /**
   * Finished hiring rounds, newest first: jobs that are closed or have hired someone, with who
   * was hired and how many people took part. Not limited to a date range, as it is a record.
   */
  async pastHires(companyId: string): Promise<PastHiresReport> {
    const { rows: rounds } = await sql<{
      jobId: string;
      title: string;
      location: string | null;
      status: 'draft' | 'open' | 'closed';
      openedAt: Date | null;
      closedAt: Date | null;
      applicants: number;
      interviewed: number;
      notSelected: number;
      lastHireAt: Date | null;
    }>`
      WITH reached AS (
        SELECT a.id, a.job_id, cur.kind AS current,
               bool_or(s.kind IN ('interview', 'offer', 'hired')) AS interviewed
          FROM applications a
          JOIN pipeline_stages cur ON cur.id = a.stage_id
          LEFT JOIN application_stage_events e ON e.application_id = a.id
          LEFT JOIN pipeline_stages s ON s.id = coalesce(e.to_stage_id, a.stage_id)
         WHERE a.company_id = ${companyId}
         GROUP BY a.id, a.job_id, cur.kind
      )
      SELECT j.id AS "jobId", j.title, j.location, j.status,
             j.published_at AS "openedAt", j.closed_at AS "closedAt",
             count(r.id)::int AS applicants,
             count(r.id) FILTER (WHERE r.interviewed)::int AS interviewed,
             count(r.id) FILTER (WHERE r.current = 'rejected')::int AS "notSelected",
             max(a.decided_at) FILTER (WHERE r.current = 'hired') AS "lastHireAt"
        FROM jobs j
        LEFT JOIN reached r ON r.job_id = j.id
        LEFT JOIN applications a ON a.id = r.id
       WHERE j.company_id = ${companyId}
       GROUP BY j.id
      HAVING j.status = 'closed' OR bool_or(r.current = 'hired')
       ORDER BY greatest(j.closed_at, max(a.decided_at) FILTER (WHERE r.current = 'hired')) DESC
                NULLS LAST, j.title
       LIMIT ${PAST_ROUNDS_SHOWN}`.execute(this.db);
    if (rounds.length === 0) return { rounds: [] };

    const { rows: hires } = await sql<{
      jobId: string;
      applicationId: string;
      candidateName: string;
      candidateEmail: string;
      appliedAt: Date;
      hiredAt: Date;
      days: string;
      hiredBy: string | null;
    }>`
      SELECT a.job_id AS "jobId", a.id AS "applicationId", c.full_name AS "candidateName",
             c.email AS "candidateEmail", a.applied_at AS "appliedAt",
             coalesce(a.decided_at, a.applied_at) AS "hiredAt",
             extract(epoch FROM coalesce(a.decided_at, a.applied_at) - a.applied_at) / 86400 AS days,
             (SELECT u.full_name
                FROM application_stage_events e
                JOIN users u ON u.id = e.actor_id
               WHERE e.application_id = a.id AND e.to_stage_id = a.stage_id
               ORDER BY e.created_at DESC
               LIMIT 1) AS "hiredBy"
        FROM applications a
        JOIN pipeline_stages s ON s.id = a.stage_id
        JOIN candidates c ON c.id = a.candidate_id
       WHERE a.company_id = ${companyId}
         AND s.kind = 'hired'
         AND a.job_id = ANY(${rounds.map((round) => round.jobId)}::uuid[])
       ORDER BY a.decided_at DESC NULLS LAST, c.full_name`.execute(this.db);

    const iso = (value: Date | null) => (value ? value.toISOString() : null);
    return {
      rounds: rounds.map(({ lastHireAt: _lastHireAt, ...round }) => ({
        ...round,
        openedAt: iso(round.openedAt),
        closedAt: iso(round.closedAt),
        hires: hires
          .filter((hire) => hire.jobId === round.jobId)
          .map(({ jobId: _jobId, ...hire }) => ({
            ...hire,
            appliedAt: hire.appliedAt.toISOString(),
            hiredAt: hire.hiredAt.toISOString(),
            days: roundDays(hire.days) ?? 0,
          })),
      })),
    };
  }

  /** Where people heard about the job, as they told us when applying. */
  async sources(companyId: string, query: AnalyticsQuery): Promise<SourcesReport> {
    const range = this.range(query);
    const source = sql<string>`coalesce(nullif(trim(c.source), ''), 'Not given')`;
    const rows = await this.db
      .selectFrom('applications as a')
      .innerJoin('candidates as c', 'c.id', 'a.candidateId')
      .innerJoin('pipelineStages as s', 's.id', 'a.stageId')
      .select(source.as('source'))
      .select(sql<number>`count(*)::int`.as('applications'))
      .select(sql<number>`count(*) FILTER (WHERE s.kind = 'hired')::int`.as('hires'))
      .where('a.companyId', '=', companyId)
      .where(this.within('a.applied_at', range))
      .$if(Boolean(query.jobId), (builder) => builder.where('a.jobId', '=', query.jobId as string))
      .groupBy(source)
      .orderBy(sql`count(*)`, 'desc')
      .orderBy(source)
      .execute();
    return { range, sources: rows };
  }
}
