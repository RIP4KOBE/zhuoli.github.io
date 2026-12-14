(() => {
  const film = document.querySelector('video[data-playlist]');
  if (!film) return;
  const fallback = film.src;

  function prepare() {
    const playlist = film.dataset.playlist;
    if (window.Hls && Hls.isSupported()) {
      const player = new Hls({enableWorker: false, maxBufferLength: 30});
      player.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        const position = film.currentTime;
        const resume = !film.paused;
        player.destroy();
        film.src = fallback;
        if (position > 0) {
          film.addEventListener('loadedmetadata', () => { film.currentTime = position; }, {once: true});
        }
        film.load();
        if (resume) film.play().catch(() => {});
      });
      player.loadSource(playlist);
      player.attachMedia(film);
    } else if (film.canPlayType('application/vnd.apple.mpegurl')) {
      film.addEventListener('error', () => { film.src = fallback; }, {once: true});
      film.src = playlist;
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      prepare();
    }, {rootMargin: '400px'});
    observer.observe(film);
  } else {
    prepare();
  }
})();
