(() => {
  const figure = document.querySelector('[data-motion-bridge]');
  if (!figure) return;

  const range = figure.querySelector('[data-bridge-range]');
  const play = figure.querySelector('[data-bridge-play]');
  const playLabel = play.querySelector('[data-bridge-play-label]');
  const time = figure.querySelector('[data-bridge-time]');
  const stageLabel = figure.querySelector('[data-bridge-stage]');
  const description = figure.querySelector('[data-bridge-description]');
  const stages = [
    { start: 0, label: 'Reach.', text: 'The wrists move toward the object while both soles stay planted.' },
    { start: 32, label: 'Weight shift.', text: 'The root shifts toward the reach and the left foot begins to move.' },
    { start: 66, label: 'Foot placement.', text: 'The left sole lands closer to the root. The other four targets retain their requested paths.' }
  ];

  // Sample the authored curves once. The same geometry drives the printed
  // trajectories and the playback markers, at any viewport width.
  function sampleCurve(path) {
    const length = path.getTotalLength();
    return Array.from({length: 101}, (_, progress) => {
      let low = 0;
      let high = length;
      for (let step = 0; step < 11; step++) {
        const mid = (low + high) / 2;
        if (path.getPointAtLength(mid).x < progress) low = mid;
        else high = mid;
      }
      return path.getPointAtLength((low + high) / 2).y;
    });
  }

  const tracks = Array.from(figure.querySelectorAll('.mb-track'), track => {
    const reference = track.querySelector('.mb-reference');
    const adapted = track.querySelector('.mb-adapted');
    const input = sampleCurve(reference);
    return {
      track,
      plotHeight: track.querySelector('svg').viewBox.baseVal.height,
      input,
      output: reference.getAttribute('d') === adapted.getAttribute('d') ? input : sampleCurve(adapted)
    };
  });

  let current = -1;
  function render(progress) {
    const tick = Math.round(progress);
    if (tick === current) return;
    current = tick;
    const stage = stages.findLast(item => item.start <= tick);
    figure.style.setProperty('--mb-progress', tick + '%');
    for (const { track, input, output, plotHeight } of tracks) {
      track.style.setProperty('--requested-y', (input[tick] / plotHeight * 100) + '%');
      track.style.setProperty('--adapted-y', (output[tick] / plotHeight * 100) + '%');
    }
    stageLabel.textContent = stage.label;
    description.textContent = stage.text;
    time.textContent = tick + '%';
    range.value = String(tick);
    range.setAttribute('aria-valuetext', tick + '%, ' + stage.label);
  }

  let animation = 0;
  let pristine = true;
  function pause() {
    cancelAnimationFrame(animation);
    animation = 0;
    playLabel.textContent = 'Play';
    play.setAttribute('aria-label', 'Play motion sequence');
  }
  play.addEventListener('click', () => {
    if (animation) { pause(); return; }
    const start = pristine || current === 100 ? 0 : current;
    pristine = false;
    const started = performance.now();
    playLabel.textContent = 'Pause';
    play.setAttribute('aria-label', 'Pause motion sequence');
    function advance(now) {
      const progress = Math.min(100, start + (now - started) / 70);
      render(progress);
      if (progress < 100) animation = requestAnimationFrame(advance);
      else pause();
    }
    render(start);
    animation = requestAnimationFrame(advance);
  });
  range.addEventListener('input', () => {
    pristine = false;
    pause();
    render(Number(range.value));
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  // Static on load for all visitors, including those requesting reduced motion.
  render(Number(range.value));
  figure.querySelector('.hg-motion-controls').hidden = false;
})();
