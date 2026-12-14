// Play muted demo loops only while they are on screen, and never when the
// visitor prefers reduced motion (the poster frame stays visible instead).
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const loopVideos = Array.from(document.querySelectorAll("video[data-autoplay]"));

if ("IntersectionObserver" in window) {
  const videoObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && !reduceMotion.matches) {
        target.play().catch(() => {});
      } else {
        target.pause();
      }
    }
  }, { threshold: 0.25 });

  loopVideos.forEach((video) => videoObserver.observe(video));
}

// Highlight the sidebar link for the section being read.
const sectionLinks = Array.from(document.querySelectorAll(".section-nav a[href^='#']"));
const sections = sectionLinks
  .map((link) => ({ link, section: document.getElementById(link.hash.slice(1)) }))
  .filter(({ section }) => section);

let activeLink = null;
let updateQueued = false;

function updateActiveSection() {
  const readingLine = window.innerHeight * 0.3;
  let nextLink = null;

  for (const { link, section } of sections) {
    if (section.getBoundingClientRect().top > readingLine) {
      break;
    }
    nextLink = link;
  }

  const distanceToBottom = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  if (distanceToBottom <= 2 && sections.length) {
    nextLink = sections[sections.length - 1].link;
  }

  if (nextLink !== activeLink) {
    activeLink?.removeAttribute("aria-current");
    nextLink?.setAttribute("aria-current", "location");
    activeLink = nextLink;
  }
}

function queueSectionUpdate() {
  if (updateQueued) {
    return;
  }

  updateQueued = true;
  window.requestAnimationFrame(() => {
    updateQueued = false;
    updateActiveSection();
  });
}

window.addEventListener("scroll", queueSectionUpdate, { passive: true });
window.addEventListener("resize", queueSectionUpdate);
window.addEventListener("pageshow", queueSectionUpdate);
