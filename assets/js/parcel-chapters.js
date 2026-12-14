const film = document.getElementById('parcel-film');
const originalFilmURL = film.src;
let localFilm;
let latestSelection = 0;

async function prepareSeekableFilm() {
  // The private preview can serve the MP4 without byte-range support.
  // Buffer the short film once so every chapter uses the same seekable timeline.
  const response = await fetch(originalFilmURL);
  if (!response.ok) throw new Error('Could not load the parcel film');
  const blobURL = URL.createObjectURL(await response.blob());
  try {
    await new Promise((resolve, reject) => {
      const listeners = new AbortController();
      film.addEventListener('loadedmetadata', () => {
        listeners.abort();
        resolve();
      }, { signal: listeners.signal });
      film.addEventListener('error', () => {
        listeners.abort();
        reject(new Error('Could not read the parcel film'));
      }, { signal: listeners.signal });
      film.src = blobURL;
    });
  } catch (error) {
    URL.revokeObjectURL(blobURL);
    film.src = originalFilmURL;
    throw error;
  }
}

for (const chapter of document.querySelectorAll('.chapters a[data-start]')) {
  chapter.addEventListener('click', async (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const start = Number(chapter.dataset.start);
    const selection = ++latestSelection;
    film.focus({ preventScroll: true });
    film.scrollIntoView({ block: 'center' });
    if (start > 0 || localFilm) {
      localFilm ??= prepareSeekableFilm().catch(() => { localFilm = undefined; });
      await localFilm;
      if (selection !== latestSelection) return;
    }
    film.currentTime = start;
    film.play().catch(() => {
      // Native controls remain available when the browser requires another play gesture.
    });
  });
}
