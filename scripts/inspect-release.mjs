import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { site, resolveSite, identity } from '../site.config.mjs';

const directory = process.env.BUILD_DIR || 'dist';
const checks = [];
const readManifest = async (name) =>
  JSON.parse(await fs.readFile(path.join(directory, name, 'manifest.json'), 'utf8'));
const articles = await readManifest('articles');
const projects = await readManifest('projects');
const routes = [
  'index.html',
  'posts/index.html',
  'projects/index.html',
  'about/index.html',
  '404.html',
  ...articles.map(({ id }) => `articles/${id}/index.html`),
  ...projects.map(({ id }) => `projects/${id}/index.html`),
];
async function check(name, run) {
  try {
    await run();
    checks.push({ name, pass: true });
  } catch (error) {
    checks.push({ name, pass: false, error: error.message });
  }
}

await check('unconfigured preview cannot be indexed', () =>
  assert.deepEqual(resolveSite({}), { siteUrl: undefined, indexable: false }),
);

await check('release requires a valid public HTTPS origin', () => {
  for (const SITE_URL of [
    undefined,
    'http://localhost:3000',
    'https://localhost.',
    'https://local.localhost',
    'https://127.0.0.1',
    'https://127.0.0.2',
    'https://192.168.1.2',
    'https://10.0.0.5',
    'https://[::ffff:127.0.0.1]',
    'http://release.test',
    'https://release.test/subpath',
    'https://user:password@release.test',
    'https://release.test/?id=1',
  ]) {
    assert.throws(() => resolveSite({ SITE_ENV: 'production', SITE_URL }));
  }
  assert.deepEqual(resolveSite({ SITE_ENV: 'production', SITE_URL: 'https://release.test/' }), {
    siteUrl: 'https://release.test',
    indexable: true,
  });
});

const robots = await fs.readFile(path.join(directory, 'robots.txt'), 'utf8');
const sitemap = await fs.readFile(path.join(directory, 'sitemap.xml'), 'utf8');
await check('crawler rules match the chosen release environment', () => {
  assert.ok(robots.includes(site.indexable ? 'Allow: /' : 'Disallow: /'));
  if (site.indexable) assert.ok(robots.includes(`Sitemap: ${site.siteUrl}/sitemap.xml`));
  assert.ok(!sitemap.includes('localhost') && !sitemap.includes('404') && !sitemap.includes('.html?'));
  if (site.siteUrl) assert.equal((sitemap.match(/<loc>/g) || []).length, routes.length - 1);
  else assert.equal((sitemap.match(/<loc>/g) || []).length, 0);
});

await check('all content routes have correct index and sharing metadata', async () => {
  for (const route of routes) {
    const html = await fs.readFile(path.join(directory, route), 'utf8');
    const indexable = site.indexable && route !== '404.html';
    assert.ok(
      html.includes(`name="robots" content="${indexable ? 'index, follow' : 'noindex, nofollow'}"`),
      route,
    );
    assert.ok(html.includes('property="og:image"'), route);
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), route);
    const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    if (site.siteUrl && route !== '404.html') {
      assert.ok(canonical?.startsWith(site.siteUrl + '/'), route);
      assert.ok(!canonical.includes('?') && !canonical.includes('#'));
    } else {
      assert.equal(canonical, undefined, route);
    }
  }
});

await check('page caches expire without serving stale HTML across deployments', async () => {
  const headers = await fs.readFile(path.join(directory, '_headers'), 'utf8');
  for (const pattern of ['/', '/*.html', '/projects/*', '/posts/*', '/articles/*', '/about/*']) {
    const rule = headers.split(/\r?\n\r?\n/).find((block) => block.split(/\r?\n/)[0] === pattern);
    assert.match(rule ?? '', /Cache-Control:.*must-revalidate/i, pattern);
    assert.doesNotMatch(rule, /stale-while-revalidate/i, pattern);
  }
});

await check('all pages provide navigation, a single heading and a two-mode theme switch', async () => {
  for (const route of routes) {
    const html = await fs.readFile(path.join(directory, route), 'utf8');
    const release = process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12);
    if (release) assert.ok(html.includes(`data-release="${release}"`), route);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, route);
    assert.equal((html.match(/data-theme-toggle\b/g) || []).length, 1, route);
    assert.ok(!html.includes('data-theme-choice='), route);
    assert.ok(html.includes('id="main-nav"') && html.includes('id="quick-search"'), route);
    assert.ok(!html.includes('href="/preview/'), route);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    for (const [, target] of html.matchAll(/\s(?:popovertarget|data-dialog|aria-controls)="([^"]+)"/g)) {
      assert.ok(ids.has(target), route + ' missing target #' + target);
    }
  }
});

await check('pages and social metadata use the configured public name', async () => {
  const name = identity.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  for (const route of routes) {
    const html = await fs.readFile(path.join(directory, route), 'utf8');
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.ok(
      route === 'index.html' ? title?.startsWith(name + ' — ') : title?.endsWith(' — ' + name),
      route,
    );
    assert.ok(html.includes(`property="og:site_name" content="${name.replaceAll('"', '&quot;')}"`), route);
    assert.ok(html.includes('data-copy="' + identity.email + '"'), route);
  }
});

await check('project previews link to the matching project and its original gallery', async () => {
  const listing = await fs.readFile(path.join(directory, 'projects/index.html'), 'utf8');
  for (const { id } of projects) {
    const page = await fs.readFile(path.join(directory, 'projects', id, 'index.html'), 'utf8');
    assert.ok(listing.includes(`href="/projects/${id}/"`), id);
    for (const html of [listing, page]) assert.ok(html.includes(`data-demo="${id}"`), id);
    assert.ok(page.includes('data-gallery-image="/projects/' + id + '/'), id);
  }
});

await check('demos have static results, accessible playback and links to original images', async () => {
  for (const id of ['p001', 'p002']) {
    const detail = await fs.readFile(path.join(directory, 'projects', id, 'index.html'), 'utf8');
    assert.match(detail, /<demo-motion\b[^>]*data-scene="result"/);
    assert.match(detail, /<button\b[^>]*data-replay[^>]*aria-label="从头播放演示"/);
    assert.match(detail, /<button\b[^>]*data-toggle[^>]*aria-label="暂停演示"/);
    assert.ok(detail.includes(id === 'p001' ? '−1.84%' : '2025-09-30'));
    assert.ok(detail.includes(id === 'p001' ? '23,906' : 'trade_date'));
    assert.match(detail, /class="process records /);
    assert.ok(detail.includes('查看原始界面'));
  }
});

await check('case studies keep section anchors, original gallery and adjacent navigation', async () => {
  for (const { id } of projects) {
    const detail = await fs.readFile(path.join(directory, 'projects', id, 'index.html'), 'utf8');
    assert.ok(detail.includes('id="overview"'));
    if (['p001', 'p002', 'p003'].includes(id)) {
      for (const key of ['features', 'implementation', 'technology'])
        assert.ok(detail.includes('<details id="' + key + '"'), id + ' ' + key);
      assert.ok(detail.includes('class="gallery-grid"'));
    }
    for (const [button, caption] of detail.matchAll(/<button\b[^>]*data-caption="([^"]+)"[^>]*>/g)) {
      if (button.includes('aria-label="放大查看'))
        assert.ok(button.includes(`aria-label="放大查看${caption}"`), id);
    }
    if (projects.length > 1) assert.match(detail, /<a [^>]*rel="next"/);
    if (projects.length > 2) assert.match(detail, /<a [^>]*rel="prev"/);
  }
});

await check('static flowcharts include local SVG geometry and a source disclosure', async () => {
  for (const { id } of articles) {
    const md = await fs.readFile(path.join(directory, 'articles', id, 'index.md'), 'utf8');
    if (!/^```mermaid\s+(?:flowchart|graph)\s/m.test(md)) continue;
    const html = await fs.readFile(path.join(directory, 'articles', id, 'index.html'), 'utf8');
    assert.ok(html.includes('class="mermaid-diagram static-flow"'), id);
    assert.ok(html.includes('class="node"') && html.includes('查看图表源码'), id);
    assert.ok(!html.includes('fonts.googleapis.com') && !html.includes('class="language-mermaid"'), id);
  }
});

await check('site links, anchors and local display images resolve in the static output', async () => {
  const origin = 'https://site.invalid';
  const pages = new Map();
  for (const route of routes) {
    pages.set(
      '/' + route.replace(/index\.html$/, ''),
      await fs.readFile(path.join(directory, route), 'utf8'),
    );
  }
  const files = new Set();
  for (const [pathname, html] of pages) {
    for (const [, href] of html.matchAll(/<a\s[^>]*?\bhref="([^"]+)"/g)) {
      const url = new URL(href, origin + pathname);
      if (url.origin !== origin) continue;
      const target = pages.get(url.pathname);
      if (!target) {
        files.add(decodeURIComponent(url.pathname));
      } else if (url.hash) {
        const id = decodeURIComponent(url.hash.slice(1));
        assert.ok(target.includes('id="' + id + '"'), pathname + ' has no target for ' + href);
      }
    }
    for (const [, src] of html.matchAll(/\b(?:src|data-gallery-image)="(\/[^/"][^"]*)"/g)) {
      files.add(decodeURIComponent(new URL(src, origin).pathname));
    }
  }
  for (const src of files) {
    assert.ok((await fs.stat(path.join(directory, src))).size > 0, src);
  }
});

await check('home desk has six objects, linked projects and article previews', async () => {
  const html = await fs.readFile(path.join(directory, 'index.html'), 'utf8');
  assert.equal((html.match(/class="toy"/g) || []).length, 6);
  assert.equal((html.match(/class="project-chip"/g) || []).length, Math.min(projects.length, 2));
  assert.equal((html.match(/class="note-link"/g) || []).length, Math.min(articles.length, 5));
  assert.equal((html.match(/<crt-face\b/g) || []).length, 1);
  assert.equal((html.match(/class="chip-peek"/g) || []).length, Math.min(projects.length, 2));
  assert.equal((html.match(/class="read-this"/g) || []).length, articles.length);
  assert.ok(html.includes('id="object-crt"') && html.includes('href="/about/#activity"'));
  assert.ok(!html.includes('SiliconHero'));
});

await check('about page contains all 365 days from the public activity snapshot', async () => {
  const snapshot = JSON.parse(await fs.readFile('src/data/github.json', 'utf8'));
  const about = await fs.readFile(path.join(directory, 'about/index.html'), 'utf8');
  assert.ok(about.includes('ISTJ') && !about.includes('常用工具'));
  assert.ok(about.includes('id="activity"') && about.includes('@' + snapshot.account));
  const days = [...about.matchAll(/data-day="([^"]+)" data-count="(\d+)"/g)];
  assert.equal(days.length, 365);
  for (const [i, [, date, count]] of days.entries()) {
    const expected = new Date(Date.parse(snapshot.through) - (364 - i) * 86400000).toISOString().slice(0, 10);
    assert.equal(date, expected);
    assert.equal(Number(count), snapshot.activity[date] ?? 0);
  }
});

await check('share image is a real 1200 by 630 JPEG', async () => {
  const { default: sharp } = await import('sharp');
  const metadata = await sharp(path.join(directory, 'social/cover.jpg')).metadata();
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 630);
  assert.equal(metadata.format, 'jpeg');
});

await check(
  'responsive display assets exist and heavy hero plates & CJK font bundles are eliminated',
  async () => {
    const manifest = JSON.parse(await fs.readFile(path.join(directory, 'media/manifest.json'), 'utf8'));
    for (const image of Object.values(manifest)) {
      for (const variant of image.variants) {
        assert.equal((await fs.stat(path.join(directory, variant.src))).size, variant.bytes);
      }
    }
    for (const route of [
      'index.html',
      'about/index.html',
      'projects/p001/index.html',
      'articles/10000001/index.html',
    ]) {
      const html = await fs.readFile(path.join(directory, route), 'utf8');
      assert.ok(/<img[^>]+srcset="[^"]+\/media\//.test(html), route);
    }
    const astroFiles = await fs.readdir(path.join(directory, '_astro'));
    const heavyCjkFonts = astroFiles.filter((f) => /noto-(sans|serif)-sc/i.test(f));
    assert.equal(heavyCjkFonts.length, 0, `Unexpected heavy CJK font chunks: ${heavyCjkFonts.join(', ')}`);
  },
);

await fs.mkdir('.impeccable/review', { recursive: true });
await fs.writeFile(
  process.env.RELEASE_REPORT || '.impeccable/review/release-acceptance.json',
  JSON.stringify(
    {
      buildDirectory: directory,
      siteUrl: site.siteUrl,
      environment: site.indexable ? 'production' : 'preview',
      checks,
    },
    null,
    2,
  ),
);
console.log(JSON.stringify(checks, null, 2));
if (checks.some((check) => !check.pass)) process.exitCode = 1;
