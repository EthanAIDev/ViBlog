import { initSearch } from './quick-search';
import { initGallery } from './gallery';

type ThemeMode = 'dark' | 'light';
let pageScope: AbortController | undefined;
let diagramSequence = 0;
let initializedDocument: HTMLElement | undefined;
let navTimer = 0;
let themeTimer = 0;
const themeKey = 'viblog-theme';
const currentTheme = (): ThemeMode => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function syncTheme(doc: Document, theme: ThemeMode) {
  doc.documentElement.dataset.theme = theme;
  const toggle = doc.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  if (toggle) {
    toggle.title = theme === 'dark' ? '切换到浅色' : '切换到深色';
    toggle.setAttribute('aria-label', toggle.title);
  }
  doc
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'light' ? '#f9f9f7' : '#101113');
}

function setTheme(theme: ThemeMode) {
  document.documentElement.classList.add('changing-theme');
  syncTheme(document, theme);
  clearTimeout(themeTimer);
  themeTimer = window.setTimeout(() => document.documentElement.classList.remove('changing-theme'), 300);
  if (pageScope) void rerenderMermaidForTheme(pageScope.signal).catch(() => {});
}

window.addEventListener('storage', (event) => {
  if (event.key === themeKey && (event.newValue === 'light' || event.newValue === 'dark')) {
    setTheme(event.newValue);
  }
});

function initHeader(signal: AbortSignal) {
  syncTheme(document, currentTheme());
  document.querySelector('[data-theme-toggle]')?.addEventListener(
    'click',
    () => {
      const theme = currentTheme() === 'light' ? 'dark' : 'light';
      setTheme(theme);
      try {
        localStorage.setItem(themeKey, theme);
      } catch {
        /* The current tab still uses this preference. */
      }
    },
    { signal },
  );

  const nav = document.querySelector<HTMLElement>('#main-nav')!;
  const menu = document.querySelector<HTMLButtonElement>('.menu-toggle')!;
  const underneath = document.querySelectorAll<HTMLElement>('main, .site-footer, [data-back-to-top]');
  const show = (open: boolean) => {
    nav.classList.toggle('open', open);
    for (const el of underneath) el.inert = open;
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? '关闭主导航' : '打开主导航');
  };
  menu.addEventListener(
    'click',
    () => {
      show(!nav.classList.contains('open'));
      if (nav.classList.contains('open') && menu.matches(':focus-visible')) nav.querySelector('a')?.focus();
    },
    { signal },
  );
  document.addEventListener(
    'click',
    (e) => {
      if (nav.classList.contains('open') && !menu.contains(e.target as Node)) show(false);
    },
    { signal },
  );
  document.addEventListener(
    'focusin',
    (e) => {
      if (!(e.target as Element).closest('.site-header')) show(false);
    },
    { signal },
  );
  matchMedia('(max-width:760px)').addEventListener('change', () => show(false), { signal });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        show(false);
        menu.focus();
      }
    },
    { signal },
  );
}

function initScroll(signal: AbortSignal) {
  const header = document.querySelector<HTMLElement>('.site-header')!;
  const top = document.querySelector<HTMLButtonElement>('[data-back-to-top]')!;
  const progress = document.querySelector<HTMLElement>('.reading-progress');
  const article = document.querySelector<HTMLElement>('.article-shell');
  const nav = document.querySelector<HTMLElement>('[data-outline]');
  let parent: HTMLAnchorElement | undefined;
  const links = [...(nav?.querySelectorAll('a') || [])].flatMap((link) => {
    const section = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!link.classList.contains('toc-subheading')) parent = link;
    return section ? [{ link, section, parent }] : [];
  });
  const mobileToc = document.querySelector<HTMLDetailsElement>('.article-toc');
  mobileToc?.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('a')) mobileToc.open = false;
    },
    { signal },
  );
  top.addEventListener(
    'click',
    () => {
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      document.querySelector<HTMLElement>('.brand')?.focus({ preventScroll: true });
    },
    { signal },
  );

  let frame = 0;
  let active: HTMLAnchorElement | undefined;
  const sync = () => {
    frame = 0;
    const atEnd = document.documentElement.scrollHeight - innerHeight - scrollY;
    header.classList.toggle('scrolled', scrollY > 8);
    top.hidden = scrollY < 480;
    top.classList.toggle('near-end', atEnd < 110);
    if (article && progress) {
      const bottom = article.getBoundingClientRect().bottom + scrollY - innerHeight;
      progress.style.transform = 'scaleX(' + Math.min(1, Math.max(0, scrollY / Math.max(1, bottom))) + ')';
    }
    if (!nav || !links.length || !nav.offsetWidth) return;
    let current = links[0];
    for (const item of links) {
      if (atEnd > 12 && item.section.getBoundingClientRect().top > header.offsetHeight + 55) break;
      current = item;
    }
    const next = current.link;
    if (next !== active) {
      for (const item of links) {
        if (item.link.classList.contains('toc-subheading')) item.link.hidden = item.parent !== current.parent;
        item.link.classList.toggle('in-section', item.link === current.parent);
      }
      active?.removeAttribute('aria-current');
      next.setAttribute('aria-current', 'location');
      active = next;
      if (
        next.offsetTop < nav.scrollTop ||
        next.offsetTop + next.offsetHeight > nav.scrollTop + nav.clientHeight
      ) {
        nav.scrollTop = next.offsetTop - nav.clientHeight / 3;
      }
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(sync);
  };
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { signal });
  const observer = new ResizeObserver(schedule);
  observer.observe(document.body);
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  sync();
}

function bindCopy(button: HTMLButtonElement, value: () => string, signal: AbortSignal) {
  const label = button.querySelector('span') || button;
  const idle = label.textContent || '复制';
  label.setAttribute('aria-live', 'polite');
  let timer = 0;
  button.addEventListener(
    'click',
    async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(value());
        if (signal.aborted) return;
        button.dataset.copied = 'true';
        label.textContent = '已复制';
      } catch {
        label.textContent = '请手动复制';
      }
      timer = window.setTimeout(() => {
        delete button.dataset.copied;
        label.textContent = idle;
      }, 1800);
    },
    { signal },
  );
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
}

// Native details preserve keyboard behaviour and still work without JS.
// For old links inside a section, reveal its ancestors before positioning.
function initCase(signal: AbortSignal) {
  const content = document.querySelector('.technical');
  if (!content) return;
  const expand = (hash: string) => {
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      return;
    }
    const target = document.getElementById(id);
    if (!target || !content.contains(target)) return;
    let section = target.closest('details');
    while (section) {
      section.open = true;
      section = section.parentElement?.closest('details') ?? null;
    }
    return target;
  };
  const reveal = () => expand(location.hash)?.scrollIntoView({ block: 'start', behavior: 'instant' });
  reveal();
  window.addEventListener('hashchange', reveal, { signal });
  document.querySelectorAll<HTMLAnchorElement>('.case-nav a').forEach((link) =>
    link.addEventListener(
      'click',
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented)
          return;
        // Expand before the client router measures the anchor. Its pushState
        // does not dispatch a native hashchange for same-page navigation.
        expand(link.hash);
      },
      { signal },
    ),
  );
  const grid = document.querySelector<HTMLElement>('.gallery-grid');
  if (!grid) return;
  const controls = document.querySelectorAll<HTMLButtonElement>('.gallery-steppers button');
  const sync = () => {
    const end = grid.scrollWidth - grid.clientWidth;
    for (const b of controls) {
      b.hidden = end < 2;
      b.disabled = b.dataset.page === '-1' ? grid.scrollLeft < 2 : grid.scrollLeft > end - 2;
    }
  };
  for (const b of controls)
    b.addEventListener(
      'click',
      () => {
        if (grid.children.length < 2) return;
        const step =
          grid.children[1].getBoundingClientRect().left - grid.children[0].getBoundingClientRect().left;
        if (step)
          grid.scrollBy({
            left: step * Number(b.dataset.page),
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
      },
      { signal },
    );
  grid.addEventListener('scroll', sync, { signal, passive: true });
  window.addEventListener('resize', sync, { signal });
  sync();
}

function initializePage() {
  if (initializedDocument === document.body) return;
  initializedDocument = document.body;
  pageScope?.abort();
  const { signal } = (pageScope = new AbortController());
  initHeader(signal);
  initSearch(signal);
  initScroll(signal);
  initGallery(signal);
  initCase(signal);

  document.querySelectorAll<HTMLButtonElement>('[data-copy], [data-copy-url]').forEach((button) => {
    bindCopy(button, () => button.dataset.copy || location.origin + location.pathname, signal);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-dialog]').forEach((button) => {
    const modal = document.getElementById(button.dataset.dialog!) as HTMLDialogElement;
    button.addEventListener('click', () => modal.showModal(), { signal });
    modal.addEventListener(
      'click',
      (e) => {
        if (e.target !== modal) return;
        const r = modal.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          modal.close();
      },
      { signal },
    );
  });
  document.querySelectorAll<HTMLElement>('.prose pre').forEach((pre) => {
    const code = pre.querySelector('code');
    if (!code || code.classList.contains('language-mermaid')) return;
    const lang = code.className.match(/language-([a-z0-9+#-]+)/i)?.[1] || 'Code';
    const toolbar = document.createElement('div');
    toolbar.className = 'code-bar';
    toolbar.textContent = lang;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-code';
    copy.textContent = '复制代码';
    bindCopy(copy, () => code.textContent || '', signal);
    toolbar.append(copy);
    pre.before(toolbar);
    pre.tabIndex = 0;
  });
  void renderDiagrams(signal).catch(() => {
    /* Source stays available if rendering fails. */
  });
}

function getMermaidThemeConfig(theme: ThemeMode) {
  if (theme === 'light') {
    return {
      darkMode: false,
      background: '#ffffff',
      primaryColor: '#eef4ff',
      primaryTextColor: '#0f1726',
      primaryBorderColor: '#3b6fc2',
      lineColor: '#3b5b8c',
      secondaryColor: '#f3f7fc',
      secondaryTextColor: '#1e2f4a',
      secondaryBorderColor: '#9fb6d8',
      tertiaryColor: '#f8fafd',
      tertiaryTextColor: '#27344a',
      clusterBkg: '#f4f7fc',
      clusterBorder: '#b7c7de',
      edgeLabelBackground: '#ffffff',
      fontFamily: '"Manrope Variable", "PingFang SC", "Microsoft YaHei", sans-serif',
    };
  }
  return {
    darkMode: true,
    background: '#1c1e23',
    primaryColor: '#132036',
    primaryTextColor: '#e8effa',
    primaryBorderColor: '#4c70a6',
    lineColor: '#7ea6df',
    secondaryColor: '#182740',
    secondaryTextColor: '#dbe7fa',
    secondaryBorderColor: '#3f5b85',
    tertiaryColor: '#101a2b',
    tertiaryTextColor: '#d0dcf0',
    clusterBkg: '#0e1726',
    clusterBorder: '#334866',
    edgeLabelBackground: '#1c1e23',
    fontFamily: '"Manrope Variable", "PingFang SC", "Microsoft YaHei", sans-serif',
  };
}

function configureDiagrams(mermaid: (typeof import('mermaid'))['default']) {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    layout: 'dagre',
    htmlLabels: false,
    look: 'classic',
    flowchart: { rankSpacing: 28, nodeSpacing: 24, padding: 11, wrappingWidth: 218, minNodeWidth: 0 },
    themeVariables: getMermaidThemeConfig(currentTheme()),
  });
}

// Measure the rendered flowchart in the article, after Mermaid removes its
// temporary layout tree. Its provisional viewport can clip the last branch.
function fitFlowchart(container: HTMLElement) {
  const svg = container.querySelector<SVGSVGElement>('svg.flowchart');
  if (!svg) return;
  const { x, y, width, height } = svg.getBBox();
  if (!(width && height)) return;
  const pad = 12;
  svg.setAttribute('viewBox', [x - pad, y - pad, width + 2 * pad, height + 2 * pad].join(' '));
  svg.style.maxWidth = width + 2 * pad + 'px';
}

async function renderDiagrams(signal: AbortSignal) {
  const diagrams = [
    ...document.querySelectorAll<HTMLElement>('.prose code.language-mermaid:not([data-rendering])'),
  ];
  if (!diagrams.length) return;
  diagrams.forEach((code) => {
    code.dataset.rendering = 'true';
  });
  const { default: mermaid } = await import('mermaid');
  if (signal.aborted) {
    diagrams.forEach((code) => delete code.dataset.rendering);
    return;
  }
  configureDiagrams(mermaid);
  for (const code of diagrams) {
    if (signal.aborted || !code.isConnected) {
      delete code.dataset.rendering;
      continue;
    }
    const source = code.textContent || '';
    try {
      const { svg } = await mermaid.render(`diagram-${diagramSequence++}`, source);
      if (signal.aborted || !code.isConnected) {
        delete code.dataset.rendering;
        continue;
      }
      const container = document.createElement('div');
      container.className = 'mermaid-diagram';
      container.dataset.mermaidSrc = source;
      container.setAttribute('aria-label', '流程图');
      container.innerHTML = svg;
      code.closest('pre')?.replaceWith(container);
      fitFlowchart(container);
    } catch {
      delete code.dataset.rendering;
    }
  }
}

async function rerenderMermaidForTheme(signal: AbortSignal) {
  const containers = [...document.querySelectorAll<HTMLElement>('.mermaid-diagram[data-mermaid-src]')];
  if (!containers.length) return;
  const { default: mermaid } = await import('mermaid');
  if (signal.aborted) return;
  configureDiagrams(mermaid);
  for (const container of containers) {
    if (signal.aborted || !container.isConnected) continue;
    const source = container.dataset.mermaidSrc || '';
    try {
      const { svg } = await mermaid.render(`diagram-${diagramSequence++}`, source);
      if (!signal.aborted && container.isConnected) {
        container.innerHTML = svg;
        fitFlowchart(container);
      }
    } catch {
      /* Keep previous SVG if re-render fails. */
    }
  }
}

document.addEventListener('astro:before-preparation', (event) => {
  clearTimeout(navTimer);
  navTimer = window.setTimeout(() => document.querySelector('.nav-progress')?.classList.add('busy'), 180);
  // Let the browser load a complete document across deployments. Swapping just
  // the page would keep the previous release's custom elements and listeners.
  const release = document.documentElement.dataset.release;
  if (!release) return;
  const load = event.loader;
  event.loader = async () => {
    await load();
    if (release !== event.newDocument.documentElement.dataset.release) event.preventDefault();
  };
});
document.addEventListener('astro:before-swap', (event) => {
  syncTheme(event.newDocument, currentTheme());
  pageScope?.abort();
});
document.addEventListener('astro:after-swap', () => {
  clearTimeout(navTimer);
  initializePage();
});
document.addEventListener('astro:page-load', initializePage);
initializePage();
