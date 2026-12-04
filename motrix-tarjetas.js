(function () {
  window.motrixStudyCards = function (parent, entries, backLabel = '') {
    const cards = document.createElement('div');
    cards.className = 'motrix-study-cards';

    for (const [title, description] of entries) {
      if (!description?.trim()) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'motrix-study-card';
      button.setAttribute('aria-pressed', 'false');

      const inner = document.createElement('span');
      inner.className = 'motrix-study-card-inner';
      const front = document.createElement('span');
      front.className = 'motrix-study-card-front';
      const name = document.createElement('strong');
      name.textContent = title;
      const turn = document.createElement('span');
      turn.className = 'motrix-study-card-turn';
      turn.textContent = '↻ Voltear';
      turn.setAttribute('aria-hidden', 'true');
      front.append(name, turn);

      const back = document.createElement('span');
      back.className = 'motrix-study-card-back';
      back.setAttribute('aria-hidden', 'true');
      const backTitle = document.createElement('strong');
      backTitle.textContent = backLabel ? title + ' · ' + backLabel : title;
      const text = document.createElement('span');
      text.textContent = description;
      back.append(backTitle, text);
      inner.append(front, back);
      button.append(inner);
      button.addEventListener('click', () => {
        const flipped = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(flipped));
        front.setAttribute('aria-hidden', String(flipped));
        back.setAttribute('aria-hidden', String(!flipped));
      });
      cards.append(button);
    }
    if (cards.childElementCount) parent.append(cards);
  };
})();
