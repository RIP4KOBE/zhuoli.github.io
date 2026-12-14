(() => {
  const svgNamespace = 'http://www.w3.org/2000/svg';

  function initSignalMap(map) {
    const tabs = Array.from(map.querySelectorAll('[role="tab"]'));
    const panel = map.querySelector('[role="tabpanel"]');
    const groups = Array.from(panel.querySelectorAll('[data-modality]'));
    const paths = map.querySelector('.am-wires');
    const flow = map.querySelector('.am-flow');
    const mobileOrigin = map.querySelector('.am-mobile-origin');
    let current = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');

    function drawWires() {
      const rect = flow.getBoundingClientRect();
      const origin = mobileOrigin.offsetWidth ? mobileOrigin : current;
      const source = origin.getBoundingClientRect();
      const startX = source.left + source.width / 2 - rect.left;
      const startY = source.bottom - rect.top;
      paths.replaceChildren();
      if (!rect.width) return;
      const height = panel.getBoundingClientRect().top - rect.top;
      paths.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + height);
      paths.setAttribute('height', height);
      groups.forEach(group => {
        if (!group.querySelector('.is-active')) return;
        const end = group.getBoundingClientRect();
        const endX = end.left + end.width / 2 - rect.left;
        const endY = end.top - rect.top;
        const bend = (startY + endY) / 2;
        const curve = document.createElementNS(svgNamespace, 'path');
        curve.setAttribute('class', 'am-wire');
        curve.setAttribute('stroke', 'var(--accent)');
        curve.setAttribute('d', 'M' + startX + ',' + startY + ' C' + startX + ',' + bend + ' ' + endX + ',' + bend + ' ' + endX + ',' + endY);
        paths.append(curve);
      });
    }

    function activate(tab) {
      current = tab;
      const active = new Set(tab.dataset.signals.split(' '));
      const label = tab.querySelector('.am-source-label').textContent;
      tabs.forEach(candidate => {
        candidate.setAttribute('aria-selected', String(candidate === tab));
        candidate.tabIndex = candidate === tab ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', tab.id);
      mobileOrigin.textContent = label;
      map.querySelector('.am-selection-name').textContent = label;
      map.querySelector('.am-selection-description').textContent = tab.dataset.description;
      panel.querySelectorAll('[data-channel]').forEach(channel => {
        channel.classList.toggle('is-active', active.has(channel.dataset.channel));
      });
      const activeModalities = [];
      groups.forEach(group => {
        const hasSignal = Boolean(group.querySelector('.is-active'));
        const bar = panel.querySelector('[data-vector="' + group.dataset.modality + '"] .am-vector-fill');
        bar.style.width = hasSignal ? '100%' : '0';
        if (hasSignal) activeModalities.push(group.dataset.modality);
      });
      const count = activeModalities.length;
      panel.querySelector('.am-selected-count strong').textContent = count;
      panel.querySelector('.am-selected-count span').textContent = count === 1 ? 'active modality' : 'active modalities';
      map.querySelector('[role="status"]').textContent = label + '. ' + tab.dataset.description;
      groups.forEach(group => {
        group.querySelectorAll('[data-channel]').forEach(channel => {
          channel.setAttribute('aria-label', channel.textContent + (channel.classList.contains('is-active') ? ', included' : ', outside selected view'));
        });
      });
      drawWires();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        tabs[next].focus();
        activate(tabs[next]);
      });
    });
    activate(current);
    new ResizeObserver(drawWires).observe(flow);
    document.fonts.ready.then(drawWires);
  }

  function initGallery(gallery) {
    const track = gallery.querySelector('.human-data-track');
    const slides = Array.from(track.children);
    const stops = Array.from(gallery.querySelectorAll('[data-gallery-index]'));
    const prev = gallery.querySelector('[data-gallery-prev]');
    const next = gallery.querySelector('[data-gallery-next]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    let frame = 0;

    function resizeTrack() {
      const height = slides[index].getBoundingClientRect().height;
      if (height) track.style.height = Math.ceil(height) + 'px';
    }

    function update(selected) {
      index = selected;
      stops.forEach((stop, position) => {
        if (position === index) stop.setAttribute('aria-current', 'true');
        else stop.removeAttribute('aria-current');
      });
      slides.forEach((slide, position) => {
        slide.inert = position !== index;
        if (slide.inert) slide.querySelector('video').pause();
      });
      prev.disabled = index === 0;
      next.disabled = index === slides.length - 1;
      gallery.querySelector('[data-gallery-count]').textContent =
        String(index + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      resizeTrack();
    }

    function choose(position) {
      const selected = Math.min(slides.length - 1, Math.max(0, position));
      const left = slides[selected].offsetLeft - slides[0].offsetLeft;
      track.scrollTo({ left, behavior: reduced.matches ? 'instant' : 'smooth' });
    }
    stops.forEach((stop, position) => stop.addEventListener('click', () => choose(position)));
    prev.addEventListener('click', () => choose(index - 1));
    next.addEventListener('click', () => choose(index + 1));
    track.addEventListener('keydown', event => {
      if (event.target !== track) return;
      if (event.key === 'ArrowRight') choose(index + 1);
      else if (event.key === 'ArrowLeft') choose(index - 1);
      else if (event.key === 'Home') choose(0);
      else if (event.key === 'End') choose(slides.length - 1);
      else return;
      event.preventDefault();
    });
    track.addEventListener('scroll', () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (slides.length < 2) return;
        const stride = slides[1].offsetLeft - slides[0].offsetLeft;
        if (stride) {
          const snapped = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / stride)));
          if (snapped !== index) update(snapped);
        }
      });
    }, { passive: true });

    const screen = window.matchMedia('(max-width: 600px)');
    gallery.querySelectorAll('video[data-mobile-poster]').forEach(video => {
      const desktopPoster = video.getAttribute('poster');
      const adapt = () => { video.poster = screen.matches ? video.dataset.mobilePoster : desktopPoster; };
      adapt();
      screen.addEventListener('change', () => {
        adapt();
        if (video.paused) video.load();
      });
    });
    const observer = new ResizeObserver(resizeTrack);
    slides.forEach(slide => observer.observe(slide));
    gallery.querySelector('.human-data-controls').hidden = false;
    update(0);
  }

  document.querySelectorAll('#signal-map').forEach(initSignalMap);
  document.querySelectorAll('[data-human-gallery]').forEach(initGallery);
})();
