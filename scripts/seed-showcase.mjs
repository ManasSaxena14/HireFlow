// Fills the site with sample companies that post jobs and hire people, so the job feed, careers
// pages, hiring boards and past hires have something real to show. Safe on the live site:
// - Every address ends in .example, a name kept for examples, so no email can reach anyone.
//   Nobody can sign in as these people either, as sign-in needs a code sent by email.
// - It runs once. A company whose web address is already taken is left alone.
// - Each company is marked as a sample, so its jobs carry a label wherever they are shown.
// - New jobs are marked as already checked for alerts, so nobody gets alert emails about them.
// Run it with `pnpm db:showcase`. Render runs it after the migrations on every deploy.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const apiRoot = fileURLToPath(new URL('../apps/api/', import.meta.url));
const require = createRequire(`${apiRoot}package.json`);
const { Client } = require('pg');
const { jobHash } = await import(new URL('../packages/shared/dist/node.js', import.meta.url).href);

const DAY = 86_400_000;
const now = Date.now();
const APP_URL = process.env.APP_URL?.replace(/\/$/, '') ?? null;

/** The same numbers on every run, so every database gets the same sample data. */
function numbers(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}
const rand = numbers(20261213);

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const FIRST = [
  'Aarav',
  'Ananya',
  'Rahul',
  'Priya',
  'Karan',
  'Sneha',
  'Aditya',
  'Kavya',
  'Vivek',
  'Neha',
  'Rohit',
  'Divya',
  'Siddharth',
  'Pooja',
  'Nikhil',
  'Isha',
  'Varun',
  'Riya',
  'Manish',
  'Shreya',
  'Harsh',
  'Tanvi',
  'Yash',
  'Aditi',
  'Kunal',
  'Meghna',
  'Arnav',
  'Sanya',
  'Dhruv',
  'Nandini',
  'Omar',
  'Zoya',
  'Farhan',
  'Ayesha',
  'Gaurav',
  'Pallavi',
  'Ritesh',
  'Swati',
  'Abhinav',
  'Jaya',
];
const LAST = [
  'Sharma',
  'Verma',
  'Iyer',
  'Reddy',
  'Nair',
  'Menon',
  'Gupta',
  'Kulkarni',
  'Chopra',
  'Bhat',
  'Desai',
  'Malhotra',
  'Rao',
  'Pillai',
  'Joshi',
  'Banerjee',
  'Mehta',
  'Saxena',
  'Kapoor',
  'Das',
  'Agarwal',
  'Shetty',
  'Mishra',
  'Patel',
  'Sinha',
  'Bose',
  'Chauhan',
  'Hegde',
  'Qureshi',
  'Ghosh',
];

// [name, city, what they do, jobs they have open, jobs they hired for in the past]
const COMPANIES = [
  [
    'Lumen Analytics',
    'Bengaluru',
    'turns shop data into clear weekly reports',
    ['Data Engineer', 'Product Analyst'],
    ['Senior Data Scientist'],
  ],
  [
    'Kestrel Logistics',
    'Pune',
    'runs same-day delivery for 40 cities',
    ['Operations Manager'],
    ['Backend Engineer', 'Fleet Planner'],
  ],
  [
    'Saffron Health',
    'Hyderabad',
    'books doctor visits and lab tests online',
    ['Android Developer', 'Customer Support Lead'],
    ['Product Designer'],
  ],
  [
    'Brightline Learning',
    'Delhi',
    'builds live classes for school students',
    ['Content Writer'],
    ['Frontend Engineer'],
  ],
  [
    'Monsoon Foods',
    'Mumbai',
    'makes ready-to-cook regional meals',
    ['Supply Chain Analyst', 'Brand Manager'],
    ['Quality Lead'],
  ],
  [
    'Tidewater Finance',
    'Mumbai',
    'helps small shops get working capital',
    ['Risk Analyst'],
    ['Full Stack Engineer', 'Compliance Officer'],
  ],
  [
    'Northstar Robotics',
    'Chennai',
    'builds warehouse robots',
    ['Embedded Engineer', 'Mechanical Designer'],
    ['Robotics Engineer'],
  ],
  [
    'Juniper Studio',
    'Remote',
    'designs apps for early-stage startups',
    ['UX Researcher'],
    ['UI Designer'],
  ],
  [
    'Pinecrest Energy',
    'Ahmedabad',
    'installs rooftop solar for homes',
    ['Sales Executive', 'Site Engineer'],
    ['Project Manager'],
  ],
  [
    'Cobalt Security',
    'Bengaluru',
    'protects company laptops and cloud accounts',
    ['Security Engineer'],
    ['DevOps Engineer', 'Technical Writer'],
  ],
  [
    'Orchid Travel',
    'Jaipur',
    'plans group trips across India',
    ['Travel Consultant', 'Marketing Associate'],
    ['Operations Executive'],
  ],
  [
    'Granite Build',
    'Noida',
    'builds software for construction sites',
    ['QA Engineer'],
    ['Backend Engineer'],
  ],
  [
    'Harbor Retail',
    'Kochi',
    'runs 60 neighbourhood grocery stores',
    ['Store Manager', 'Category Buyer'],
    ['HR Generalist'],
  ],
  [
    'Quill Media',
    'Remote',
    'publishes newsletters on money and careers',
    ['Video Editor'],
    ['Editor', 'Growth Marketer'],
  ],
  [
    'Aster Biotech',
    'Hyderabad',
    'develops low-cost diagnostic kits',
    ['Lab Scientist', 'Regulatory Associate'],
    ['Research Associate'],
  ],
  [
    'Ember Games',
    'Pune',
    'makes mobile games played by 5 million people',
    ['Game Designer'],
    ['Unity Developer'],
  ],
  [
    'Meridian Legal',
    'Delhi',
    'gives startups fixed-price legal help',
    ['Legal Associate'],
    ['Paralegal'],
  ],
  [
    'Willow Home',
    'Bengaluru',
    'sells furniture made by local workshops',
    ['E-commerce Manager', 'Interior Stylist'],
    ['Customer Experience Lead'],
  ],
];

const SKILLS = {
  Engineer: ['TypeScript', 'Node.js', 'PostgreSQL', 'AWS'],
  Developer: ['Kotlin', 'React', 'Git', 'REST APIs'],
  Designer: ['Figma', 'Prototyping', 'User research'],
  Analyst: ['SQL', 'Excel', 'Python', 'Dashboards'],
  Scientist: ['Python', 'Statistics', 'Machine learning'],
  Manager: ['Planning', 'Hiring', 'Stakeholder management'],
  Lead: ['Team leadership', 'Communication', 'Process design'],
  Marketer: ['SEO', 'Email marketing', 'Analytics'],
  Writer: ['Writing', 'Editing', 'Research'],
  default: ['Communication', 'Ownership', 'Problem solving'],
};
const skillsFor = (title) =>
  Object.entries(SKILLS).find(([word]) => title.includes(word))?.[1] ?? SKILLS.default;

const TYPES = ['Full time', 'Full time', 'Full time', 'Contract', 'Part time'];
const STAGES = [
  ['New', 'applied'],
  ['First call', 'screening'],
  ['Interview', 'interview'],
  ['Offer', 'offer'],
  ['Hired', 'hired'],
  ['Not selected', 'rejected'],
];
const REASONS = [
  'Looking for more experience with the tools this team uses.',
  'Another person matched the role more closely.',
  'Wanted someone who could start sooner.',
  'Strong, but the salary hopes were far above the budget.',
];
const TRACKER_STEPS = [
  ['applied', 'Application received'],
  ['screening', 'First round'],
  ['interview', 'Interview'],
  ['offer', 'Offer'],
  ['offer', 'You got the job'],
];

// Job seekers who signed up on HireFlow and were hired through it.
const SEEKERS = [
  'Ira Malhotra',
  'Kabir Sethi',
  'Tara Kulkarni',
  'Neil Fernandes',
  'Mehak Arora',
  'Zubin Irani',
  'Ritika Bhalla',
  'Aman Siddiqui',
  'Leena Thomas',
  'Parth Vyas',
];

const usedNames = new Set();
function personName() {
  for (;;) {
    const name = `${rand.pick(FIRST)} ${rand.pick(LAST)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
}
const emailOf = (name, domain) => `${slugify(name).replace(/-/g, '.')}@${domain}`;

function description(title, company, about, city) {
  const where =
    city === 'Remote' ? 'You can work from anywhere in India.' : `You will work from ${city}.`;
  return [
    `${company} ${about}. We are hiring a ${title} to help us grow.`,
    `What you will do:\n• Own your work from the first idea to the finished result\n• Work closely with a small team and the people who use what we make\n• Share what you learn, and help us decide what to do next`,
    `What we look for:\n• Experience in a similar role, or work you can show us\n• Clear writing and a habit of asking good questions\n• ${skillsFor(title).slice(0, 3).join(', ')}`,
    `${where} We reply to every application within a week.`,
  ].join('\n\n');
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const one = async (text, values) => (await client.query(text, values)).rows[0];

async function addUser(name, email, timezone = 'Asia/Kolkata') {
  const row = await one(
    `INSERT INTO users (email, full_name, timezone)
     VALUES ($1, $2, $3)
     ON CONFLICT (lower(email)) DO UPDATE SET full_name = users.full_name
     RETURNING id`,
    [email, name, timezone],
  );
  return row.id;
}

async function audit(companyId, actorId, action, entityType, entityId, at) {
  await client.query(
    `INSERT INTO audit_logs (company_id, actor_id, action, entity_type, entity_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [companyId, actorId, action, entityType, entityId, at],
  );
}

/** A job with its steps. Past jobs are closed, the others are live on the careers page. */
async function addJob(company, team, title, { past, openedAt, closedAt }) {
  const location = company.city === 'Remote' ? null : company.city;
  const job = await one(
    `INSERT INTO jobs (company_id, title, slug, description, location, employment_type, remote,
                       skills, status, created_by, published_at, closed_at, created_at, matched_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $11, now()) RETURNING id, slug`,
    [
      company.id,
      title,
      slugify(title),
      description(title, company.name, company.about, company.city),
      location,
      rand.pick(TYPES),
      company.city === 'Remote' || rand.int(0, 3) === 0,
      skillsFor(title),
      past ? 'closed' : 'open',
      team.recruiter,
      openedAt,
      closedAt,
    ],
  );
  const stages = {};
  for (const [position, [name, kind]] of STAGES.entries()) {
    const stage = await one(
      `INSERT INTO pipeline_stages (company_id, job_id, name, position, kind)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [company.id, job.id, name, position, kind],
    );
    stages[kind] = stage.id;
  }
  await audit(company.id, team.recruiter, 'job.created', 'job', job.id, openedAt);
  await audit(company.id, team.admin, 'job.published', 'job', job.id, openedAt);
  if (closedAt) await audit(company.id, team.admin, 'job.closed', 'job', job.id, closedAt);
  return { ...job, title, location, stages };
}

/**
 * One person applying and moving through the steps in `path`, a few days apart, with the
 * interview, feedback and notes a real team would leave on the way.
 */
async function addApplicant(company, team, job, path, { appliedAt, name, email, userId }) {
  const candidate = await one(
    `INSERT INTO candidates (company_id, user_id, full_name, email, source, created_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      company.id,
      userId ?? null,
      name,
      email,
      userId ? 'HireFlow' : rand.pick(['Careers page', 'LinkedIn', 'Referral', 'Careers page']),
      appliedAt,
    ],
  );
  const times = [appliedAt];
  for (let step = 1; step < path.length; step++) {
    times.push(
      new Date(times[step - 1].getTime() + rand.int(2, 6) * DAY + rand.int(1, 8) * 3_600_000),
    );
  }
  // Nothing happens in the future: the steps of a recent application are squeezed into the past.
  for (let step = path.length - 1; step > 0; step--) {
    const latest = (step === path.length - 1 ? now : times[step + 1].getTime()) - 3_600_000;
    if (times[step].getTime() > latest) times[step] = new Date(latest);
  }
  const last = path.at(-1);
  const decided = last === 'hired' || last === 'rejected';
  const application = await one(
    `INSERT INTO applications (company_id, job_id, candidate_id, stage_id, score, rejection_reason,
                               applied_at, decided_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      company.id,
      job.id,
      candidate.id,
      job.stages[last],
      path.includes('interview') ? rand.int(3, 5) : null,
      last === 'rejected' ? rand.pick(REASONS) : null,
      appliedAt,
      decided ? times.at(-1) : null,
    ],
  );

  let from = null;
  for (const [index, kind] of path.entries()) {
    const actor = index === 0 ? null : kind === 'hired' ? team.admin : team.recruiter;
    await client.query(
      `INSERT INTO application_stage_events
         (company_id, application_id, from_stage_id, to_stage_id, actor_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [company.id, application.id, from, job.stages[kind], actor, times[index]],
    );
    if (index > 0) {
      await audit(
        company.id,
        actor,
        'application.moved',
        'application',
        application.id,
        times[index],
      );
    }
    from = job.stages[kind];
  }

  const interviewAt = times[path.indexOf('interview')];
  const start = interviewAt ? new Date(interviewAt.getTime() + DAY) : null;
  start?.setUTCHours(5 + rand.int(0, 6), 30, 0, 0);
  if (start && start.getTime() < now) {
    // Done and in the past, so it never clashes with anyone's booked time.
    await client.query(
      `INSERT INTO interviews (company_id, application_id, candidate_id, interviewer_id, during,
                               status, meeting_url, created_by, created_at)
       VALUES ($1, $2, $3, $4, tstzrange($5, $6, '[)'), 'completed',
               'https://meet.example.com/hireflow', $7, $8)`,
      [
        company.id,
        application.id,
        candidate.id,
        team.manager,
        start,
        new Date(start.getTime() + 45 * 60_000),
        team.recruiter,
        interviewAt,
      ],
    );
    const hired = last === 'hired' || last === 'offer';
    for (const [who, rating] of [
      [team.manager, hired ? rand.int(4, 5) : rand.int(2, 3)],
      [team.recruiter, hired ? 5 : rand.int(2, 4)],
    ]) {
      await client.query(
        `INSERT INTO scorecards (company_id, application_id, interviewer_id, rating, recommendation,
                                 comments, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          company.id,
          application.id,
          who,
          rating,
          rating >= 5 ? 'strong_yes' : rating >= 4 ? 'yes' : rating >= 3 ? 'no' : 'strong_no',
          hired
            ? 'Explained past work clearly and asked sharp questions about the team.'
            : 'Good basics, but some gaps for what this role needs right now.',
          new Date(start.getTime() + 2 * 3_600_000),
        ],
      );
    }
    await client.query(
      `INSERT INTO comments (company_id, application_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        company.id,
        application.id,
        team.recruiter,
        hired ? 'Everyone liked this one. Moving ahead.' : 'Thanked them for their time.',
        new Date(start.getTime() + 3 * 3_600_000),
      ],
    );
  }

  // A job seeker with an account follows the application on their own job board.
  if (userId) {
    const card = await one(
      `INSERT INTO tracked_applications (user_id, title, company_name, job_url, location, source,
                                         status, applied_at, skills, job_hash,
                                         company_application_id, created_at, tags)
       VALUES ($1, $2, $3, $4, $5, 'HireFlow', 'offer', $6, $7, $8, $9, $6, '{hired}')
       RETURNING id`,
      [
        userId,
        job.title,
        company.name,
        APP_URL ? `${APP_URL}/c/${company.slug}/jobs/${job.slug}` : null,
        job.location,
        appliedAt,
        skillsFor(job.title),
        jobHash(job.title, company.name, job.location),
        application.id,
      ],
    );
    let previous = null;
    for (const [index, [status, note]] of TRACKER_STEPS.entries()) {
      await client.query(
        `INSERT INTO application_events (tracked_application_id, from_status, to_status, note,
                                         created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [card.id, previous, status, note, times[index]],
      );
      previous = status;
    }
  }
  return times.at(-1);
}

const summary = { companies: 0, jobs: 0, applications: 0, hires: 0, skipped: 0 };
const seekers = SEEKERS.map((name) => {
  usedNames.add(name);
  return { name, email: emailOf(name, 'jobseekers.example') };
});

try {
  await client.query('BEGIN');
  for (const [index, [name, city, about, openTitles, pastTitles]] of COMPANIES.entries()) {
    const slug = slugify(name);
    const domain = `${slug.replace(/-/g, '')}.example`;
    if (await one('SELECT 1 FROM companies WHERE slug = $1', [slug])) {
      summary.skipped++;
      continue;
    }
    const createdAt = new Date(now - rand.int(170, 220) * DAY);
    const company = {
      ...(await one(
        'INSERT INTO companies (name, slug, created_at, sample) VALUES ($1, $2, $3, true) RETURNING id',
        [name, slug, createdAt],
      )),
      name,
      slug,
      city,
      about,
    };
    summary.companies++;

    const team = {};
    for (const role of ['admin', 'recruiter', 'hiring_manager']) {
      const member = personName();
      const userId = await addUser(member, emailOf(member, domain));
      await client.query(
        `INSERT INTO memberships (company_id, user_id, role, created_at) VALUES ($1, $2, $3, $4)`,
        [company.id, userId, role, createdAt],
      );
      team[role === 'hiring_manager' ? 'manager' : role] = userId;
    }
    await audit(company.id, team.admin, 'company.created', 'company', company.id, createdAt);

    // Finished hiring rounds: everyone applied, most were turned down, one was hired.
    for (const [round, title] of pastTitles.entries()) {
      const openedAt = new Date(now - rand.int(60, 150) * DAY - round * 20 * DAY);
      const job = await addJob(company, team, title, { past: true, openedAt, closedAt: null });
      summary.jobs++;
      let lastHire = openedAt;
      const paths = [
        ['applied', 'screening', 'interview', 'offer', 'hired'],
        ['applied', 'screening', 'interview', 'rejected'],
        ['applied', 'screening', 'interview', 'rejected'],
        ['applied', 'screening', 'rejected'],
        ['applied', 'screening', 'rejected'],
        ...Array.from({ length: rand.int(2, 5) }, () => ['applied', 'rejected']),
      ];
      for (const path of paths) {
        const hired = path.at(-1) === 'hired';
        const seeker = hired && round === 0 ? seekers[index] : undefined;
        const person = seeker ?? { name: personName() };
        const userId = seeker ? await addUser(seeker.name, seeker.email) : null;
        const decidedAt = await addApplicant(company, team, job, path, {
          appliedAt: new Date(
            openedAt.getTime() + rand.int(1, 10) * DAY + rand.int(0, 20) * 3_600_000,
          ),
          name: person.name,
          email: seeker?.email ?? emailOf(person.name, 'mail.example'),
          userId,
        });
        summary.applications++;
        if (hired) {
          summary.hires++;
          lastHire = decidedAt;
        }
      }
      const closedAt = new Date(lastHire.getTime() + rand.int(1, 3) * DAY);
      await client.query('UPDATE jobs SET closed_at = $2 WHERE id = $1', [job.id, closedAt]);
      await audit(company.id, team.admin, 'job.closed', 'job', job.id, closedAt);
    }

    // Jobs that are live now, with people at different steps.
    for (const title of openTitles) {
      const openedAt = new Date(now - rand.int(3, 25) * DAY);
      const job = await addJob(company, team, title, { past: false, openedAt, closedAt: null });
      summary.jobs++;
      const paths = [
        ['applied'],
        ['applied'],
        ['applied', 'screening'],
        ['applied', 'screening', 'interview'],
        ['applied', 'rejected'],
      ].slice(0, rand.int(2, 5));
      for (const path of paths) {
        const person = personName();
        const appliedAt = new Date(
          Math.min(now - 3 * DAY, openedAt.getTime() + rand.int(0, 3) * DAY),
        );
        await addApplicant(company, team, job, path, {
          appliedAt,
          name: person,
          email: emailOf(person, 'mail.example'),
        });
        summary.applications++;
      }
    }
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}

console.log(
  summary.companies === 0
    ? 'Sample companies are already there. Nothing to add.'
    : `Sample data added: ${summary.companies} companies, ${summary.jobs} jobs, ` +
        `${summary.applications} applications and ${summary.hires} hires.`,
);
