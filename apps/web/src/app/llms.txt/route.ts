import { SITE_URL } from '@/lib/site-url';

// Built once at deploy time and served as a plain file.
export const dynamic = 'force-static';

/** A short Markdown summary of the site for language models, as described at llmstxt.org. */
export function GET() {
  const body = `# HireFlow

> HireFlow is a two-sided hiring platform. Job seekers track every job they apply for on one
> board, and companies post jobs, take applications and run their hiring with their team.

## For job seekers

- [Create an account](${SITE_URL}/register): free, no card needed
- [Sign in](${SITE_URL}/login)
- Job board: every application moves from Saved to Applied, First round, Interview and Offer
- Job feed and alerts: every open job companies post on HireFlow, with email alerts for new ones
- Resume check: a 0 to 100 match score for any job, with the skills found and missing
- Interview practice with spaced reviews, and interview booking

## For companies

- Post jobs on a public careers page, review candidates on a shared board, score them with
  scorecards, and book interviews with the team
- Hiring numbers, an activity log, and a record of past hires for company admins

## More

- [Home](${SITE_URL}/)
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
