export function initGallery(signal: AbortSignal) {
  const dialog = document.querySelector<HTMLDialogElement>('#gallery-dialog');
  if (!dialog) return;
  document.querySelectorAll<HTMLImageElement>('.prose img').forEach((image) => {
    if (image.closest('a,button')) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'article-image-button';
    trigger.dataset.galleryImage = image.dataset.original || image.src;
    trigger.dataset.caption = image.alt || '文章配图';
    trigger.setAttribute('aria-label', '放大查看' + trigger.dataset.caption);
    image.replaceWith(trigger);
    trigger.append(image);
  });
  const triggers = [...document.querySelectorAll<HTMLButtonElement>('[data-gallery-image]')];
  // Project covers are also present in the screenshot gallery.
  const ordered = [...triggers].sort(
    (a, b) => Number(a.classList.contains('case-hero')) - Number(b.classList.contains('case-hero')),
  );
  const slides = [
    ...new Map(ordered.map((button) => [button.dataset.galleryImage!, button.dataset.caption!])).entries(),
  ];
  const image = dialog.querySelector<HTMLImageElement>('.dialog-image img')!;
  const caption = dialog.querySelector('figcaption')!;
  const counter = dialog.querySelector('.counter')!;
  const original = dialog.querySelector<HTMLAnchorElement>('.original-image')!;
  const close = dialog.querySelector<HTMLButtonElement>('.dialog-close')!;
  let index = 0;
  function display(i: number) {
    index = (i + slides.length) % slides.length;
    const [src, alt] = slides[index];
    image.src = src;
    image.alt = alt;
    caption.textContent = alt;
    original.href = src;
    counter.textContent = index + 1 + ' / ' + slides.length;
  }
  for (const trigger of triggers) {
    trigger.addEventListener(
      'click',
      () => {
        display(slides.findIndex(([src]) => src === trigger.dataset.galleryImage));
        dialog.showModal();
      },
      { signal },
    );
  }
  close.addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog || (e.target as Element).matches('.viewer,.dialog-image')) dialog.close();
    },
    { signal },
  );
  dialog.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((button) => {
    button.hidden = slides.length < 2;
    button.addEventListener('click', () => display(index + Number(button.dataset.step)), { signal });
  });
  dialog.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft') display(index - 1);
      if (e.key === 'ArrowRight') display(index + 1);
    },
    { signal },
  );
  let start: Touch | undefined;
  dialog.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : undefined;
    },
    { passive: true, signal },
  );
  dialog.addEventListener(
    'touchend',
    (e) => {
      if (!start || (visualViewport?.scale || 1) > 1) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) display(index - Math.sign(dx));
      start = undefined;
    },
    { passive: true, signal },
  );
}
