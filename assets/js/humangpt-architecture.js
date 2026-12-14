(() => {
  const player = document.querySelector('[data-hf-player]');
  if (!player) return;

  const captions = {
    all: 'Joint prediction · Motion, first-person video and hand contact',
    motion: 'Motion-only target · Future body and hand poses',
    vision: 'Motion and vision targets · Future poses and first-person video'
  };
  // HumanGPT slides 4, 20 and 21 document the dense multimodal forecast and
  // held-out evaluation. Slide 39 describes the simulated feedback protocol.
  // The shared five-point interface and the physical robot loop are distinct.
  const stages = {
    training: [
      'The instruction sets the goal. The dense model receives a history of body and hand motion, first-person frames and readings from both gloves.',
      'A 14-layer diffusion Transformer jointly denoises the selected future streams. Each tactile output predicts a change from the most recent reading on that channel.',
      'Compare predicted motion, first-person images and contact changes with the recorded future over the same interval.',
      'Each training window supplies observed history and recorded future targets. The available target streams supervise the shared model parameters.'
    ],
    inference: [
      'The five-point model reads five recent images, the current 53D body state and the task instruction.',
      'Motion tokens read predicted visual features as the model generates eight future images and 32 whole-body motion samples over 1.6 seconds.',
      'Only the motion targets pass to RobotGPT. It fits the wrist, root and sole references to the robot’s geometry and joint limits for execution.',
      'After executing a motion segment, the humanoid returns its measured state and available observations directly to HumanGPT for the next prediction.'
    ]
  };
  const trainingInspection = {
    motion: 'This target configuration predicts body and hand motion. Offline evaluation compares reconstructed joints with their held-out positions.',
    vision: 'This configuration predicts both motion and the first-person view. The recorded future provides the reference for evaluating each stream.',
    all: stages.training[2]
  };
  const stageButtons = Array.from(player.querySelectorAll('[data-hf-stage]'));
  const targetButtons = Array.from(player.querySelectorAll('[data-hf-target]'));
  const phaseButtons = Array.from(player.querySelectorAll('[data-hf-phase]'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pause = player.querySelector('[data-hf-pause]');
  const zoom = player.querySelector('[data-hf-zoom]');
  let stage = 'training';
  let target = 'all';
  let phase = 0;
  let playing = !reducedMotion.matches;
  let visible = false;
  let elapsed = 0;
  let lastTime = null;
  let frame = null;
  const duration = 5500;
  const diagram = player.querySelector('.hf-figure');
  player.dataset.enhanced = 'true';

  const tracks = Array.from(player.querySelectorAll('.hf-route')).map(path => {
    const pulse = path.cloneNode(false);
    pulse.removeAttribute('marker-end');
    pulse.classList.add('hf-overlay-route');
    pulse.setAttribute('pathLength', '100');
    pulse.setAttribute('stroke-dasharray', '8 102');
    pulse.setAttribute('aria-hidden', 'true');
    path.after(pulse);
    return pulse;
  });
  const tokens = Array.from(player.querySelectorAll('.hf-future rect'));

  function paint(progress) {
    player.style.setProperty('--hf-progress', (100 * progress).toFixed(1) + '%');
    const bands = stage === 'inference' ? ['input', 'output', 'bridge', 'feedback'] : ['input', 'output', 'inspect', 'training-update'];
    const band = bands[phase];
    tracks.forEach(track => {
      track.style.opacity = track.dataset.band === band ? '1' : '0';
      track.setAttribute('stroke-dashoffset', String(8 - 108 * progress));
    });
    tokens.forEach(token => {
      const index = Number(token.style.getPropertyValue('--token-index'));
      token.style.fillOpacity = phase === 0 || (phase === 1 && progress < index / 6) ? '.15' : '1';
    });
  }
  function render() {
    const inference = stage === 'inference';
    player.dataset.stage = stage;
    player.dataset.phase = String(phase);
    player.dataset.target = inference ? 'all' : target;
    player.dataset.paused = String(!playing);
    stageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hfStage === stage)));
    targetButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hfTarget === target)));
    phaseButtons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === phase));
    });
    pause.textContent = playing ? 'Pause' : 'Play';
    pause.setAttribute('aria-label', playing ? 'Pause architecture animation' : 'Play architecture animation');
    player.querySelector('[data-hf-status]').textContent = playing ? 'Playing' : 'Paused';
    player.querySelector('.hf-targets').hidden = inference;
    player.querySelector('[data-hf-caption]').textContent = inference ? 'Cosmos 2B inference · Video, motion and execution feedback' : captions[target];
    player.querySelector('[data-hf-detail]').textContent = !inference && phase === 2 ? trainingInspection[target] : stages[stage][phase];
    diagram.setAttribute('viewBox', inference ? '0 0 1200 558' : '0 0 1200 510');
    diagram.setAttribute('height', inference ? '558' : '510');
    player.querySelector('[data-hf-example-title]').textContent = inference ? 'Shared motion interface' : 'Task instruction';
    player.querySelector('[data-hf-layers]').textContent = inference ? '×28' : '×14';
    player.querySelector('[data-motion-heading]').textContent = inference ? 'Current body state' : 'Motion history';
    player.querySelector('[data-vision-encoder]').textContent = inference ? 'Ego camera · Wan 2.1 VAE' : 'Ego camera · Wan 2.2 VAE';
    player.querySelector('[data-touch-target]').textContent = inference ? 'Offline training configuration only' : 'Change from last reading';
    player.querySelector('[data-hf-mobile-history]').textContent = inference ? 'Five recent images, one current 53D body state and the task instruction' : 'Body motion, first-person frames and available glove readings';
    player.querySelector('[data-hf-mobile-model]').textContent = inference ? 'Predict first-person video and a five-point motion reference with finger closure' : 'Denoise the selected future streams together';
    player.querySelector('[data-hf-mobile-inspect]').textContent = inference ? 'RobotGPT' : 'Predicted future';
    player.querySelector('[data-hf-mobile-future]').textContent = inference ? 'RobotGPT fits the targets to this body. The humanoid executes the reference.' : captions[target].split(' · ')[1];
    player.querySelector('[data-hf-mobile-update]').textContent = inference ? 'Execution feedback' : 'Training update';
    player.querySelector('[data-hf-mobile-next]').textContent = inference ? 'The humanoid sends new measurements directly to HumanGPT.' : 'Recorded futures supervise the shared model.';
    player.querySelector('[data-history-motion]').textContent = inference ? 'Current 53D state · one sample' : '159D SMPL-H';
    player.querySelector('[data-future-motion]').textContent = inference ? '32 samples · five points + fingers' : 'Future body + hand poses';
    paint(elapsed / duration);
  }
  function advance(time) {
    frame = null;
    if (!playing || !visible || document.hidden) return;
    if (lastTime !== null) elapsed += Math.min(time - lastTime, 150);
    lastTime = time;
    if (elapsed >= duration) {
      elapsed %= duration;
      phase = (phase + 1) % stages[stage].length;
      render();
    } else {
      paint(elapsed / duration);
    }
    frame = requestAnimationFrame(advance);
  }
  function schedule() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(advance);
  }
  function restart() {
    phase = 0;
    elapsed = 0;
    render();
    schedule();
  }
  stageButtons.forEach(button => button.addEventListener('click', () => {
    stage = button.dataset.hfStage;
    restart();
  }));
  targetButtons.forEach(button => button.addEventListener('click', () => {
    target = button.dataset.hfTarget;
    restart();
  }));
  phaseButtons.forEach((button, i) => button.addEventListener('click', () => {
    phase = i;
    playing = false;
    elapsed = duration * .95;
    render();
    schedule();
  }));
  pause.addEventListener('click', () => {
    playing = !playing;
    render();
    schedule();
  });
  zoom.addEventListener('click', () => {
    const enlarged = player.dataset.zoom !== 'true';
    player.dataset.zoom = String(enlarged);
    zoom.setAttribute('aria-pressed', String(enlarged));
    zoom.textContent = enlarged ? 'Fit diagram' : 'Enlarge diagram';
    player.querySelector('.hf-hint').hidden = !enlarged;
    const scroll = player.querySelector('.hf-scroll');
    if (enlarged) scroll.focus({preventScroll: true});
    else scroll.scrollLeft = 0;
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  observer.observe(player);
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', event => {
    if (event.matches) {
      playing = false;
      render();
      schedule();
    }
  });
  render();
})();
