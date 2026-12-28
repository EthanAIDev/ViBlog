import assert from 'node:assert/strict';
import test from 'node:test';
import { calendar, publicDays, repositories, changed } from './sync-github.mjs';
import { nextNote, visitMoment } from '../src/lib/companion.mjs';
import { identity } from '../site.config.mjs';

const account = new URL(identity.github).pathname.slice(1);
const repo = {
  owner: { login: account },
  private: false,
  fork: false,
  name: 'ViBlog',
  language: null,
  stargazers_count: 8,
  pushed_at: '2026-01-06T12:00:00Z',
};
test('counts only original public repos across all pages, without publishing extra fields', async () => {
  const excluded = [{ private: true }, { fork: true }, { owner: { login: 'another' } }];
  const repos = await repositories(async (url) => {
    if (url.includes('/commits?') && url.endsWith('page=1'))
      return Array(100).fill({ author: { type: 'Bot' } });
    if (url.includes('/commits?'))
      return [
        { author: { type: 'Bot' } },
        { author: null, commit: { author: { name: 'github-actions[bot]' } } },
        {
          author: { type: 'User' },
          commit: { author: { name: 'developer' }, committer: { date: '2026-01-02T23:51:00Z' } },
        },
      ];
    if (url.endsWith('page=1'))
      return [
        repo,
        ...Array.from({ length: 99 }, (_, i) => ({
          ...repo,
          name: 'excluded' + i,
          ...excluded[i % excluded.length],
        })),
      ];
    assert.ok(url.endsWith('page=2'));
    return [
      {
        ...repo,
        name: 'alpha',
        language: 'Python',
        description: 'omit',
        stargazers_count: 0,
        pushed_at: null,
      },
    ];
  });
  assert.deepEqual(repos, [
    { name: 'alpha', language: 'Python', stars: 0, updated: null },
    { name: 'ViBlog', language: null, stars: 8, updated: '2026-01-02' },
  ]);
});
test('incomplete or inconsistent repo responses never become snapshots', async () => {
  await assert.rejects(
    repositories(async () => []),
    /Empty/,
  );
  await assert.rejects(
    repositories(async () => [repo, repo]),
    /pagination/,
  );
  await assert.rejects(
    repositories(async () => [{ ...repo, stargazers_count: -1 }]),
    /Invalid/,
  );
});
test('calendar associates public counts with the correct dates regardless of HTML order', () => {
  const html = `<td id="a" data-date="2024-02-29"></td><td data-date="2024-03-01" id="b"></td><td id="c" data-date="2024-03-02"></td>
 <tool-tip for="c">1,004 contributions on March 2</tool-tip><tool-tip id="t" for="a">1 contribution on February 29</tool-tip><tool-tip for="b">No contributions on March 1</tool-tip>`;
  assert.deepEqual(
    publicDays(html).map((d) => d.contributionCount),
    [1, 0, 1004],
  );
  const days = Array.from({ length: 366 }, (_, i) => ({
    date: new Date(Date.UTC(2024, 2, 2 - i)).toISOString().slice(0, 10),
    contributionCount: i === 365 ? 10 : 0,
  }));
  const complete = [...publicDays(html), ...days.slice(3)];
  assert.deepEqual(calendar(complete, '2024-03-02'), { '2024-02-29': 1, '2024-03-02': 1004 });
  assert.throws(() => calendar(complete.slice(1), '2024-03-02'), /Incomplete/);
  assert.throws(
    () => calendar([...complete, { date: '2024-02-29', contributionCount: -1 }], '2024-03-02'),
    /Incomplete/,
  );
});
test('skip empty daily commits, publish real changes and monthly rollovers', () => {
  const previous = { account, through: '2026-11-01', repos: [repo], activity: {} };
  assert.ok(changed(undefined, previous));
  assert.ok(!changed(previous, { ...previous, through: '2026-11-02' }));
  assert.ok(changed(previous, { ...previous, through: '2026-12-01' }));
  assert.ok(changed(previous, { ...previous, activity: { '2026-10-31': 2 } }));
  assert.ok(changed(previous, { ...previous, repos: [{ ...repo, stargazers_count: 10 }] }));
});
test('desktop follows the visitor’s clock and calendar, including lunar dates', () => {
  const times = [0, 4, 5, 10, 11, 13, 14, 17, 18, 22, 23].map((h) => visitMoment(new Date(2026, 4, 6, h)));
  assert.deepEqual(
    times.map((t) => t.salute),
    [
      '夜深了',
      '夜深了',
      '早上好',
      '早上好',
      '中午好',
      '中午好',
      '下午好',
      '下午好',
      '晚上好',
      '晚上好',
      '夜深了',
    ],
  );
  assert.equal(times.filter((t) => t.sleepy).length, 3);
  for (const [month, day, decoration] of [
    [1, 1, 'star'],
    [2, 17, 'lantern'],
    [3, 3, 'lantern'],
    [9, 25, 'moon'],
    [10, 31, 'pumpkin'],
    [12, 25, 'santa'],
  ]) {
    assert.equal(visitMoment(new Date(2026, month - 1, day, 12)).decoration, decoration);
  }
});
test('drawing another note cannot repeat the previous title with multiple posts', () => {
  assert.equal(nextNote(0, -1), -1);
  assert.equal(nextNote(1, 0), 0);
  assert.equal(nextNote(3, -1, 0.99), 2);
  for (let i = 0; i < 3; i++)
    for (const value of [0, 0.51, 0.99]) {
      const n = nextNote(3, i, value);
      assert.ok(n !== i && n >= 0 && n < 3);
    }
});
