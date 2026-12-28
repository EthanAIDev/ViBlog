// Refresh only public data. No visitor or site build needs GitHub credentials.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { identity } from '../site.config.mjs';

const file = new URL('../src/data/github.json', import.meta.url);
const account = new URL(identity.github).pathname.slice(1);
const token = process.env.GITHUB_TOKEN;
const api = 'https://api.github.com';
const dayMs = 86_400_000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);

async function request(url, body) {
  const headers = { 'User-Agent': 'Ethan-Public-Activity', 'Accept-Language': 'en-US' };
  if (url.startsWith(api + '/') && token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
  return body || url.startsWith(api + '/') ? response.json() : response.text();
}

export async function repositories(get = request) {
  const repos = new Map();
  for (let page = 1; ; page++) {
    const batch = await get(
      api + '/users/' + account + '/repos?type=owner&sort=full_name&per_page=100&page=' + page,
    );
    if (!Array.isArray(batch)) throw new Error('Invalid repository list');
    for (const repo of batch) {
      if (repo.private !== false || repo.fork !== false || repo.owner?.login !== account) continue;
      const { name, language, stargazers_count: stars, pushed_at: pushed } = repo;
      if (
        !/^[a-z0-9_.-]+$/i.test(name) ||
        !Number.isSafeInteger(stars) ||
        stars < 0 ||
        !(language === null || typeof language === 'string') ||
        (pushed !== null && !Number.isFinite(Date.parse(pushed)))
      )
        throw new Error('Invalid repository fields');
      if (repos.has(name)) throw new Error('Repository list changed during pagination');
      repos.set(name, { name, language, stars, updated: pushed ? iso(pushed) : null });
    }
    if (batch.length < 100) break;
  }
  if (!repos.size) throw new Error('Empty public repository response');
  // A snapshot commit must not appear as activity or trigger another snapshot.
  const site = repos.get('ViBlog');
  if (site) {
    for (let page = 1; ; page++) {
      const commits = await get(api + '/repos/' + account + '/ViBlog/commits?per_page=100&page=' + page);
      const last = commits.find(
        (item) => item.author?.type !== 'Bot' && item.commit.author.name !== 'github-actions[bot]',
      );
      if (last) {
        site.updated = iso(last.commit.committer.date);
        break;
      }
      if (commits.length < 100) throw new Error('Cannot identify the last site change');
    }
  }
  return [...repos.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

// With no token (local development), use GitHub's own public contribution calendar.
export function publicDays(html) {
  const counts = new Map();
  for (const [, attrs, total] of html.matchAll(/<tool-tip\b([^>]*)>\s*(No|[\d,]+) contributions? on\b/gi)) {
    const key = attrs.match(/\bfor="([^"]+)"/)?.[1];
    if (key) counts.set(key, total === 'No' ? 0 : Number(total.replaceAll(',', '')));
  }
  const days = [];
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const date = cell.match(/\bdata-date="([^"]+)"/)?.[1];
    const key = cell.match(/\bid="([^"]+)"/)?.[1];
    days.push({ date, contributionCount: counts.get(key) });
  }
  return days;
}

export function calendar(days, through) {
  const byDate = new Map(days.map((d) => [d.date, d.contributionCount]));
  const activity = {};
  for (let i = 364; i >= 0; i--) {
    const date = iso(Date.parse(through) - i * dayMs);
    const count = byDate.get(date);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Incomplete GitHub calendar for ' + date);
    if (count) activity[date] = count;
  }
  return activity;
}

async function contributions(through) {
  if (token) {
    try {
      const result = await request(api + '/graphql', {
        query:
          'query Contributions($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}',
        variables: { login: account },
      });
      if (result.errors) throw new Error('GraphQL returned an error');
      return calendar(
        result.data.user.contributionsCollection.contributionCalendar.weeks.flatMap(
          (w) => w.contributionDays,
        ),
        through,
      );
    } catch {
      console.warn('GraphQL unavailable. Checking GitHub’s public calendar.');
    }
  }
  return calendar(
    publicDays(await request('https://github.com/users/' + account + '/contributions')),
    through,
  );
}

export function changed(previous, next) {
  // Update the 365-day window at least monthly, even in a quiet period.
  return (
    previous?.account !== next.account ||
    previous.through.slice(0, 7) !== next.through.slice(0, 7) ||
    JSON.stringify(previous.repos) !== JSON.stringify(next.repos) ||
    JSON.stringify(previous.activity) !== JSON.stringify(next.activity)
  );
}

async function refresh() {
  if (!/^[a-z\d-]+$/i.test(account)) throw new Error('Invalid GitHub username');
  const through = iso(Date.now());
  const [repos, activity] = await Promise.all([repositories(), contributions(through)]);
  const snapshot = { account, through, repos, activity };
  const last = await readFile(file, 'utf8')
    .then(JSON.parse)
    .catch((err) => {
      if (err.code !== 'ENOENT') throw err;
    });
  console.log(
    account,
    through,
    repos.length,
    'original public repos,',
    Object.keys(activity).length,
    'active days',
  );
  if (process.argv.includes('--check') || !changed(last, snapshot)) return;
  const temp = new URL(file.href + '.tmp');
  await writeFile(temp, JSON.stringify(snapshot, null, 2) + '\n');
  await rename(temp, file);
}
if (import.meta.main)
  refresh().catch((err) => {
    console.error('GitHub refresh failed. Keeping the last complete snapshot.', err.message);
    process.exitCode = 1;
  });
