(() => {
  const figure = document.querySelector('.hg-loop');
  if (!figure) return;
  const steps = Array.from(figure.querySelectorAll('[data-loop-step]'));
  const caption = figure.querySelector('.loop-description');
  const play = figure.querySelector('.loop-play');
  let index = 0;
  let interval = null;

  function select(step) {
    index = step;
    for (const [i, button] of steps.entries()) {
      button.setAttribute('aria-pressed', String(i === step));
    }
    for (const part of figure.querySelectorAll('[data-loop-state]')) {
      part.classList.toggle('is-lit', part.dataset.loopState.split(' ').includes(String(step)));
    }
    caption.textContent = steps[step].dataset.detail;
  }

  function pause() {
    clearInterval(interval);
    interval = null;
    play.textContent = 'Play sequence';
  }

  for (const [i, button] of steps.entries()) {
    button.addEventListener('click', () => { pause(); select(i); });
    button.addEventListener('keydown', event => {
      const destination = {
        ArrowLeft: Math.max(0, i - 1),
        ArrowRight: Math.min(steps.length - 1, i + 1),
        Home: 0,
        End: steps.length - 1
      }[event.key];
      if (destination === undefined) return;
      event.preventDefault();
      pause();
      select(destination);
      steps[destination].focus();
    });
  }
  play.addEventListener('click', () => {
    if (interval !== null) { pause(); return; }
    if (index === steps.length - 1) select(0);
    play.textContent = 'Pause';
    interval = setInterval(() => {
      select(index + 1);
      if (index === steps.length - 1) pause();
    }, 4800);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  select(0);
})();
