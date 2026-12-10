(() => {
  'use strict';

  const secondsPerQuestion = 144;
  const officialExams = {
    'Ascenso 2026 · Primaria': {count:60, seconds:10800, label:'Ascenso 2026 · Cuadernillo completo · 3 h'},
    'Nombramiento 2024 · Primaria': {count:75, seconds:13500, label:'Nombramiento 2024 · Cuadernillo completo · 3 h 45 min'}
  };
  const ascensoTopics = (
    '12-08 05-01 07-01 03-05 02-01 01-08 04-03 02-07 01-06 12-08 ' +
    '08-03 05-06 14-05 11-01 02-07 02-08 10-09 10-09 13-02 03-03 ' +
    '04-10 07-01 03-05 09-04 11-01 13-10 02-07 02-07 02-07 02-08 ' +
    '02-01 07-02 04-14 14-04 14-03 03-03 07-01 02-05 05-01 05-07 ' +
    '03-09 02-01 12-07 12-12 01-06 07-01 09-04 04-11 09-02 02-01 ' +
    '02-01 10-03 10-03 10-09 14-04 14-13 14-13 13-08 13-08 04-11'
  ).trim().split(/\s+/);
  const section = location.pathname.endsWith('motrix-circuito.html') ? 'circuito' : 'principal';
  const training = renderSimulacro;
  const startLegacy = empezarQuiz;
  const progressLegacy = renderProgreso;
  const homeLegacy = renderInicio;
  const examName = q => q.concurso + ' ' + q.year + ' · ' + q.nivel;
  const legacyTopics = new Map();
  if (typeof preguntasPorTemaEstudio !== 'undefined') {
    for (const [topic, ids] of Object.entries(preguntasPorTemaEstudio)) {
      for (const id of ids) if (!legacyTopics.has(id)) legacyTopics.set(id, topic);
    }
  }
  const topicId = q => q.id.startsWith('Ascenso-2026-')
    ? 'EF-' + ascensoTopics[q.n - 1]
    : legacyTopics.get(q.id) ?? (q.concurso === 'Nombramiento' && q.n < ({2018:51,2019:51,2022:26,2024:26}[q.year] ?? 0) ? 'general' : '');
  const topicName = id => catalogoEstudio.find(t => t.id === id)?.nombre ??
    (id === 'general' ? 'Habilidades generales' : 'Preguntas sin tema asignado');
  const timeLabel = seconds => {
    const minutes = Math.floor(seconds / 60);
    return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' +
      String(seconds % 60).padStart(2, '0');
  };
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const store = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  };
  let profile = 'visita';
  let account;
  let greetingName = '';
  let client;
  let online = 'dispositivo';
  let session;
  let clock;
  let work = Promise.resolve();
  const key = type => 'motrix:simulacros:v1:' + section + ':' + profile + ':' + type;
  const historyRows = () => read(key('historial'), []);
  window.motrixPrivateKey = legacy => key('local:' + legacy);
  const merge = (local, remote) => [...new Map([...remote, ...local].map(row => [row.id, row])).values()]
    .sort((a,b) => b.finished - a.finished).slice(0, 20);
  async function sync() {
    if (!client || !account) return;
    const table = () => client.from('motrix_avance');
    for (let retry = 0; retry < 3; retry++) {
      const {data: remote, error} = await table().select('datos,actualizado_en')
        .eq('user_id', account.id).eq('seccion', section).maybeSingle();
      if (error) throw error;
      const rows = merge(historyRows(), remote?.datos?.simulacros ?? []);
      if (!rows.length) return;
      if (remote && JSON.stringify(rows) === JSON.stringify(remote.datos?.simulacros)) {
        store(key('historial'), rows);
        return;
      }
      const datos = {...remote?.datos, simulacros: rows};
      const result = remote
        ? await table().update({datos}).eq('user_id', account.id).eq('seccion', section)
          .eq('actualizado_en', remote.actualizado_en).select('datos').maybeSingle()
        : await table().insert({user_id:account.id,seccion:section,datos}).select('datos').single();
      if (result.error && result.error.code !== '23505') throw result.error;
      if (result.data) {
        store(key('historial'), merge(historyRows(), rows));
        return;
      }
    }
    throw Error('No se pudo guardar el historial');
  }
  function queueSync() {
    if (!account) return work;
    work = work.then(sync).then(() => { online = 'cuenta'; }).catch(() => { online = 'pendiente'; });
    return work;
  }
  const profileReady = (async () => {
    try {
      const module = await import('./motrix-cuenta.js');
      if (!localStorage.getItem('motrix-supabase-session')) return;
      const current = await module.cuentaActual();
      if (current) {
        const {data:{session}} = await module.auth.auth.getSession();
        const user = session?.user;
        const name = user?.user_metadata?.full_name || user?.user_metadata?.name;
        greetingName = String(name || current.email?.split('@')[0] || '').trim().slice(0,70);
      }
      if (current?.estado === 'aprobado') {
        client = module.auth;
        account = current;
        profile = current.id;
      }
    } catch {}
  })();
  profileReady.then(queueSync);

  function stopClock() { clearInterval(clock); }
  const lookup = ids => {
    const byId = new Map(banco.map(q => [q.id, q]));
    return ids.map(id => byId.get(id));
  };
  const bankReady = async () => {
    if (banco.length) return;
    const response = await fetch('./preguntas.json?rev=retroalimentacion-completa');
    if (!response.ok) throw Error('Banco no disponible');
    banco = await response.json();
  };
  function activeDraft() {
    const draft = read(key('borrador'), null);
    return draft && draft.ids?.length && draft.answers?.length === draft.ids.length ? draft : null;
  }
  function saveDraft() { store(key('borrador'), session); }
  function launch(draft) {
    if (!lookup(draft.ids).every(Boolean)) {
      pantalla.insertAdjacentHTML('afterbegin','<p role="alert">El banco cambió. Inicia un nuevo simulacro.</p>');
      return;
    }
    session = draft;
    saveDraft();
    enCurso = false;
    showQuestion();
  }
  function showQuestion() {
    stopClock();
    const s = session;
    if (!s || ruta !== 'simulacro') return;
    if (Date.now() >= s.deadline) { finish(); return; }
    const q = lookup([s.ids[s.index]])[0];
    const count = s.ids.length;
    pantalla.innerHTML = '<section class="panel mx-sim"><h2>Simulacro</h2><p>' + escQuiz(s.exam || 'Exámenes combinados') +
      '</p><p><strong>Pregunta ' + (s.index + 1) + ' de ' + count + '</strong> · ' +
      s.answers.filter(a => a !== null).length + ' respondidas</p>' +
      '<p>Tiempo restante <strong data-mx-time></strong></p><progress aria-label="Tiempo restante" value="0"></progress>' +
      contextoPreguntaOficial(q) + '<h3 style="white-space:pre-line">' + escQuiz(q.p) + '</h3>' +
      q.images.map(imagenPreguntaOficial).join('') + '<div data-mx-choices>' +
      q.a.map((a,i) => '<button class="module quiz-option" type="button" data-option="' + i + '" aria-pressed="' +
        (s.answers[s.index] === i) + '" style="width:100%;text-align:left;white-space:pre-line">' +
        'ABC'[i] + ') ' + escQuiz(a) + '</button>').join('') + '</div>' +
      '<div class="mx-sim-actions"><button class="action" data-step="-1">Anterior</button><button class="action" data-step="1">Siguiente</button></div>' +
      '<label>Ir a pregunta <select data-mx-jump>' + s.ids.map((_,i) => '<option value="' + i + '">' +
      (i + 1) + (s.answers[i] !== null ? ' · Respondida' : '') + '</option>').join('') + '</select></label>' +
      '<button class="action" data-mx-finish>Entregar simulacro</button><button class="action" data-mx-exit>Salir y continuar después</button><small>El reloj sigue corriendo al salir.</small></section>';
    const region = pantalla.querySelector('.mx-sim');
    const jump = region.querySelector('[data-mx-jump]');
    jump.value = s.index;
    jump.onchange = () => { s.index = Number(jump.value); saveDraft(); showQuestion(); };
    for (const b of region.querySelectorAll('[data-option]')) b.onclick = () => {
      if (Date.now() >= s.deadline) { finish(); return; }
      s.answers[s.index] = Number(b.dataset.option);
      saveDraft();
      for (const option of region.querySelectorAll('[data-option]')) option.setAttribute('aria-pressed', String(option === b));
      region.querySelector('p:nth-of-type(2)').innerHTML = '<strong>Pregunta ' + (s.index + 1) + ' de ' + count +
        '</strong> · ' + s.answers.filter(a => a !== null).length + ' respondidas';
      jump.options[s.index].textContent = (s.index + 1) + ' · Respondida';
    };
    for (const b of region.querySelectorAll('[data-step]')) {
      const next = s.index + Number(b.dataset.step);
      b.disabled = next < 0 || next >= count;
      b.onclick = () => { s.index = next; saveDraft(); showQuestion(); };
    }
    region.querySelector('[data-mx-finish]').onclick = () => {
      const pending = s.answers.filter(a => a === null).length;
      if (!pending || confirm('Quedan ' + pending + ' preguntas sin responder. ¿Entregar ahora?')) finish();
    };
    region.querySelector('[data-mx-exit]').onclick = () => renderSimulacro();
    const tick = () => {
      if (ruta !== 'simulacro' || !region.isConnected || session !== s) { stopClock(); return; }
      const remaining = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000));
      if (!remaining) { finish(); return; }
      region.querySelector('[data-mx-time]').textContent = timeLabel(remaining);
      const meter = region.querySelector('progress');
      meter.max = (s.deadline - s.started) / 1000;
      meter.value = remaining;
      meter.style.accentColor = remaining > meter.max / 2 ? '#00875a' : remaining > meter.max / 5 ? '#a45705' : '#b42335';
    };
    clock = setInterval(tick, 250);
    tick();
    window.scrollTo(0,0);
  }
  function finish() {
    stopClock();
    if (!session) return;
    const s = session;
    session = null;
    store(key('borrador'), null);
    const questions = lookup(s.ids);
    const finished = Math.min(s.deadline, Date.now());
    const row = {...s, finished, elapsed:Math.floor((finished - s.started) / 1000),
      correct:questions.filter((q,i) => s.answers[i] === q.r).length};
    store(key('historial'), merge([row], historyRows()));
    queueSync();
    showReport(row);
  }
  function reviewCard(q, answer, i) {
    const id = topicId(q);
    const canStudy = catalogoEstudio.some(t => t.id === id);
    const related = banco.find(other => other.id !== q.id && id && id !== 'general' && topicId(other) === id);
    const choice = index => index === null ? 'Sin responder' : 'ABC'[index] + ') ' + escQuiz(q.a[index]);
    return '<details class="panel"><summary>' + (i + 1) + '. ' + (answer === q.r ? 'Correcta' : answer === null ? 'Sin responder' : 'Por repasar') +
      ' · ' + escQuiz(topicName(id)) + '</summary><p>' + escQuiz(examName(q)) + ' · Pregunta original ' + q.n +
      '</p>' + contextoPreguntaOficial(q) + '<h3>' + escQuiz(q.p) + '</h3>' + q.images.map(imagenPreguntaOficial).join('') +
      '<p><strong>Tu respuesta</strong> ' + choice(answer) + '</p><p><strong>Respuesta correcta</strong> ' + choice(q.r) +
      '</p><p><strong>¿Por qué es correcta?</strong> ' + escQuiz(q.e) + '</p>' +
      (canStudy ? '<button class="action" data-topic="' + id + '">Estudiar ' + escQuiz(topicName(id)) + '</button>' : '') +
      (related ? '<button class="action" data-related="' + escQuiz(related.id) + '">Practicar otra pregunta de este tema</button>' : '') + '</details>';
  }
  function relatedQuestion(id, report) {
    const [q] = lookup([id]);
    if (!q) return;
    pantalla.innerHTML = '<section class="panel"><h2>Practica ' + escQuiz(topicName(topicId(q))) +
      '</h2>' + contextoPreguntaOficial(q) + '<h3>' + escQuiz(q.p) + '</h3>' + q.images.map(imagenPreguntaOficial).join('') +
      q.a.map((text,i) => '<button class="action" data-choice="' + i + '">' + 'ABC'[i] + ') ' + escQuiz(text) + '</button>').join('') +
      '<p aria-live="polite" data-explanation></p><button class="action" data-report>Volver al informe</button></section>';
    for (const b of pantalla.querySelectorAll('[data-choice]')) b.onclick = () => {
      for (const option of pantalla.querySelectorAll('[data-choice]')) option.disabled = true;
      pantalla.querySelector('[data-explanation]').textContent =
        (Number(b.dataset.choice) === q.r ? 'Correcto. ' : 'Respuesta correcta ' + 'ABC'[q.r] + '. ') + q.e;
    };
    pantalla.querySelector('[data-report]').onclick = () => showReport(report);
    window.scrollTo(0,0);
  }
  function showReport(row) {
    const rows = lookup(row.ids);
    if (!rows.every(Boolean)) return;
    const pending = [];
    const mastered = [];
    const examBlocks = [0,0];
    const totals = new Map();
    rows.forEach((q,i) => {
      if (row.answers[i] === q.r) examBlocks[q.n <= 25 ? 0 : 1]++;
      (row.answers[i] === q.r ? mastered : pending).push(reviewCard(q,row.answers[i],i));
      const id = topicId(q);
      const score = totals.get(id) ?? {correct:0,total:0};
      score.total++;
      if (row.answers[i] === q.r) score.correct++;
      totals.set(id,score);
    });
    const breakdown = [...totals].sort((a,b) => a[1].correct/a[1].total - b[1].correct/b[1].total)
      .map(([id,r]) => '<li>' + escQuiz(topicName(id)) + ' · ' + r.correct + ' de ' + r.total + '</li>').join('');
    const prior = historyRows().find(other => other.finished < row.finished && other.exam === row.exam && other.ids.length === row.ids.length && Boolean(other.official) === Boolean(row.official));
    const officialBreakdown = row.official && row.exam.startsWith('Nombramiento')
      ? '<p>Habilidades generales · ' + examBlocks[0] + ' de 25. Especialidad · ' + examBlocks[1] + ' de 50.</p>'
      : row.official ? '<p>Puntaje del cuadernillo · ' + (row.correct * 1.5).toLocaleString('es-PE') + ' de 90</p>' : '';
    pantalla.innerHTML = '<section class="panel"><h2>Informe del simulacro</h2><p>' + escQuiz(row.exam || 'Exámenes combinados') +
      '</p><p><strong>' + row.correct + ' de ' + rows.length + ' correctas</strong> · Tiempo ' + timeLabel(row.elapsed) +
      '</p><p>' + row.answers.filter(a => a === null).length + ' sin responder</p>' +
      officialBreakdown + (prior ? '<p>Intento anterior comparable · ' + prior.correct + ' de ' + prior.ids.length + ' correctas</p>' : '') +
      '<h3>Aciertos por tema</h3><ul>' + breakdown + '</ul><button class="action" data-menu>Volver a Entrenar</button></section>' +
      (pending.length ? '<h2>Preguntas para repasar</h2>' + pending.join('') : '') +
      (mastered.length ? '<details class="panel"><summary>Ver las respuestas correctas y sus argumentos</summary>' + mastered.join('') + '</details>' : '');
    pantalla.querySelector('[data-menu]').onclick = () => renderSimulacro();
    for (const b of pantalla.querySelectorAll('[data-topic]')) b.onclick = () => abrirTemaEstudio(b.dataset.topic);
    for (const b of pantalla.querySelectorAll('[data-related]')) b.onclick = () => relatedQuestion(b.dataset.related,row);
    window.scrollTo(0,0);
  }
  renderSimulacro = async function () {
    stopClock();
    await training();
    await profileReady;
    const select = pantalla.querySelector('#examenFiltro');
    if (!select || ruta !== 'simulacro') return;
    const panel = select.closest('.panel');
    panel.querySelectorAll('button[onclick*="simulacro"]').forEach(b => b.remove());
    const card = document.createElement('section');
    card.className = 'panel';
    card.innerHTML = '<h2>Simulacros cronometrados</h2><p>Ritmo de referencia de 2 min 24 s por pregunta, como en Modo Reto. Las explicaciones aparecen al entregar.</p>' +
      '<div class="mx-sim-actions">' + [5,10,30,60].map(n => '<button class="action" data-length="' + n + '">' + n +
        ' preguntas · ' + timeLabel(n * secondsPerQuestion) + '</button>').join('') + '</div>' +
      Object.entries(officialExams).map(([exam, setup]) => '<button class="action" data-exam="' + escQuiz(exam) + '">' +
        escQuiz(setup.label) + '</button>').join('') + '<p aria-live="polite" data-notice></p>';
    panel.after(card);
    const notice = card.querySelector('[data-notice]');
    const start = (n, exam, official) => {
      const draft = activeDraft();
      if (draft && !confirm('Hay un simulacro guardado. ¿Reemplazarlo por uno nuevo?')) return;
      const pool = banco.filter(q => !exam || examName(q) === exam);
      if (pool.length < n) { notice.textContent = 'Este examen tiene ' + pool.length + ' preguntas disponibles.'; return; }
      const ids = (official ? [...pool].sort((a,b) => a.n - b.n) : barajar([...pool]).slice(0,n)).map(q => q.id);
      const started = Date.now();
      launch({id:crypto.randomUUID(),exam,official:Boolean(official),ids,index:0,answers:ids.map(() => null),started,deadline:started+(official?.seconds ?? n*secondsPerQuestion)*1000});
    };
    for (const b of card.querySelectorAll('[data-length]')) b.onclick = () => start(Number(b.dataset.length),select.value,null);
    for (const b of card.querySelectorAll('[data-exam]')) b.onclick = () => {
      const setup = officialExams[b.dataset.exam];
      start(setup.count, b.dataset.exam, setup);
    };
    const draft = activeDraft();
    if (draft) {
      const resume = document.createElement('button');
      resume.className = 'action';
      resume.textContent = 'Continuar mi simulacro';
      resume.onclick = () => launch(draft);
      card.prepend(resume);
    }
  };
  empezarQuiz = function (mode, count) { stopClock(); startLegacy(mode,count); };
  function addResumeButton() {
    if (pantalla.querySelector('[data-mx-resume-home]')) return;
    const card = document.createElement('section');
    card.className = 'panel mx-docente-asistente';
    card.dataset.mxResumeHome = '';
    const heading = document.createElement('h2');
    const message = document.createElement('p');
    const button = document.createElement('button');
    button.className = 'action';
    const open = document.createElement('button');
    open.className = 'action';
    open.textContent = 'Ver mi progreso';
    open.onclick = () => navegar('progreso');
    card.append(heading,message,button,open);
    pantalla.querySelector('.home-hero')?.after(card);
    function paint() {
      if (!card.isConnected) return;
      const draft = activeDraft();
      const latest = historyRows()[0];
      heading.textContent = greetingName ? 'Hola, ' + greetingName : 'Bienvenido a MOTRIX';
      message.textContent = 'Haz un simulacro para recibir sugerencias de repaso según tus respuestas.';
      button.textContent = 'Empezar un simulacro';
      button.onclick = () => navegar('simulacro');
      if (draft && draft.deadline > Date.now()) {
        const answered = draft.answers.filter(a => a !== null).length;
        message.textContent = 'Te quedaste en la pregunta ' + (draft.index + 1) + ' de ' + draft.ids.length +
          '. Llevas ' + answered + ' de ' + draft.ids.length + ' preguntas respondidas.';
        button.textContent = 'Retomar mi simulacro';
        button.onclick = () => navegar('simulacro');
      } else if (draft) {
        message.textContent = 'Terminó el tiempo de tu simulacro. Abre el intento guardado para ver el resultado.';
        button.textContent = 'Abrir intento guardado';
      } else if (latest) {
        const missed = latest.ids.length - latest.correct;
        const score = 'En tu último simulacro acertaste ' + latest.correct + ' de ' + latest.ids.length + '.';
        message.textContent = score + (missed ? ' Tienes ' + missed + ' preguntas por repasar.' : ' Puedes probar otro cuadernillo.');
        button.textContent = 'Ver mi último informe';
        button.onclick = () => navegar('progreso');
        if (missed) bankReady().then(() => {
          if (!card.isConnected || activeDraft() || historyRows()[0]?.id !== latest.id) return;
          const counts = new Map();
          lookup(latest.ids).forEach((q,i) => {
            if (!q || latest.answers[i] === q.r) return;
            const topic = topicId(q);
            if (topic && topic !== 'general') counts.set(topic,(counts.get(topic) ?? 0)+1);
          });
          const topics = [...counts].sort((a,b) => b[1]-a[1]).slice(0,3).map(([id]) => topicName(id));
          if (topics.length) message.textContent = score + ' Te conviene repasar ' +
            new Intl.ListFormat('es-PE').format(topics) + '.';
        }).catch(()=>{});
      }
    }
    paint();
    profileReady.then(paint);
    profileReady.then(()=>work).then(paint);
  }
  renderInicio = function () { homeLegacy(); addResumeButton(); };
  if (ruta === 'inicio') addResumeButton();
  renderProgreso = async function () {
    await profileReady;
    if (ruta !== 'progreso') return;
    progressLegacy();
    const card = document.createElement('section');
    card.className = 'panel';
    pantalla.prepend(card);
    const paint = () => {
      if (!card.isConnected) return;
      const rows = historyRows();
      card.innerHTML = '<h2>Mis simulacros</h2><p>' + (online === 'cuenta' ? 'Historial guardado en tu cuenta docente.' :
        online === 'pendiente' ? 'Historial en este dispositivo. La sincronización está pendiente.' :
        'Historial en este dispositivo.') + '</p>' +
        '<button class="action" data-train>' + (activeDraft() ? 'Continuar mi simulacro' : 'Entrenar') + '</button>' +
        (rows.length ? '<ul>' + rows.map((row,i) => '<li><button class="action" data-row="' + i + '">' +
          escQuiz(row.exam || 'Exámenes combinados') + ' · ' + row.correct + '/' + row.ids.length + ' · ' +
          new Date(row.finished).toLocaleDateString('es-PE') + '</button></li>').join('') + '</ul>' :
          '<p>Aquí aparecerán tus simulacros completados.</p>') + '<p data-history-status role="status"></p>';
      card.querySelector('[data-train]').onclick = () => navegar('simulacro');
      for (const b of card.querySelectorAll('[data-row]')) b.onclick = async () => {
        try { await bankReady(); if (card.isConnected) showReport(rows[Number(b.dataset.row)]); }
        catch { if (card.isConnected) card.querySelector('[data-history-status]').textContent = 'No se pudo cargar el banco. Inténtalo otra vez.'; }
      };
    };
    paint();
    await queueSync();
    paint();
  };

  const style = document.createElement('style');
  style.textContent = '.mx-sim-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:.5rem}' +
    '.mx-sim progress{width:100%;height:.9rem}.mx-sim [aria-pressed=true]{outline:3px solid #1374d2;outline-offset:-3px}' +
    '.mx-sim select{padding:.55rem}.mx-sim summary, details.panel>summary{cursor:pointer}';
  document.head.append(style);
})();
