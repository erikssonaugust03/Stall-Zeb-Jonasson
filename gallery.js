(function () {
  'use strict';

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (text, className, action) => {
    const node = element('button', className, text);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  };
  const enlargeHint = () => {
    const hint = element('span', 'gallery-enlarge');
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/></svg>';
    return hint;
  };
  const sources = images => [...new Set(images.filter(source =>
    typeof source === 'string' &&
    (/^https:\/\//.test(source) || /^\/(?!\/)/.test(source))
  ))];

  function setImage(image, source, title, sizes) {
    image.alt = title;
    window.publicImages.set(image, source, { sizes, eager: true });
  }

  let viewer;
  let viewerImage;
  let viewerTitle;
  let viewerCount;
  let viewerError;
  let previous;
  let next;
  let current;

  function showViewerImage(index) {
    current.index = (index + current.images.length) % current.images.length;
    viewerError.hidden = true;
    const number = current.index + 1;
    setImage(viewerImage, current.images[current.index], current.title + ' – bild ' + number, '100vw');
    viewerCount.textContent = 'Bild ' + number + ' av ' + current.images.length;
  }

  function createViewer() {
    viewer = element('dialog', 'image-viewer');
    viewer.setAttribute('aria-labelledby', 'image-viewer-title');
    const header = element('div', 'image-viewer-header');
    viewerTitle = element('h2');
    viewerTitle.id = 'image-viewer-title';
    const close = button('Stäng', 'image-viewer-close', () => viewer.close());
    header.append(viewerTitle, close);
    const frame = element('div', 'image-viewer-frame');
    viewerImage = element('img');
    viewerError = element('p', 'gallery-error', 'Bilden kunde inte laddas. Prova en annan bild.');
    viewerError.setAttribute('role', 'status');
    viewerError.hidden = true;
    viewerImage.addEventListener('error', () => { viewerError.hidden = false; });
    frame.append(viewerImage, viewerError);
    const controls = element('div', 'image-viewer-controls');
    previous = button('← Föregående', '', () => showViewerImage(current.index - 1));
    next = button('Nästa →', '', () => showViewerImage(current.index + 1));
    viewerCount = element('span');
    viewerCount.setAttribute('role', 'status');
    viewerCount.setAttribute('aria-live', 'polite');
    controls.append(previous, viewerCount, next);
    viewer.append(header, frame, controls);
    document.body.append(viewer);

    viewer.addEventListener('keydown', event => {
      if (!current || current.images.length < 2) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showViewerImage(current.index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    let touch;
    frame.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 ? {
        x: event.touches[0].clientX, y: event.touches[0].clientY
      } : null;
    }, { passive: true });
    frame.addEventListener('touchend', event => {
      if (!touch || event.changedTouches.length !== 1) return;
      const dx = event.changedTouches[0].clientX - touch.x;
      const dy = event.changedTouches[0].clientY - touch.y;
      touch = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && current.images.length > 1) {
        showViewerImage(current.index + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    frame.addEventListener('touchcancel', () => { touch = null; });
    viewer.addEventListener('click', event => {
      if (event.target !== viewer) return;
      const rect = viewer.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
    });
    viewer.addEventListener('close', () => {
      document.body.classList.remove('image-viewer-open');
      const opener = current?.opener;
      current = null;
      touch = null;
      viewerImage.removeAttribute('src');
      viewerImage.removeAttribute('srcset');
      if (opener?.isConnected) opener.focus();
    });
  }

  function open(images, title, index, opener) {
    const photos = sources(images);
    if (!photos.length) return;
    if (!viewer) createViewer();
    current = { images: photos, title, index: 0, opener };
    viewerTitle.textContent = title;
    previous.hidden = photos.length < 2;
    next.hidden = photos.length < 2;
    showViewerImage(Number.isInteger(index) ? index : 0);
    document.body.classList.add('image-viewer-open');
    if (!viewer.open) viewer.showModal();
  }

  function mount(container, images, title, compact = false) {
    const photos = sources(images);
    container.replaceChildren();
    container.classList.add('site-gallery');
    if (!photos.length) return;
    let selected = 0;
    const thumbnails = [];
    const count = element('p', 'gallery-count');
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    const image = element('img');
    const stage = button('', 'gallery-stage', () => open(photos, title, selected, stage));
    const hint = enlargeHint();
    stage.append(image, hint);
    const error = element('p', 'gallery-error', 'Bilden kunde inte laddas.');
    error.hidden = true;
    image.addEventListener('error', () => { error.hidden = false; });
    const select = index => {
      selected = index;
      error.hidden = true;
      setImage(image, photos[index], title, '(max-width: 760px) 100vw, 55vw');
      stage.setAttribute('aria-label', 'Öppna större bild ' + (index + 1) + ' av ' + title);
      count.textContent = 'Bild ' + (index + 1) + ' av ' + photos.length;
      thumbnails.forEach((thumb, position) => thumb.setAttribute('aria-pressed', String(position === index)));
    };
    if (!compact) container.append(stage, error, count);
    if (photos.length > 1 || compact) {
      const strip = element('div', 'gallery-thumbnails');
      strip.setAttribute('role', 'group');
      strip.setAttribute('aria-label', 'Bilder på ' + title);
      photos.forEach((source, index) => {
        const thumb = button('', 'gallery-thumbnail', () => {
          if (compact) open(photos, title, index, thumb);
          else select(index);
        });
        thumb.setAttribute('aria-label', (compact ? 'Öppna bild ' : 'Visa bild ') + (index + 1) + ' av ' + title);
        const thumbnail = element('img');
        window.publicImages.set(thumbnail, source, { sizes: compact ? '(max-width: 600px) 45vw, 240px' : '100px' });
        thumbnail.alt = '';
        thumb.append(thumbnail);
        thumbnails.push(thumb);
        strip.append(thumb);
      });
      if (compact) strip.classList.add('gallery-grid');
      container.append(strip);
    }
    if (!compact) select(0);
  }

  function bindHero(container, images, title) {
    const image = container.querySelector('img');
    if (!image || container.querySelector('button')) return;
    const trigger = button('', 'gallery-hero-button', () => open(images, title, 0, trigger));
    trigger.setAttribute('aria-label', 'Öppna bilder på ' + title);
    image.before(trigger);
    trigger.append(image, enlargeHint());
  }

  window.siteGallery = { mount, bindHero };
})();
