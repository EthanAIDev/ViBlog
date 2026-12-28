import snapshot from '../data/github.json';
import { identity } from '../../site.config.mjs';

const { repos, activity, through, account } = snapshot;
if (new URL(identity.github).pathname !== '/' + account)
  throw new Error('Refresh the public GitHub snapshot for this account first.');
export const totals = { repos: repos.length, stars: repos.reduce((sum, repo) => sum + repo.stars, 0) };
export const recent = repos
  .filter((repo) => repo.updated && repo.name !== account)
  .sort((a, b) => b.updated!.localeCompare(a.updated!))
  .slice(0, 3);
const languages = new Map<string, number>();
for (const { language } of repos) {
  if (language) languages.set(language, (languages.get(language) || 0) + 1);
}
export const mainLanguages = [...languages].sort((a, b) => b[1] - a[1]).slice(0, 4);

export function contributionGrid() {
  const counts: Record<string, number> = activity;
  const days = Array.from({ length: 365 }, (_, i) => {
    const date = new Date(Date.parse(through) - (364 - i) * 86400000);
    const key = date.toISOString().slice(0, 10);
    return { key, count: counts[key] ?? 0, day: date.getUTCDay(), month: date.getUTCMonth() + 1 };
  });
  const start = days[0].day;
  const sum = days.reduce((n, d) => n + d.count, 0);
  const labels = days.flatMap((d, i) => {
    const col = Math.floor((i + start) / 7);
    if (d.key.endsWith('-01') && col < 51) return [{ month: d.month, col }];
    return [];
  });
  return { days, start, labels, sum, through, account };
}
