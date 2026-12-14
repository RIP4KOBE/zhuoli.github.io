(() => {
  const galleries = document.querySelectorAll('#data .motion-gallery');
  const videos = Array.from(galleries, gallery => [...gallery.querySelectorAll('video')]).flat();
  const pendingSeeks = new WeakMap();

  for (const video of videos) {
    video.addEventListener('loadedmetadata', () => {
      if (!pendingSeeks.has(video)) return;
      video.currentTime = Math.min(pendingSeeks.get(video), video.duration);
      pendingSeeks.delete(video);
    });
  }

  for (const gallery of galleries) {
    const films = [...gallery.querySelectorAll('video')];
    const play = gallery.querySelector('[data-motion-play]');
    const pause = gallery.querySelector('[data-motion-pause]');
    function updateControls() {
      const playing = films.filter(video => !video.paused && !video.ended).length;
      play.disabled = playing === films.length;
      pause.disabled = playing === 0;
    }
    for (const film of films) {
      for (const event of ['play', 'pause', 'ended']) film.addEventListener(event, updateControls);
    }
    play.addEventListener('click', () => {
      for (const video of videos) if (!gallery.contains(video)) video.pause();
      for (const video of films) video.play().catch(updateControls);
    });
    pause.addEventListener('click', () => {
      for (const video of films) video.pause();
    });
    for (const link of gallery.querySelectorAll('.matching-frame')) {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const source = link.closest('figure').querySelector('video');
        const target = document.getElementById(link.hash.slice(1)).querySelector('video');
        for (const video of videos) video.pause();
        if (target.readyState >= 1) {
          pendingSeeks.delete(target);
          target.currentTime = Math.min(source.currentTime, target.duration);
        } else {
          pendingSeeks.set(target, source.currentTime);
          target.preload = 'metadata';
          if (target.networkState !== target.NETWORK_LOADING) target.load();
        }
      });
    }
  }
})();
