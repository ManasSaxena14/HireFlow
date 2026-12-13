-- Up Migration
-- The job feed now shows the jobs companies post on HireFlow, instead of jobs read from outside
-- job boards. The outside jobs and their sources go, and alerts point at posted jobs.
DROP TABLE alert_deliveries;
DROP TABLE feed_jobs;
DROP TABLE feed_sources;

ALTER TABLE jobs
  -- Set once the job has been checked against everyone's alerts, so it is only sent once.
  ADD COLUMN matched_at timestamptz,
  ADD COLUMN search tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) STORED;

-- Jobs already live were posted before alerts covered them, so they are not sent now.
UPDATE jobs SET matched_at = now() WHERE status = 'open';

CREATE INDEX jobs_search ON jobs USING gin (search);
CREATE INDEX jobs_location_trgm ON jobs USING gin (location gin_trgm_ops);
CREATE INDEX jobs_open_newest ON jobs ((coalesce(published_at, created_at)) DESC, id DESC)
  WHERE status = 'open';
CREATE INDEX jobs_not_matched ON jobs (published_at) WHERE status = 'open' AND matched_at IS NULL;

CREATE TABLE alert_deliveries (
  alert_id uuid NOT NULL REFERENCES job_alerts (id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  delivered_at timestamptz,
  PRIMARY KEY (alert_id, job_id)
);
CREATE INDEX alert_deliveries_job ON alert_deliveries (job_id);
CREATE INDEX alert_deliveries_waiting ON alert_deliveries (alert_id) WHERE delivered_at IS NULL;

-- Down Migration
-- The outside jobs cannot come back. The tables return empty, and alert history is lost.
DROP TABLE alert_deliveries;
DROP INDEX jobs_not_matched;
DROP INDEX jobs_open_newest;
DROP INDEX jobs_location_trgm;
DROP INDEX jobs_search;
ALTER TABLE jobs DROP COLUMN search, DROP COLUMN matched_at;

CREATE TABLE feed_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('greenhouse', 'lever', 'remotive', 'adzuna', 'rss')),
  config jsonb NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  last_status text,
  last_error text
);

CREATE TABLE feed_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES feed_sources (id) ON DELETE CASCADE,
  external_id text NOT NULL,
  title text NOT NULL,
  company_name text NOT NULL,
  location text,
  remote boolean NOT NULL DEFAULT false,
  url text NOT NULL,
  description text,
  skills text[] NOT NULL DEFAULT '{}',
  posted_at timestamptz,
  job_hash text NOT NULL UNIQUE,
  search tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' || coalesce(company_name, '') || ' ' || coalesce(description, '')
    )
  ) STORED,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  matched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);
CREATE INDEX feed_jobs_search ON feed_jobs USING gin (search);
CREATE INDEX feed_jobs_newest ON feed_jobs ((coalesce(posted_at, created_at)) DESC, id DESC);
CREATE INDEX feed_jobs_last_seen ON feed_jobs (last_seen_at);
CREATE INDEX feed_jobs_not_matched ON feed_jobs (created_at) WHERE matched_at IS NULL;
CREATE INDEX feed_jobs_location_trgm ON feed_jobs USING gin (location gin_trgm_ops);

CREATE TABLE alert_deliveries (
  alert_id uuid NOT NULL REFERENCES job_alerts (id) ON DELETE CASCADE,
  feed_job_id uuid NOT NULL REFERENCES feed_jobs (id) ON DELETE CASCADE,
  delivered_at timestamptz,
  PRIMARY KEY (alert_id, feed_job_id)
);
CREATE INDEX alert_deliveries_job ON alert_deliveries (feed_job_id);
CREATE INDEX alert_deliveries_waiting ON alert_deliveries (alert_id) WHERE delivered_at IS NULL;
