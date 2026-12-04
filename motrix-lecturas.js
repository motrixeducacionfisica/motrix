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

  function openReading(link, preview) {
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
    toolbar.append(heading, close);

    const frame = document.createElement('iframe');
    frame.title = heading.textContent;
    frame.src = preview;
    const original = document.createElement('a');
    original.href = link.dataset.studyPdfOriginal || link.href;
    original.target = '_blank';
    original.rel = 'noopener noreferrer';
    original.textContent = 'Abrir PDF original';
    const footer = document.createElement('p');
    footer.append('Si la vista previa requiere acceso o no carga, ', original, '.');
    dialog.append(toolbar, frame, footer);
    dialog.addEventListener('close', () => {
      dialog.remove();
      link.focus();
    });
    document.body.append(dialog);
    dialog.showModal();
    close.focus();
  }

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
