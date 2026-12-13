import {
  ALERTS_DIGEST_QUEUE,
  ALERTS_MATCH_QUEUE,
  CLEANUP_QUEUE,
  MAIL_QUEUE,
  REMINDERS_SCAN_QUEUE,
  RESUME_PARSE_QUEUE,
} from '@hireflow/shared';

/**
 * How often the job queue talks to the database. The database is hosted apart from the server, so
 * every query counts against the host's monthly outgoing data, even with nobody using the site.
 * The library's defaults (a look at each queue every 2 seconds, and its own checks every 5 to 60
 * seconds) came to about 14,000 queries an hour, so these are set far wider.
 */
export const QUEUE_TIMERS = {
  // Nothing reads the instance registry, so its heartbeat row is not kept.
  registerInstance: false,
  // Expires jobs whose worker died and archives old ones. Neither is urgent.
  superviseIntervalSeconds: 600,
  monitorIntervalSeconds: 600,
  queueCacheIntervalSeconds: 600,
  // No job flows are used, and background schema upgrades are rare.
  flowIntervalSeconds: 3600,
  bamIntervalSeconds: 3600,
  // The widest the library allows. Schedules still fire on time.
  cronMonitorIntervalSeconds: 45,
} as const;

/** Seconds between looks at each queue in production. Development and tests look every 2. */
const PRODUCTION_POLL_SECONDS: Record<string, number> = {
  // The API wakes the worker for these the moment it adds one. The poll only catches a missed wake.
  [MAIL_QUEUE]: 300,
  [RESUME_PARSE_QUEUE]: 300,
  // Added by the API when a job goes live, which wakes the worker straight away.
  [ALERTS_MATCH_QUEUE]: 300,
  // Scheduled jobs. A run waits at most this long after its schedule fires.
  [REMINDERS_SCAN_QUEUE]: 60,
  [ALERTS_DIGEST_QUEUE]: 120,
  [CLEANUP_QUEUE]: 600,
};

const DEVELOPMENT_POLL_SECONDS = 2;

/**
 * Due reminders are looked for every 5 minutes in production, so one goes out at most a few
 * minutes late. Development and tests look every minute.
 */
export const reminderSchedule = (production: boolean) => (production ? '*/5 * * * *' : '* * * * *');

export function pollSeconds(queue: string, production: boolean): number {
  if (!production) return DEVELOPMENT_POLL_SECONDS;
  const seconds = PRODUCTION_POLL_SECONDS[queue];
  if (seconds === undefined) throw new Error(`No polling interval set for the ${queue} queue`);
  return seconds;
}

/**
 * When to look again after a wake. A job is added inside the sender's transaction, so the first
 * look can come before it commits; the later ones catch it then.
 */
export const WAKE_DELAYS_MS = [250, 3_000, 15_000] as const;
