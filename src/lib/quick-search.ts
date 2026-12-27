export function initSearch(signal: AbortSignal) {
  const trigger = document.querySelector<HTMLButtonElement>('[data-quick-search]')!;
  const dialog = document.querySelector<HTMLDialogElement>('#quick-search')!;
  const input = dialog.querySelector('input')!;
  const links = [...dialog.querySelectorAll<HTMLAnchorElement>('#quick-list a')];
  const entries = links.map((a) => [a.textContent, a.dataset.terms].join(' ').toLowerCase());
  const status = dialog.querySelector('[role=status]')!;
  const empty = dialog.querySelector('p')!;
  let matches = links;
  let active = 0;
  function mark(index: number, scroll = false) {
    if (!matches.length) return;
    matches[active]?.classList.remove('on');
    active = (index + matches.length) % matches.length;
    matches[active].classList.add('on');
    if (scroll) matches[active].scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  function search() {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    matches = links.filter((link, i) => {
      link.classList.remove('on');
      link.hidden = !words.every((word) => entries[i].includes(word));
      return !link.hidden;
    });
    empty.hidden = matches.length !== 0;
    status.textContent = matches.length + ' 条结果';
    mark(0, true);
  }
  function open() {
    if (dialog.open) return;
    input.value = '';
    dialog.showModal();
    input.focus({ preventScroll: true });
    search();
  }
  trigger.addEventListener('click', open, { signal });
  input.addEventListener('input', search, { signal });
  links.forEach((link) => {
    link.addEventListener('pointermove', () => mark(matches.indexOf(link)), { signal });
    link.addEventListener('focus', () => mark(matches.indexOf(link)), { signal });
    link.addEventListener('click', () => dialog.close(), { signal });
  });
  dialog.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog) dialog.close();
    },
    { signal },
  );
  dialog.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        mark(active + (e.key === 'ArrowDown' ? 1 : -1), true);
        if (document.activeElement !== input) matches[active]?.focus();
      } else if (e.key === 'Enter' && e.target === input && matches.length) {
        e.preventDefault();
        matches[active].click();
      }
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open();
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !(e.target as Element)?.closest('input,textarea,select,[contenteditable]')
      ) {
        e.preventDefault();
        const local = document.querySelector<HTMLInputElement>('#article-search');
        if (local) local.focus();
        else open();
      }
    },
    { signal },
  );
}
