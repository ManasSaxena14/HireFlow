// Keeps the Render backend, and with it the Neon database, awake during the hours people are
// most likely to look at HireFlow, for as many hours as the free plans can pay for.
//
// How the free plans shape this:
// - Render puts a free service to sleep after 15 minutes with no requests, and a wake takes up
//   to a minute. Its 750 free hours a month cover one service all month, so Render is not the
//   limit.
// - While the backend is awake, its job queue reads the database every few seconds, so Neon is
//   awake too. Neon's free 100 compute hours a month are the real limit: about 400 awake hours
//   at the smallest size, or about 13 a day.
// - GitHub runs scheduled workflows late, and drops many of them when it is busy. A schedule
//   alone cannot ping every 10 minutes.
//
// So one run stays on duty: it asks the backend every 10 minutes inside the awake hours, sleeps
// between them, and after about five and a half hours starts the next run itself. The schedule
// in the workflow only restarts this relay if it ever breaks.
//
// The awake hours are the core hours on weekdays (by default 09:00 to 19:00 in India), widened
// at both ends, more towards the evening, which also reaches the US morning. Weekends get half
// as many hours, so weekdays get more. Each run reads Neon's real usage for this month and
// spreads what is left over the remaining days, so the month ends just inside the free amount.
// A visit at any other time still wakes the backend, and its cost is counted on the next read.
//
// Settings, all from the environment:
//   RENDER_BACKEND_URL     The Render address, like https://hireflow-api.onrender.com (required)
//   NEON_API_KEY           A Neon API key, to read usage. Without it, fixed hours are used
//   NEON_PROJECT_ID        The Neon project id, like orange-tooth-36639358
//   KEEP_ALIVE_TZ          Time zone of the core hours. Default Asia/Kolkata
//   KEEP_ALIVE_CORE        Core hours as HH:MM-HH:MM. Default 09:00-19:00
//   KEEP_ALIVE_WEEKEND     Share of a weekday's hours that a Saturday or Sunday gets. Default 0.5
//   KEEP_ALIVE_EVERY_MIN   Minutes between asks, 5 to 14. Default 10
//   KEEP_ALIVE_RUN_MINUTES How long one run stays on duty. Default 330
//   KEEP_ALIVE_DRY_RUN     Set to 1 to print this week's awake hours and today's decision only
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

/** Neon's free compute for one project in one month, in compute-unit seconds. */
const FREE_CU_SECONDS = 100 * 3600;
/** Kept free for visits outside the awake hours and for rounding. */
const MARGIN = 0.08;
/** The smallest Neon compute size. An awake hour never costs less than this. */
const MIN_CU = 0.25;
/** Weekday hours when Neon usage cannot be read. With half on weekends, this fits the free plan. */
const FALLBACK_WEEKDAY_HOURS = 12;
/** Of the hours beyond the core, the share added after it. The rest comes before it. */
const EVENING_SHARE = 2 / 3;
/** Asks start this long before the awake hours, so the first visitor never waits for a wake. */
const LEAD_MINUTES = 15;
/** A run shorter than this never starts the next one. */
const MIN_DUTY_MINUTES = 10;

const env = process.env;
const log = (message) => console.log(`${new Date().toISOString().slice(11, 16)} ${message}`);
const warn = (message) => console.log(`::warning::${message}`);

const number = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && value !== '' && value !== undefined
    ? Math.min(max, Math.max(min, parsed))
    : fallback;
};

export function settings(source = env) {
  const core = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(source.KEEP_ALIVE_CORE ?? '');
  const coreStart = core ? (Number(core[1]) % 24) * 60 + (Number(core[2]) % 60) : 9 * 60;
  const coreEnd = core ? (Number(core[3]) % 24) * 60 + (Number(core[4]) % 60) : 19 * 60;
  let timeZone = source.KEEP_ALIVE_TZ || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    warn(`Unknown time zone ${timeZone}. Using Asia/Kolkata.`);
    timeZone = 'Asia/Kolkata';
  }
  return {
    timeZone,
    coreStart,
    coreLength: (coreEnd - coreStart + 1440) % 1440 || 1440,
    weekendShare: number(source.KEEP_ALIVE_WEEKEND, 0.5, 0, 1),
    everyMinutes: number(source.KEEP_ALIVE_EVERY_MIN, 10, 5, 14),
    runMinutes: number(source.KEEP_ALIVE_RUN_MINUTES, 330, 15, 345),
  };
}

const partsCache = new Map();
/** The local date, weekday and minute of the day at a moment, in the given time zone. */
export function localTime(time, timeZone) {
  let format = partsCache.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    partsCache.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(time).map((p) => [p.type, p.value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    weekend: parts.weekday === 'Sat' || parts.weekday === 'Sun',
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Reads this month's Neon usage. Returns null when it cannot, so fixed hours are used. */
async function neonUsage() {
  if (!env.NEON_API_KEY || !env.NEON_PROJECT_ID) return null;
  try {
    const response = await fetch(
      `https://console.neon.tech/api/v2/projects/${encodeURIComponent(env.NEON_PROJECT_ID)}`,
      {
        headers: { Authorization: `Bearer ${env.NEON_API_KEY}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok) {
      warn(`Could not read Neon usage: HTTP ${response.status}. Using fixed hours.`);
      return null;
    }
    const { project } = await response.json();
    return {
      used: Number(project.compute_time_seconds ?? 0),
      active: Number(project.active_time_seconds ?? 0),
      periodEnd: Date.parse(project.consumption_period_end),
    };
  } catch (error) {
    warn(`Could not read Neon usage: ${error.message}. Using fixed hours.`);
    return null;
  }
}

/**
 * Awake hours for a full weekday from now on. A weekend day gets this times the weekend share.
 * The rest of this month's free compute is spread over the days left, weekdays counting fully.
 */
export function weekdayHours(usage, now, config) {
  if (!usage || !Number.isFinite(usage.periodEnd) || usage.periodEnd <= now) {
    return FALLBACK_WEEKDAY_HOURS;
  }
  // The real cost of an awake hour, from this month so far, and never below the smallest size.
  const cuPerHour = Math.max(MIN_CU, usage.active > 600 ? usage.used / usage.active : MIN_CU);
  const leftCuSeconds = FREE_CU_SECONDS * (1 - MARGIN) - usage.used;
  if (leftCuSeconds <= 0) return 0;
  // Days left, each weighted by how many awake hours it gets, counted hour by hour.
  let days = 0;
  let weightedDays = 0;
  for (let time = now; time < usage.periodEnd; time += 3_600_000) {
    const share = Math.min(1, (usage.periodEnd - time) / 3_600_000) / 24;
    days += share;
    weightedDays += share * (localTime(time, config.timeZone).weekend ? config.weekendShare : 1);
  }
  // Each day's early start costs a little too.
  const awakeHoursLeft = leftCuSeconds / cuPerHour / 3600 - (days * LEAD_MINUTES) / 60;
  if (awakeHoursLeft <= 0) return 0;
  return Math.min(24, awakeHoursLeft / Math.max(weightedDays, 1 / 24));
}

/** One day's awake hours as local minutes [start, end). The end may pass midnight. */
export function dayWindow(hours, weekend, config) {
  const length = Math.round(Math.min(24, hours * (weekend ? config.weekendShare : 1)) * 60);
  const extra = length - config.coreLength;
  // Fewer hours than the core: keep its middle. More: widen it, mostly into the evening.
  const start =
    extra <= 0
      ? config.coreStart - Math.round(extra / 2)
      : config.coreStart - Math.round(extra * (1 - EVENING_SHARE));
  return { start, end: start + length };
}

/** True when this moment is inside the awake hours, or just before them. */
export function insideWindow(hours, now, config) {
  // Today's hours, yesterday's when they run past midnight, and tomorrow's when they start
  // before it.
  for (const daysBack of [0, 1, -1]) {
    const local = localTime(now - daysBack * 86_400_000, config.timeZone);
    const { start, end } = dayWindow(hours, local.weekend, config);
    const minute = localTime(now, config.timeZone).minute + daysBack * 1440;
    if (end > start && minute >= start - LEAD_MINUTES && minute < end) return true;
  }
  return false;
}

/** Milliseconds until the next awake hours begin (with the lead), checked minute by minute. */
export function untilNextWindow(hours, now, config, limitMs) {
  for (let offset = 0; offset <= limitMs; offset += 60_000) {
    if (insideWindow(hours, now + offset, config)) return offset;
  }
  return Infinity;
}

async function ping(base) {
  // The ready route also asks the database, so a ping proves both are up.
  const url = `${base.replace(/\/+$/, '')}/api/v1/ready`;
  let status = 0;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      // A sleeping free service can take up to a minute to wake.
      const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      status = response.status;
    } catch {
      status = 0;
    }
    if (status === 200) {
      log(`Backend and database awake${attempt > 1 ? ` (after ${attempt} tries)` : ''}.`);
      return;
    }
    log(`Try ${attempt}: HTTP ${status}`);
    if (attempt < 3) await wait(attempt * 20_000);
  }
  // A warning, not a failed run, so a short outage does not send an email every time.
  const reason = status === 503 ? 'The backend is up but cannot reach the database.' : '';
  warn(`The backend did not answer 200 after 3 tries. Last answer: HTTP ${status}. ${reason}`);
}

/** Starts the next run of this workflow, so the duty passes on without waiting for cron. */
async function relay() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_REF_NAME } = env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) {
    log('Not on GitHub Actions, so no next run is started.');
    return;
  }
  try {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/keep-alive.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({ ref: GITHUB_REF_NAME || 'main' }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (response.status === 204) log('Started the next run.');
    else warn(`Could not start the next run: HTTP ${response.status}. The schedule will retry.`);
  } catch (error) {
    warn(`Could not start the next run: ${error.message}. The schedule will retry.`);
  }
}

const clock = (minute) => {
  const value = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
};

/** Prints the awake hours for the coming week, so the plan can be checked at a glance. */
function printWeek(hours, now, config) {
  log(`Awake hours in ${config.timeZone} (asks start ${LEAD_MINUTES} minutes earlier):`);
  for (let day = 0; day < 7; day++) {
    const local = localTime(now + day * 86_400_000, config.timeZone);
    const { start, end } = dayWindow(hours, local.weekend, config);
    const length = ((end - start) / 60).toFixed(1);
    log(
      `  ${local.day}${local.weekend ? ' weekend' : '        '}  ${clock(start)}-${clock(end)}  ${length} h`,
    );
  }
}

async function main() {
  const base = env.RENDER_BACKEND_URL?.trim();
  if (!base) {
    console.log('::notice::RENDER_BACKEND_URL is not set yet, so there is nothing to ask.');
    return;
  }
  const config = settings();
  const started = Date.now();
  const deadline = started + config.runMinutes * 60_000;
  const tick = config.everyMinutes * 60_000;

  let usage = await neonUsage();
  let usageReadAt = started;
  let hours = weekdayHours(usage, started, config);
  log(
    usage
      ? `Neon this month: ${(usage.used / 3600).toFixed(1)} of 100 compute hours used. ` +
          `A weekday can have ${hours.toFixed(1)} awake hours from now on.`
      : `Neon usage not read, so a weekday has ${hours.toFixed(1)} awake hours.`,
  );

  if (env.KEEP_ALIVE_DRY_RUN === '1') {
    printWeek(hours, started, config);
    log(insideWindow(hours, started, config) ? 'Inside the awake hours now.' : 'Outside now.');
    return;
  }

  while (Date.now() + 60_000 < deadline) {
    const now = Date.now();
    // Usage is read again every hour, so a busy day shortens the rest of the month at once.
    if (now - usageReadAt > 3_600_000) {
      usage = (await neonUsage()) ?? usage;
      usageReadAt = now;
      hours = weekdayHours(usage, now, config);
    }
    if (insideWindow(hours, now, config)) {
      await ping(base);
      await wait(Math.max(0, Math.min(tick - (Date.now() - now), deadline - Date.now())));
      continue;
    }
    const next = untilNextWindow(hours, now, config, deadline - now);
    if (next === Infinity) {
      // Stay on duty anyway, so the next run starts closer to the awake hours.
      log('Outside the awake hours for the rest of this run, so the backend may sleep.');
      await wait(Math.max(0, deadline - Date.now()));
      break;
    }
    log(`Outside the awake hours. Waiting ${Math.round(next / 60_000)} minutes for them.`);
    await wait(next);
  }
  // A guard: a run that ends early never starts the next one, so runs can never loop quickly.
  // The schedule picks the relay up again instead.
  if (Date.now() - started < MIN_DUTY_MINUTES * 60_000) {
    warn('This run ended early, so it does not start the next one. The schedule will.');
    return;
  }
  await relay();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
