(() => {
  const player = document.querySelector('[data-hf-player]');
  if (!player) return;

  const tasks = {
    all: ['Joint prediction · Motion, video and touch', [1,1,1], 'The model can forecast all three streams. During touch integration the video backbone is frozen. Motion and fingertip targets supply the training losses.'],
    motion: ['Motion generation · 53D reference', [1,0,0], 'Motion-only recordings teach the model how the body moves and the fingers close.'],
    video: ['Video prediction · First-person view', [0,1,0], 'The model predicts future Wan latents from the instruction and observed video. This mode has no motion or tactile input.'],
    joint: ['Joint prediction · Motion and video', [1,1,0], 'Motion tokens read visual features as the model predicts both streams. V-JEPA and Ego32 provide additional supervision during joint pretraining.'],
    inverse: ['Inverse dynamics · Given video → motion', [1,2,0], 'The Wan encoder supplies the recorded future video as a clean condition. Only motion is a prediction target.']
  };
  const signals = [
    ['Motion', '53D state', '53D motion'],
    ['Vision', '5 images', 'Video latents'],
    ['Touch', 'Fingertips', '40 values + 10 probabilities']
  ];
  // A prediction can be displayed without contributing a loss in this stage.
  const updates = {
    all: 'Motion, finger and touch losses train the new tactile modules. Joint adaptation also updates motion layers and LoRA. The video backbone stays frozen.',
    motion: 'Motion flow and velocity errors supervise valid motion targets.',
    video: 'The video flow loss compares predicted and target velocities in Wan latent space.',
    joint: 'Video and motion losses update the shared Transformer in Stage 1b. V-JEPA and Ego32 also supervise its visual features.',
    inverse: 'Motion supplies the prediction loss. The encoded future video stays clean and acts as a condition.'
  };
  const stages = {
    training: [
      'The task instruction sets the goal. Each recording supplies the available observations and a matched future.',
      'Each predicted continuous stream has its own noise level. Given signals stay clean.',
      'Inspect the predicted signals against their recorded references.',
      'The training stage determines which losses and parameters are active.'
    ],
    inference: [
      'The robot supplies five recent images and one measured 53D state. The instruction tells it to turn the parcel over.',
      'The Wan VAE encodes the latest images. HumanGPT predicts future video latents and 32 motion samples. Only motion goes to RobotGPT.',
      'RobotGPT tracks the body targets. The hand controller maps finger closures and triggers opening or closing by grasp phase.',
      'HumanGPT receives fresh camera images and body state while the robot moves. The next forecast can overlap the current one.'
    ]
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
    const given = player.dataset.target === 'inverse' ? 'vision' : '';
    tracks.forEach(track => {
      const isInput = given && track.closest('[data-stream="' + given + '"]');
      track.style.opacity = track.dataset.band === band && !(track.dataset.band === 'output' && isInput) ? '1' : '0';
      track.setAttribute('stroke-dashoffset', String(8 - 108 * progress));
    });
    tokens.forEach(token => {
      const index = Number(token.style.getPropertyValue('--token-index'));
      if (given && token.closest('[data-stream="' + given + '"]')) {token.style.fillOpacity = 1; return;}
      token.style.fillOpacity = phase === 0 || (phase === 1 && progress < index / 6) ? '.15' : '1';
    });
  }
  function render() {
    const inference = stage === 'inference';
    player.dataset.stage = stage;
    player.dataset.phase = String(phase);
    player.dataset.target = inference ? 'joint' : target;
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
    const [caption,mode,note] = tasks[inference ? 'joint' : target];
    const set = (selector,value) => { player.parentElement.querySelector(selector).textContent = value; };
    const row = (content, kind) => {
      const td = document.createElement('td');
      td.textContent = content;
      if (kind) td.className = kind;
      return td;
    };
    player.querySelector('[data-task-rows]').replaceChildren(...signals.map(([signal, history, prediction],i) => {
      const tr = document.createElement('tr');
      const kind = mode[i];
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = signal;
      tr.className = kind ? 'is-used' : 'is-off';
      const input = !kind ? '—' : kind === 2 ? 'Encoded video' : inference ? 'Noise' : i===2 ? 'Noisy residuals' : 'Noisy target';
      tr.append(th, row(kind ? history : '—'), row(input,kind===2?'given':kind?'noise':''),row(kind===1?prediction:'—',kind===1?'learned':''));
      return tr;
    }));
    set('[data-hf-caption]', inference ? 'Parcel feeding · Closed-loop inference' : caption);
    const inspect = signals.filter((s,i)=>mode[i]===1).map(s=>s[2]).join(' · ');
    const detail = !inference && phase === 2 ? 'Inspect the predictions alongside the reference for each active output.' : stages[stage][phase];
    set('[data-hf-detail]', !inference && phase === 3 ? updates[target] : detail);
    player.querySelector('.hf-mobile-reference').hidden = !mode[0];
    set('[data-hf-example-title]', 'Language · Cosmos-Reason1');
    diagram.setAttribute('viewBox', inference ? '0 0 1200 558' : '0 0 1200 510');
    diagram.setAttribute('height', inference ? '558' : '510');
    const future = diagram.querySelector('g[data-stream="vision"] > text:nth-of-type(2)');
    future.textContent = mode[1]===2 ? 'Encoded future video' : mode[1] ? 'Future video latents' : 'Unused';
    set('[data-future-motion]',mode[0] ? '32 samples · 20 Hz' : 'Unused');
    set('[data-touch-target]',mode[2]?'40 continuous + 10 contact':'Unused');
    const observed = ['Instruction', ...signals.filter((s,i)=>mode[i]).map(s=>s[1])];
    if (mode[1]===2) observed.push('Encoded future video');
    set('#hf-svg-desc', (inference ? 'Parcel feeding. ' : caption + '. ') + 'Inputs include ' + observed.join(', ') + '. Outputs include ' + inspect + '. ' + (inference ? 'RobotGPT tracks the body motion while the hands open and close by grasp phase.' : note));
    set('[data-hf-mobile-history]', observed.join(' · '));
    set('[data-hf-mobile-model]', (mode[1] ? 'Wan 2.1 VAE → ' : '') + 'Cosmos-Predict2.5-2B · 28 layers');
    set('[data-hf-mobile-inspect]', inference ? 'Robot control' : 'Predicted signals');
    set('[data-hf-mobile-future]', inference ? 'Track the five body targets and map closure to the hand.' : inspect);
    set('[data-hf-mobile-update]',inference ? 'Execution feedback' : 'Training update');
    set('[data-hf-mobile-next]',inference ? 'Fresh camera frames and body state return to HumanGPT.' : updates[target]);
    set('#hf-figure-caption',inference ? 'RobotGPT tracks the body reference. Grasp-phase rules trigger the hand commands. Parcel feeding uses the camera and body state with touch disabled.' : note);
    phaseButtons.forEach((b,i)=> {b.querySelector('[data-hf-label]').textContent=(inference?['Observe','Predict','Track','Replan']:['Observe','Predict','Inspect','Update'])[i];});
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
    const port = player.querySelector('.hf-scroll');
    player.querySelector('.hf-hint').hidden = !enlarged || port.scrollWidth <= port.clientWidth;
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


(() => {
  const films = [
  [
    "reel",
    "All five tasks",
    "Five tasks in 20 seconds",
    "Each clip pairs a recorded view with a forecast. Follow the white reference and green predicted force curves for each hand."
  ],
  [
    "task-1",
    "Shelf release",
    "EgoStandard · Shelf release",
    "The left-hand force drops during release. The forecast stays high for longer than the reference near the end of the window."
  ],
  [
    "task-2",
    "Blocks",
    "EgoDex · Bimanual blocks",
    "The thumbs carry much of the load. The right-hand force trace shows how the smaller changes in grip differ from the forecast."
  ],
  [
    "task-3",
    "Scissors",
    "Xperience · Scissors and paper",
    "The two hands have different roles. Look at the rising force on the right as the paper stays supported on the left."
  ],
  [
    "task-4",
    "Bench work",
    "Xperience · Precision bench work",
    "Pressure concentrates on a few fingertips. Compare the changing load on the left hand with the lighter contact on the right."
  ],
  [
    "task-5",
    "Wall tool",
    "Gen-HumanWholeBody · Wall tool",
    "The right thumb and index finger bear most of the load. The prediction captures this asymmetry but misses the final rise in right-hand force."
  ]
];
  const player = document.getElementById('fingertip-player');
  const choices = document.querySelectorAll('[data-film]');
  for (const button of choices) button.addEventListener('click', () => {
    const [id, name, title, note] = films.find(f=>f[0]===button.dataset.film);
    choices.forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    const base = 'assets/media/study/'+id;
    player.pause();
    player.poster = base+'.jpg';
    player.src = base+'.mp4';
    player.setAttribute('aria-label',title+' · Reference and predicted fingertip contact');
    document.getElementById('film-title').textContent = title;
    document.getElementById('film-note').textContent = note;
    document.getElementById('film-file').href = player.src;
    player.play().catch(()=>{});
  });
  const both = document.getElementById('play-pair');
  const clips = Array.from(document.querySelectorAll('#parcel-pair video'));
  document.getElementById('parcel-recordings').addEventListener('toggle', event => {
    if (!event.target.open) stop();
  });
  function stop() {
    for (const v of clips) v.pause();
    both.textContent = clips.some(v=>v.ended) ? 'Replay both clips' : 'Play both clips';
  }
  for(const v of clips) v.addEventListener('ended',stop);
  both.addEventListener('click',async () => {
    if (clips.some(v=>!v.paused)) {stop();return;}
    if(clips.some(v=>v.ended)) clips.forEach(v=>v.currentTime=0);
    both.textContent='Pause both clips';
    try {await Promise.all(clips.map(v=>v.play()));} catch {stop();}
  });
})();

// Separate from the task player. Changing the stage preserves the selected branch.
(() => {
  const frame = document.querySelector('#alignment-diagram .ha-frame');
  if (!frame) return;
  const modes = frame.querySelectorAll('[data-ha-mode]');
  const tabs = frame.querySelectorAll('[data-ha-trace]');
  const copy = {
    training: {
      title: 'Visual alignment during training',
      note: 'Joint pretraining',
      description: 'A frozen Wan encoder and the shared Cosmos model predict video and motion. Frozen V-JEPA targets and relative human motion supervise two readouts of the same historical visual features.',
      caption: 'During joint video and motion training, both losses supervise the visual features. Switch to Inference to see how the robot runs without either auxiliary branch.',
      both: ['Overview', 'Both losses update the same Cosmos visual features. The frozen teacher and recorded motion supply targets only during training.'],
      visual: ['V-JEPA teacher', 'The teacher sees the same five camera frames. A projection of the Cosmos features learns to match local teacher features. The teacher receives no gradients.'],
      motion: ['Ego32 motion', 'The visual readout sees the observed clip. A second encoder sees how the person moved next. The contrastive loss pairs each clip with the right motion.']
    },
    inference: {
      title: 'Video and motion during inference',
      note: 'Parcel feeding · Online',
      description: 'The Wan encoder and shared Transformer process camera history, the instruction and measured state. Video latents can be decoded for inspection. The control system receives the 53D motion reference.',
      caption: 'The control path stays the same. Each update uses fresh camera frames and measured state. Rendering a video is optional.',
      both: ['Overview', 'The two auxiliary branches are removed. The Wan encoder and shared Transformer still predict the video latents and the motion reference.'],
      visual: ['Video forecast', 'The Wan decoder can render eight predicted RGB frames. The motion controller does not have to wait for that rendering.'],
      motion: ['Robot control', 'RobotGPT tracks five body targets. We map finger closures to the hand and use grasp-phase rules to time the release.']
    }
  };
  function render(mode, focus) {
    const labels = copy[mode];
    frame.dataset.haStage = mode;
    frame.dataset.haFocus = focus;
    modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.haMode === mode)));
    tabs.forEach(button => {
      const key = button.dataset.haTrace;
      button.setAttribute('aria-pressed', String(key === focus));
      button.lastElementChild.textContent = labels[key][0];
    });
    frame.querySelector('#ha-title').textContent = labels.title;
    frame.querySelector('#ha-description').textContent = labels.description;
    frame.querySelector('[data-ha-detail]').textContent = labels[focus][1];
    frame.querySelector('[data-ha-note]').textContent = labels.note;
    document.getElementById('ha-cap').textContent = labels.caption;
  }
  modes.forEach(b => b.addEventListener('click', () => render(b.dataset.haMode, frame.dataset.haFocus)));
  tabs.forEach(b => b.addEventListener('click', () => render(frame.dataset.haStage, b.dataset.haTrace)));
  render(frame.dataset.haStage, frame.dataset.haFocus);
})();
