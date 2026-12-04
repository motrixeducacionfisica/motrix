(function () {
  function normalize(text) {
    return String(text ?? '').toLowerCase().replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function questionSignature(question) {
    const context = (question.context ?? []).map(part => normalize(part.text)).filter(Boolean);
    const options = question.a.map(normalize).sort();
    const figures = [...(question.context ?? []).map(part => part.image).filter(Boolean), ...(question.images ?? [])];
    return JSON.stringify([normalize(question.p), options, context, figures]);
  }

  function createQuestionRotation(bank, storageKey) {
    const signatures = new Map(bank.map(question => [question.id, questionSignature(question)]));
    let counts = new Map();

    return function pickQuestions(pool, amount) {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
        if (Array.isArray(saved)) {
          counts = new Map(saved.filter(([id, count]) =>
            signatures.has(id) && Number.isSafeInteger(count) && count > 0
          ));
        }
      } catch {
        // Selection still rotates in memory when browser storage is unavailable.
      }

      const exposures = new Map();
      for (const [id, count] of counts) {
        const signature = signatures.get(id);
        exposures.set(signature, (exposures.get(signature) ?? 0) + count);
      }

      const shuffled = [...pool];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const distinct = new Map();
      for (const question of shuffled) {
        const signature = signatures.get(question.id);
        if (!distinct.has(signature)) distinct.set(signature, question);
      }
      const picked = [...distinct]
        .sort(([a], [b]) => (exposures.get(a) ?? 0) - (exposures.get(b) ?? 0))
        .slice(0, amount)
        .map(([, question]) => question);

      for (const {id} of picked) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify([...counts]));
      } catch {
        // The in-memory counts still apply to the next attempt on this page.
      }
      return picked;
    };
  }

  window.crearRotacionPreguntas = createQuestionRotation;
})();
