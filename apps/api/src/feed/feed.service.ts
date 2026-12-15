import { Injectable } from '@nestjs/common';
import type { FeedJob, FeedJobDetail, ListFeedJobs, Page } from '@hireflow/shared';
import { jobHash } from '@hireflow/shared/node';
import { sql } from 'kysely';
import { decodeCursor, encodeCursor } from '../common/cursor.js';
import { notFound } from '../common/domain-error.js';
import { ConfigService } from '../config/config.service.js';
import { Database } from '../database/database.js';
import { TrackerService } from '../tracker/tracker.service.js';

const SUMMARY_LENGTH = 240;

const sortTime = sql`coalesce(j.published_at, j.created_at)`;

type FeedRow = Omit<FeedJob, 'url' | 'savedApplicationId' | 'postedAt' | 'createdAt'> & {
  companySlug: string;
  jobSlug: string;
  postedAt: Date | null;
  createdAt: Date;
};

/** The jobs companies post on HireFlow. Only live jobs on a public careers page are shown. */
@Injectable()
export class FeedService {
  constructor(
    private readonly db: Database,
    private readonly config: ConfigService,
    private readonly tracker: TrackerService,
  ) {}

  private liveJobs() {
    return this.db
      .selectFrom('jobs as j')
      .innerJoin('companies as c', 'c.id', 'j.companyId')
      .select([
        'j.id',
        'j.title',
        'c.name as companyName',
        'c.slug as companySlug',
        'c.sample',
        'j.slug as jobSlug',
        'j.location',
        'j.remote',
        'j.skills',
        'j.publishedAt as postedAt',
        'j.createdAt',
      ])
      .select(
        // Cut at the last whole word, so a summary never ends in half a word.
        sql<
          string | null
        >`CASE WHEN length(j.description) > ${SUMMARY_LENGTH} THEN regexp_replace(left(j.description, ${SUMMARY_LENGTH}), '\\s+\\S*$', '') || '…' ELSE j.description END`.as(
          'summary',
        ),
      )
      .where('j.status', '=', 'open')
      .where('c.careersEnabled', '=', true);
  }

  /**
   * Finds which jobs are already on the person's board: saved from the feed (same title,
   * company and place), or applied for through the careers page.
   */
  private async withBoard<T extends FeedRow>(userId: string, rows: T[]) {
    if (rows.length === 0) return [];
    const hashes = rows.map((row) => jobHash(row.title, row.companyName, row.location));
    const saved = await this.db
      .selectFrom('trackedApplications as t')
      .leftJoin('applications as a', 'a.id', 't.companyApplicationId')
      .select(['t.id', 't.jobHash', 'a.jobId'])
      .where('t.userId', '=', userId)
      .where((eb) =>
        eb.or([
          eb('t.jobHash', 'in', hashes),
          eb(
            'a.jobId',
            'in',
            rows.map((row) => row.id),
          ),
        ]),
      )
      .execute();
    return rows.map(({ companySlug, jobSlug, postedAt, createdAt, ...row }, index) => ({
      ...row,
      url: `${this.config.env.APP_URL}/c/${companySlug}/jobs/${jobSlug}`,
      postedAt: postedAt?.toISOString() ?? null,
      createdAt: createdAt.toISOString(),
      savedApplicationId:
        saved.find((card) => card.jobId === row.id || card.jobHash === hashes[index])?.id ?? null,
    }));
  }

  async list(userId: string, query: ListFeedJobs): Promise<Page<FeedJob>> {
    let builder = this.liveJobs().select(sql<string>`${sortTime}::text`.as('cursorAt'));
    if (query.q) {
      // The company name is not in the job's own search column, so it is searched alongside it.
      builder = builder.where(
        sql<boolean>`(j.search || to_tsvector('english', c.name)) @@ websearch_to_tsquery('english', ${query.q})`,
      );
    }
    if (query.location) {
      const pattern = `%${query.location.replace(/[\\%_]/g, '\\$&')}%`;
      builder = builder.where('j.location', 'ilike', pattern);
    }
    if (query.remote) builder = builder.where('j.remote', '=', true);
    if (query.cursor) {
      const { at, id } = decodeCursor(query.cursor);
      builder = builder.where(
        sql<boolean>`(${sortTime}, j.id) < (${at}::timestamptz, ${id}::uuid)`,
      );
    }

    const rows = await builder
      .orderBy(sql`${sortTime} desc`)
      .orderBy('j.id', 'desc')
      .limit(query.limit + 1)
      .execute();
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const items = await this.withBoard(
      userId,
      page.map(({ cursorAt: _cursorAt, ...row }) => row),
    );
    return {
      items,
      nextCursor:
        rows.length > query.limit && last ? encodeCursor({ at: last.cursorAt, id: last.id }) : null,
    };
  }

  async get(userId: string, id: string): Promise<FeedJobDetail> {
    const row = await this.liveJobs()
      .select('j.description')
      .where('j.id', '=', id)
      .executeTakeFirst();
    if (!row) throw notFound('Job');
    const [job] = await this.withBoard(userId, [row]);
    return job as FeedJobDetail;
  }

  /** The same rules as adding a job by hand, so a job already on the board gives DUPLICATE_JOB. */
  async save(userId: string, id: string) {
    const job = await this.get(userId, id);
    return this.tracker.create(userId, {
      title: job.title,
      companyName: job.companyName,
      jobUrl: job.url,
      location: job.location,
      source: 'HireFlow',
      skills: job.skills,
      description: job.description,
      status: 'saved',
    });
  }
}
