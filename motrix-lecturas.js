(function () {
  function previewFor(rawUrl) {
    const source = new URL(rawUrl, location.href);
    if (source.protocol !== 'https:' && source.origin !== location.origin) return null;
    if (source.hostname === 'drive.google.com') {
      const id = source.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1] ?? source.searchParams.get('id');
      if (!id || !/^[\w-]+$/.test(id)) return null;
      const preview = new URL('https://drive.google.com/file/d/' + id + '/preview');
      const key = source.searchParams.get('resourcekey');
      if (key) preview.searchParams.set('resourcekey', key);
      preview.hash = source.hash;
      return preview.href;
    }
    const preview = new URL('https://docs.google.com/gview');
    preview.searchParams.set('embedded', '1');
    preview.searchParams.set('url', source.href);
    return preview.href;
  }

  const correctedPages = {
    '1XbbmdTl_7kGsrPVL9JfH6Gk-qVditZfp': [1, 2, 93, 94, 104, 106, 109, 110, 116, 120, 122, 124, 125, 155],
    '1AzoiUZ7QSBnI7k86AAX04p64_CpETMcu': [54, 57]
  };

  function rotationControls(viewport, frame, initialAngle = 0) {
    const rotate = document.createElement('button');
    rotate.type = 'button';
    rotate.className = 'motrix-reading-close';
    rotate.textContent = 'Girar 90°';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'motrix-reading-close';
    reset.textContent = 'Restablecer';
    reset.disabled = true;
    const actions = document.createElement('div');
    actions.className = 'motrix-reading-actions';
    actions.append(rotate, reset);
    let angle;
    function orient(degrees) {
      angle = degrees % 360;
      viewport.classList.toggle('motrix-reading-quarter', angle % 180 !== 0);
      frame.style.setProperty('--motrix-reading-angle', angle + 'deg');
      reset.disabled = angle === 0;
    }
    rotate.addEventListener('click', () => orient(angle + 90));
    reset.addEventListener('click', () => orient(0));
    orient(initialAngle);
    return { actions, orient, get angle() { return angle; } };
  }

  function openReading(link, preview) {
    const infographic = link.hasAttribute('data-study-infographic');
    const source = new URL(link.href);
    const id = source.hostname === 'drive.google.com' && source.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1];
    const page = Number(source.hash.match(/^#page=(\d+)$/)?.[1]);
    const corrected = infographic && correctedPages[id]?.includes(page)
      ? './infografias-orientadas/' + (id.startsWith('1Xbb') ? 'ef' : 'pedagogia') + '-' + page + '.webp'
      : null;
    const image = corrected || infographic && /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(source.pathname);
    const dialog = document.createElement('dialog');
    dialog.className = 'motrix-reading';
    dialog.setAttribute('aria-labelledby', 'motrix-reading-title');

    const heading = document.createElement('h2');
    heading.id = 'motrix-reading-title';
    heading.textContent = link.dataset.studyPdf || link.textContent.trim();
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'motrix-reading-close';
    close.textContent = 'Cerrar';
    close.addEventListener('click', () => dialog.close());
    const toolbar = document.createElement('div');
    toolbar.className = 'motrix-reading-toolbar';
    const viewport = document.createElement('div');
    viewport.className = 'motrix-reading-viewport';
    const frame = document.createElement(image ? 'img' : 'iframe');
    frame.title = heading.textContent;
    if (image) frame.alt = heading.textContent;
    frame.src = corrected || (image ? link.href : preview);
    viewport.append(frame);
    const rotation = rotationControls(viewport, frame, Number(link.dataset.studyAngle) || 0);
    rotation.actions.append(close);
    toolbar.append(heading, rotation.actions);
    const original = document.createElement('a');
    original.href = link.dataset.studyPdfOriginal || link.href;
    original.target = '_blank';
    original.rel = 'noopener noreferrer';
    original.textContent = infographic ? 'Abrir infografía original' : 'Abrir PDF original';
    const footer = document.createElement('p');
    if (corrected) {
      const enlarge = document.createElement('a');
      enlarge.href = corrected;
      enlarge.target = '_blank';
      enlarge.rel = 'noopener noreferrer';
      enlarge.textContent = 'Ampliar lámina';
      footer.append(enlarge, ' · ');
    }
    footer.append(original);
    dialog.append(toolbar, viewport, footer);
    dialog.addEventListener('close', () => {
      dialog.remove();
      link.focus();
    });
    document.body.append(dialog);
    dialog.showModal();
    close.focus();
  }

  window.motrixPdfCarousel = function (parent, documents, label) {
    const slides = documents.map(document => {
      const href = document.url || 'https://drive.google.com/file/d/' + document.id + '/view';
      return { ...document, href, preview: previewFor(href) };
    });
    if (!slides.length) return;
    const carousel = document.createElement('section');
    carousel.className = 'motrix-pdf-carousel';
    carousel.setAttribute('aria-label', label + ' · PDF');
    carousel.setAttribute('aria-roledescription', 'carrusel');
    const heading = document.createElement('h4');
    const controls = document.createElement('div');
    controls.className = 'motrix-pdf-controls';
    const status = document.createElement('span');
    status.setAttribute('aria-live', 'polite');
    const previous = document.createElement('button');
    previous.type = 'button';
    previous.textContent = '← Anterior';
    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = 'Siguiente →';
    controls.append(previous, status, next);
    const viewport = document.createElement('div');
    viewport.className = 'motrix-reading-viewport motrix-pdf-viewport';
    const frame = document.createElement('iframe');
    frame.loading = 'lazy';
    viewport.append(frame);
    const rotation = rotationControls(viewport, frame);
    rotation.actions.classList.add('motrix-pdf-rotation');
    rotation.actions.addEventListener('click', () => {
      expand.dataset.studyAngle = String(rotation.angle);
    });
    const links = document.createElement('div');
    links.className = 'motrix-pdf-links';
    const expand = document.createElement('a');
    expand.className = 'action';
    expand.textContent = 'Ver PDF aquí';
    expand.target = '_blank';
    expand.rel = 'noopener noreferrer';
    const original = document.createElement('a');
    original.textContent = 'Abrir original';
    original.target = '_blank';
    original.rel = 'noopener noreferrer';
    links.append(expand, original);
    carousel.append(heading, controls, rotation.actions, viewport, links);
    parent.append(carousel);

    let index = 0;
    function show(nextIndex) {
      const previousIndex = index;
      index = Math.max(0, Math.min(nextIndex, slides.length - 1));
      if (index !== previousIndex) {
        rotation.orient(0);
        delete expand.dataset.studyAngle;
      }
      const slide = slides[index];
      heading.textContent = slide.title;
      viewport.hidden = rotation.actions.hidden = !slide.preview;
      if (slide.preview && frame.src !== slide.preview) frame.src = slide.preview;
      frame.title = 'Vista previa de ' + slide.title;
      expand.href = slide.href;
      expand.dataset.studyPdf = slide.title;
      expand.dataset.studyPdfOriginal = slide.original || slide.href;
      original.href = slide.original || slide.href;
      status.textContent = (index + 1) + ' de ' + slides.length;
      previous.disabled = index === 0;
      next.disabled = index === slides.length - 1;
    }

    previous.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));
    let touchStart = null;
    controls.addEventListener('touchstart', event => {
      touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    controls.addEventListener('touchend', event => {
      if (!touchStart) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - touchStart.x;
      const dy = touch.clientY - touchStart.y;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
      touchStart = null;
    }, { passive: true });
    controls.addEventListener('touchcancel', () => { touchStart = null; });
    show(0);
  };

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('#contenido a[href]');
    if (!link) return;
    const studyLink = document.body.dataset.apartado === 'temas' &&
      (link.classList.contains('mx-lectura-pdf') || /\.pdf$/i.test(new URL(link.href).pathname));
    if (!link.hasAttribute('data-study-pdf') && !studyLink) return;
    const preview = previewFor(link.href);
    if (!preview) return;
    event.preventDefault();
    openReading(link, preview);
  });
})();
