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

  const privateDrivePdfs = new Map([
    ['1dSUqJ8p63MxcfZ6akoYGAYOg_JKoMBNW', 'buenas-practicas-comunicacion.pdf'],
    ['1MaLoXOlyUNfKvo2OzE1AYv9jSK82Wl_f', 'buenas-practicas-salud.pdf'],
    ['1_z3UvIwpXdbEfW6jdoT9MRcgVA7xO1sV', 'actividad-fisica-unicef.pdf'],
    ['1L0t_G3E_dx95Z4DJxk-EUSZW4syh1O0Z', 'oficio-00052-2026.pdf'],
    ['1oyg8RCDtl8i_DQit9UNZ0Hf8VqE59xaN', 'pardef-2026.pdf'],
    ['1uERKdQZypX_HMG-Rw1zm_FHmO7Y0lVED', 'esquema-corporal-extracto.pdf'],
    ['1bxN7Z3v3N5TNjIks7BXVdVfNShQ_JoG-', 'principios-pedagogicos-extracto.pdf']
  ]);
  const privatePdfNames = new Set([
    ...privateDrivePdfs.values(),
    'flexibilidad-laminas.pdf', 'fuerza-laminas.pdf',
    'resistencia-laminas.pdf', 'velocidad-laminas.pdf'
  ]);

  function privatePdfName(url) {
    const base = new URL('./lector-pdf/', location.href);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
    const name = url.pathname.slice(base.pathname.length);
    return privatePdfNames.has(name) ? name : null;
  }

  const cnebId = '13ep8Gn57ZDSXGOcLHBOwXs1o52lV9tFn';
  const cnebPages = [21,29,30,31,32,33,34,35,36,37,38,48,49,50,51,52,53,54,55,56,57,58,59,60,170,171,172,173,176,177,178,179,180,181];
  function isCneb(url) {
    return (url.hostname === 'drive.google.com' && url.pathname.startsWith('/file/d/' + cnebId + '/')) ||
      (url.hostname === 'www.minedu.gob.pe' && url.pathname === '/curriculo/pdf/curriculo-nacional-de-la-educacion-basica.pdf');
  }

  function pdfSource(href) {
    const source = new URL(href, location.href);
    if (source.protocol !== 'https:' && source.origin !== location.origin) return null;
    if (isCneb(source)) return new URL('./lector-pdf/cneb-seleccion.pdf', location.href).href;
    if (source.hostname !== 'drive.google.com') {
      return /\.pdf$/i.test(source.pathname) ? source.href : null;
    }
    const id = source.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1] || source.searchParams.get('id');
    if (!id || !/^[\w-]+$/.test(id)) return null;
    if (privateDrivePdfs.has(id)) return new URL('./lector-pdf/' + privateDrivePdfs.get(id), location.href).href;
    if (id === '1QQ9dlXS9GlXxPaUKgDZWnNKFZ2Bi9LzY') return new URL('./lector-pdf/corporeidad-minedu.pdf', location.href).href;
    if (id === '1UzHgu9KklXgSNZr977xgJrsBVykozvHD') return new URL('./lector-pdf/fuerza-laminas.pdf', location.href).href;
    const url = new URL('https://drive.usercontent.google.com/download');
    url.searchParams.set('id', id);
    url.searchParams.set('export', 'download');
    if (source.searchParams.has('resourcekey')) url.searchParams.set('resourcekey', source.searchParams.get('resourcekey'));
    return url.href;
  }

  const bookStates = new WeakMap();
  let pdfModule;
  async function decodePdf(bytes) {
    pdfModule ??= import('./lector-pdf/pdf.min.mjs').then(pdf => {
      pdf.GlobalWorkerOptions.workerSrc = new URL('./lector-pdf/pdf.worker.min.mjs', location.href).href;
      return pdf;
    });
    const pdf = await pdfModule;
    return pdf.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  }

  async function loadPdf(url) {
    const source = new URL(url, location.href);
    const privateName = privatePdfName(source);
    if (privateName) {
      const { auth } = await import('./motrix-cuenta.js');
      const { data: { session }, error: sessionError } = await auth.auth.getSession();
      if (sessionError || !session) throw new Error('Cuenta requerida');
      const { data, error } = await auth.storage.from('motrix-materiales').download(privateName);
      if (error || !data) throw new Error('Material privado no disponible para esta cuenta');
      return decodePdf(await data.arrayBuffer());
    }
    const sources = [url];
    if (source.hostname === 'drive.usercontent.google.com') {
      const alternate = new URL('https://drive.google.com/uc');
      alternate.search = source.search;
      sources.push(alternate.href);
    }
    let failure;
    for (const href of sources) {
      try {
        const response = await fetch(href, { credentials: 'omit', signal: AbortSignal.timeout(7000) });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const bytes = await response.arrayBuffer();
        if (new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-')) return decodePdf(bytes);
        throw new Error('La respuesta de origen no es un PDF');
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  function showBook(parent, href, title, state) {
    const url = pdfSource(href);
    if (!url) return;
    const book = document.createElement('section');
    book.className = 'motrix-book';
    book.setAttribute('aria-label', 'Lectura por páginas de ' + title);
    const navigation = document.createElement('div');
    navigation.className = 'motrix-pdf-controls';
    const status = document.createElement('span');
    status.setAttribute('aria-live', 'polite');
    function button(label) {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = label;
      return element;
    }
    const previous = button('← Anterior');
    const next = button('Siguiente →');
    navigation.append(previous, status, next);
    const actions = document.createElement('div');
    actions.className = 'motrix-reading-actions motrix-pdf-rotation';
    const rotate = button('Girar hoja 90°');
    const reset = button('Restablecer');
    rotate.className = reset.className = 'motrix-reading-close';
    actions.append(rotate, reset);
    const display = document.createElement('div');
    display.className = 'motrix-book-page';
    display.tabIndex = 0;
    display.setAttribute('aria-label', 'Desliza a la izquierda para avanzar, o usa las flechas');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    display.append(canvas);
    book.append(navigation, actions, display);
    const progress = document.createElement('p');
    progress.className = 'motrix-book-progress';
    progress.setAttribute('role', 'status');
    progress.textContent = 'Preparando lectura por páginas…';
    parent.append(progress);
    let request = 0;
    let rendering;
    let disposed = false;
    const gestures = new AbortController();

    state.document ??= loadPdf(url);
    function mount(pdf) {
      if (disposed || !parent.isConnected) return;
      progress.remove();
      parent.replaceChildren(book);
      async function paint() {
        const index = ++request;
        rendering?.cancel();
        const pages = state.pages;
        const total = pages?.length || pdf.numPages;
        const number = state.page = Math.max(1, Math.min(state.page, total));
        const pdfPage = pages ? cnebPages.indexOf(pages[number - 1]) + 1 : number;
        const angle = state.rotations.get(number) || 0;
        status.textContent = pages ? 'Pág. impresa ' + pages[number - 1] + ' · Hoja ' + number + ' de ' + total : 'Hoja ' + number + ' de ' + total;
        previous.disabled = number === 1;
        next.disabled = number === total;
        reset.disabled = angle === 0;
        canvas.setAttribute('aria-label', title + ', hoja ' + number);
        try {
          const page = await pdf.getPage(pdfPage);
          if (disposed || index !== request) return;
          const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + angle) % 360 });
          const size = Math.min(3, 1800 / Math.max(viewport.width, viewport.height));
          const pixels = page.getViewport({ scale: size, rotation: viewport.rotation });
          canvas.width = Math.ceil(pixels.width);
          canvas.height = Math.ceil(pixels.height);
          rendering = page.render({ canvasContext: canvas.getContext('2d'), viewport: pixels });
          await rendering.promise;
        } catch (error) {
          if (disposed || index !== request || error.name === 'RenderingCancelledException') return;
          status.textContent = 'No se pudo cargar la hoja ' + number;
        }
      }
      function move(direction) {
        const nextPage = state.page + direction;
        if (nextPage < 1 || nextPage > (state.pages?.length || pdf.numPages)) return;
        state.page = nextPage;
        paint();
      }
      previous.onclick = () => move(-1);
      next.onclick = () => move(1);
      rotate.onclick = () => {
        state.rotations.set(state.page, ((state.rotations.get(state.page) || 0) + 90) % 360);
        paint();
      };
      reset.onclick = () => { state.rotations.delete(state.page); paint(); };
      display.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      });
      let start = null;
      const zoomed = () => (window.visualViewport?.scale || 1) > 1.01;
      const updatePan = () => display.classList.toggle('motrix-book-zoomed', zoomed());
      const onResize = () => {
        if (!display.isConnected) gestures.abort();
        else updatePan();
      };
      window.visualViewport?.addEventListener('resize', onResize, { signal: gestures.signal });
      updatePan();
      display.addEventListener('touchstart', event => {
        start = !zoomed() && event.touches.length === 1 ? event.touches[0] : null;
      }, { passive: true });
      display.addEventListener('touchmove', event => {
        if (zoomed() || event.touches.length !== 1) start = null;
      }, { passive: true });
      display.addEventListener('touchend', event => {
        const origin = start;
        start = null;
        if (!origin || zoomed() || event.touches.length) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - origin.clientX;
        const dy = touch.clientY - origin.clientY;
        if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.3) move(dx < 0 ? 1 : -1);
      }, { passive: true });
      display.addEventListener('touchcancel', () => { start = null; });
      paint();
    }
    state.document.then(mount).catch(error => {
      delete state.document;
      if (disposed || !parent.isConnected) return;
      if (privatePdfName(new URL(url, location.href))) {
        progress.textContent = 'Este material está disponible para docentes con una cuenta aprobada.';
        const accountLink = document.createElement('a');
        accountLink.href = './cuenta.html';
        accountLink.textContent = 'Entrar a mi cuenta';
        progress.append(document.createTextNode(' '), accountLink);
        return;
      }
      console.warn('MOTRIX: lectura por hojas', error.name, error.message);
      const origin = new URL(href, location.href);
      progress.textContent = 'No se pudo cargar la lectura por páginas.';
      if (origin.origin !== location.origin && origin.protocol === 'https:') {
        const frame = document.createElement('iframe');
        frame.title = title + ' · Vista previa';
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
        frame.referrerPolicy = 'no-referrer';
        frame.src = previewFor(href);
        frame.style.cssText = 'width:100%;height:65vh;min-height:360px;border:0;display:block';
        progress.textContent = 'Vista previa del documento';
        parent.append(frame);
      }
      const retry = button('Reintentar lectura');
      retry.className = 'action';
      retry.onclick = () => {
        disposed = true;
        parent.replaceChildren();
        showBook(parent, href, title, state);
      };
      progress.append(document.createTextNode(' '), retry);
    });
    return () => { disposed = true; gestures.abort(); rendering?.cancel(); };
  }

  function createBookState(href, title = '') {
    const source = new URL(href, location.href);
    if (isCneb(source)) {
      const printed = title.match(/págs?\. impresas? (.+)$/i)?.[1];
      const ranges = [...(printed || '').matchAll(/(\d+)(?:[–-](\d+))?/g)].map(m => [+m[1], +(m[2] || m[1])]);
      if (!ranges.length && /orientaciones pedagógicas/i.test(title)) ranges.push([170,173]);
      const pages = ranges.length ? cnebPages.filter(n => ranges.some(([a,b]) => n >= a && n <= b)) : cnebPages;
      const requested = Number(source.hash.match(/^#page=(\d+)$/)?.[1]) - 2;
      const selected = pages.length ? pages : cnebPages;
      return { page: Math.max(1, selected.indexOf(requested) + 1), pages: selected, rotations: new Map() };
    }
    const page = Number(source.hash.match(/^#page=(\d+)$/)?.[1]);
    return { page: Math.max(1, page || 1), rotations: new Map() };
  }

  function openReading(link) {
    const infographic = link.hasAttribute('data-study-infographic');
    const href = link.dataset.studyHref || link.href;
    const source = new URL(href, location.href);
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
    const frame = document.createElement('img');
    frame.title = heading.textContent;
    frame.alt = heading.textContent;
    if (image) frame.src = corrected || href;
    viewport.append(frame);
    const rotation = rotationControls(viewport, frame, Number(link.dataset.studyAngle) || 0);
    rotation.actions.append(close);
    if (!image) for (const button of rotation.actions.children) button.hidden = button !== close;
    toolbar.append(heading, rotation.actions);
    const reading = document.createElement('div');
    reading.className = 'motrix-reading-body';
    if (image) reading.append(viewport);
    dialog.append(toolbar, reading);
    let stopBook;
    if (!image) {
      const state = bookStates.get(link) || createBookState(href, heading.textContent);
      stopBook = showBook(reading, href, heading.textContent, { ...state, rotations: state.rotations });
    }
    dialog.addEventListener('close', () => {
      stopBook?.();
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
      return { ...document, href };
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
    const links = document.createElement('div');
    links.className = 'motrix-pdf-links';
    const expand = document.createElement('button');
    expand.type = 'button';
    expand.className = 'action';
    expand.textContent = 'Ampliar visor';
    links.append(expand);
    const reading = document.createElement('div');
    carousel.append(heading, controls, reading, links);
    parent.append(carousel);

    let index = 0;
    let stopBook;
    const states = new Map();
    function show(nextIndex) {
      index = Math.max(0, Math.min(nextIndex, slides.length - 1));
      const slide = slides[index];
      stopBook?.();
      reading.replaceChildren();
      if (!states.has(slide.href)) states.set(slide.href, createBookState(slide.href, slide.title));
      const state = states.get(slide.href);
      bookStates.set(expand, state);
      stopBook = showBook(reading, slide.href, slide.title, state);
      controls.hidden = slides.length < 2;
      heading.textContent = slide.title;
      expand.dataset.studyPdf = slide.title;
      expand.onclick = event => {
        event.stopPropagation();
        expand.dataset.studyHref = slide.href;
        openReading(expand);
      };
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
    if (event.defaultPrevented) return;
    const link = event.target.closest('#contenido [data-study-href], #contenido a[href]');
    if (!link) return;
    const href = link.dataset.studyHref || link.href;
    const studyLink = document.body.dataset.apartado === 'temas' &&
      (link.classList.contains('mx-lectura-pdf') || /\.pdf$/i.test(new URL(href, location.href).pathname));
    if (!link.hasAttribute('data-study-pdf') && !studyLink) return;
    const preview = previewFor(href);
    if (!preview) return;
    event.preventDefault();
    openReading(link);
  });
})();
