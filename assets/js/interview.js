(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const demoObserver = new IntersectionObserver(entries => {
    for (const {target: video, isIntersecting} of entries) {
      if (!isIntersecting) video.pause();
      else if (!reducedMotion.matches && !video.dataset.paused) video.play().catch(() => {});
    }
  }, {threshold: 0.45});

  document.querySelectorAll('.current-work-media').forEach(media => {
    const video = media.querySelector('video');
    const button = media.querySelector('.video-control');
    const name = media.closest('article').querySelector('h3').textContent;
    function reflectPlayback() {
      button.classList.toggle('is-paused', video.paused);
      button.setAttribute('aria-label', (video.paused ? 'Play ' : 'Pause ') + name + ' demo');
      button.firstElementChild.textContent = video.paused ? '▶' : 'Ⅱ';
    }
    video.controls = false;
    button.hidden = false;
    button.addEventListener('click', () => {
      if (video.paused) {
        delete video.dataset.paused;
        video.play().catch(reflectPlayback);
      } else {
        video.dataset.paused = 'true';
        video.pause();
      }
    });
    video.addEventListener('play', reflectPlayback);
    video.addEventListener('pause', reflectPlayback);
    reflectPlayback();
  });

  const tabGroups = [];
  document.querySelectorAll('[data-tabs]').forEach(group => {
    const controls = group.querySelector('.showcase-tabs');
    const buttons = [...controls.querySelectorAll('button')];
    const panels = buttons.map(button => document.getElementById(button.getAttribute('aria-controls')));
    controls.setAttribute('role', 'tablist');
    function select(index) {
      buttons.forEach((button, n) => {
        const selected = n === index;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        panels[n].hidden = !selected;
        const video = panels[n].querySelector('.current-work-media video');
        if (video) {
          if (selected) {
            demoObserver.observe(video);
          } else {
            demoObserver.unobserve(video);
            video.pause();
          }
        }
      });
    }
    buttons.forEach((button, index) => {
      button.setAttribute('role', 'tab');
      panels[index].setAttribute('role', 'tabpanel');
      panels[index].tabIndex = 0;
      button.addEventListener('click', () => select(index));
      button.addEventListener('keydown', event => {
        const last = buttons.length - 1;
        const positions = {ArrowLeft: (index + last) % buttons.length, ArrowRight: (index + 1) % buttons.length, Home: 0, End: last};
        if (!(event.key in positions)) return;
        event.preventDefault();
        select(positions[event.key]);
        buttons[positions[event.key]].focus();
      });
    });
    select(0);
    group.classList.add('ready');
    tabGroups.push({panels, select});
  });

  const news = document.querySelector('.news-list');
  const more = document.getElementById('news-toggle');
  function expandNews(expanded) {
    news.classList.toggle('collapsed', !expanded);
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? 'Show fewer updates' : 'Show all ' + news.children.length + ' updates';
  }
  news.id = 'news-items';
  more.setAttribute('aria-controls', news.id);
  more.hidden = news.children.length <= 3;
  expandNews(more.hidden);
  more.addEventListener('click', () => expandNews(more.getAttribute('aria-expanded') !== 'true'));

  function reveal(hash) {
    const aliases = {'#humanoid-manipulation': 'pub-humanoid', '#agentic-robotics': 'pub-agentic', '#tab-pub-agentic': 'pub-agentic', '#tab-pub-humanoid': 'pub-humanoid', '#news-reskill': 'news-reset', '#research': 'researchhighlights', '#education': 'education-title', '#contact': 'profile-contact', '#walker-grasping': 'paper-reachability-grasping'};
    const target = document.getElementById(aliases[hash] || hash.slice(1));
    if (!target) return;
    for (const {panels, select} of tabGroups) {
      const index = panels.findIndex(panel => panel.contains(target));
      if (index !== -1) select(index);
    }
    if (news.contains(target)) expandNews(true);
    target.scrollIntoView();
  }
  window.addEventListener('hashchange', () => reveal(location.hash));
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash) reveal(link.hash);
  });
  if (location.hash) reveal(location.hash);

  document.querySelectorAll('[data-contact-modal]').forEach(link => {
    const dialog = document.getElementById(link.dataset.contactModal);
    link.addEventListener('click', event => {
      if (!dialog || !dialog.showModal) return;
      event.preventDefault();
      dialog.showModal();
    });
  });
  document.querySelectorAll('.contact-dialog').forEach(dialog => {
    dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  });
})();
