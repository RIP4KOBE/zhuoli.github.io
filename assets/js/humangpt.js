(() => {
  const header = document.querySelector('#global-header');
  const mobileMenu = header.querySelector('.mobile-menu');
  const researchMenu = header.querySelector('details');
  function setNav(open) {
    header.classList.toggle('menu-open', open);
    mobileMenu.setAttribute('aria-expanded', String(open));
    mobileMenu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    if (!open) researchMenu.open = false;
  }
  mobileMenu.addEventListener('click', () => setNav(!header.classList.contains('menu-open')));
  header.addEventListener('click', event => {
    if (event.target.closest('a')) setNav(false);
  });
  document.addEventListener('click', event => {
    if (!header.contains(event.target)) setNav(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (header.classList.contains('menu-open') || researchMenu.open)) {
      const trigger = header.classList.contains('menu-open') ? mobileMenu : researchMenu.querySelector('summary');
      setNav(false);
      trigger.focus();
    }
  });

  const toc = document.querySelector('#article-contents');
  const tocToggle = document.querySelector('.toc-toggle');
  toc.closest('.toc-rail').classList.add('toc-enhanced');
  const compact = matchMedia('(max-width: 960px)');
  function setContents(open) {
    toc.hidden = !open;
    tocToggle.setAttribute('aria-expanded', String(open));
  }
  function resetContents() {
    tocToggle.hidden = !compact.matches;
    setContents(!compact.matches);
    setNav(false);
  }
  resetContents();
  compact.addEventListener('change', resetContents);
  tocToggle.addEventListener('click', () => setContents(toc.hidden));
  const entries = [...toc.querySelectorAll('a')].map(link => ({
    link, target: document.getElementById(link.hash.slice(1))
  }));
  toc.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && compact.matches) {
      setContents(false);
      const heading = document.getElementById(link.hash.slice(1));
      heading.setAttribute('tabindex', '-1');
      heading.focus({preventScroll:true});
    }
  });
  let lastY = window.scrollY;
  let pending = false;
  function onScroll() {
    const y = window.scrollY;
    const delta = y - lastY;
    if (Math.abs(delta) > 4 || y < 72) {
      header.classList.toggle('away', delta > 0 && y > 96 && !header.classList.contains('menu-open') && !researchMenu.open);
      lastY = y;
    }
    let active = entries[0];
    for (const entry of entries) {
      if (entry.target.getBoundingClientRect().top <= 130) active = entry;
    }
    for (const {link} of entries) {
      const selected = link === active.link;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    pending = false;
  }
  window.addEventListener('scroll', () => {
    if (!pending) { pending = true; requestAnimationFrame(onScroll); }
  }, {passive:true});
  window.addEventListener('load', onScroll);
  onScroll();
  const hero = document.querySelector('[data-hero]');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    hero.autoplay = false;
    hero.pause();
  }
})();
