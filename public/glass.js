// Appearance is per device. Never request a live movie until the user selects it.
export function background(source, photo, mac) {
  if (source === 'live' && mac) return 'live';
  if (source !== 'alpine' && source !== 'live' && photo) return 'photo';
  return 'alpine';
}

export function appearance(post) {
  const dialog = document.querySelector('#appearance'), video = document.querySelector('#live-wall');
  const status = dialog.querySelector('#look-status'), motion = dialog.querySelector('[data-do=motion]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => reduce.matches || localStorage.wallPaused === 'yes';
  let selected = 'paper';
  let live = false, generation = 0, timer, checking = false, current = '', failed = false;
  dialog.querySelector('.look-close').onclick = () => dialog.close();
  function message() {
    motion.hidden = !live;
    motion.disabled = reduce.matches;
    motion.textContent = paused() ? 'Play' : 'Pause';
    status.textContent = !live ? (selected === 'auto' ? 'Auto switches to Night at 7 pm and Paper at 6 am.' :
      selected === 'glass' ? 'Choose a picture up to 25 MB. It stays on this device.' : 'Choose a background to switch to Glass.') :
      failed ? 'Wallspace is unavailable. Showing Alpine dusk and retrying automatically.' :
      reduce.matches ? 'The wallpaper is still while Reduce Motion is on.' :
      !current ? 'Checking Wallspace…' : paused() ? 'Wallpaper paused.' : 'Following the last video selected in Wallspace.';
  }
  function play() {
    if (!live || !current || failed || document.hidden || paused()) video.pause();
    else if (video.paused) {
      const turn = generation;
      video.play().catch(e => {
        if (turn === generation && live && e.name !== 'AbortError') {
          localStorage.wallPaused = 'yes'; message();
        }
      });
    }
    message();
  }
  function clear() {
    video.pause();
    video.classList.remove('ready');
    if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
    current = '';
  }
  video.onloadeddata = () => { if (live && current) { video.classList.add('ready'); play(); } };
  video.onerror = () => { if (live && current) { failed = true; clear(); message(); } };
  async function check() {
    if (checking || !live || document.hidden) return;
    const turn = generation;
    checking = true;
    try {
      const { movie } = await post('/api/wallspace', {});
      if (generation !== turn) return;
      if (!movie) throw Error();
      failed = false;
      if (movie !== current) {
        current = movie;
        video.classList.remove('ready');
        video.muted = true;
        video.preload = 'auto';
        video.src = movie;
        video.load();
      }
      play();
    } catch {
      if (generation === turn) { failed = true; clear(); message(); }
    } finally { if (generation === turn) checking = false; }
  }
  document.addEventListener('visibilitychange', () => { if (live) { play(); check(); } });
  reduce.addEventListener('change', () => { if (live) play(); });
  return {
    show() { dialog.showModal(); },
    toggle() { localStorage.wallPaused = paused() ? 'no' : 'yes'; play(); },
    sync(pick, photo, mac) {
      selected = pick;
      const source = background(localStorage.wallSource, photo, mac);
      const url = photo ? 'url("/pictures/' + photo + '")' : 'none';
      const root = document.documentElement;
      if (source === 'photo' && pick === 'glass') root.style.setProperty('--wall', url);
      else root.style.removeProperty('--wall');
      dialog.querySelector('.mine').style.backgroundImage = url;
      dialog.querySelector('[data-source=live]').hidden = !mac;
      dialog.querySelector('[data-do=wall-off]').hidden = !photo;
      dialog.querySelector('[data-source=photo]').disabled = !photo;
      for (const b of dialog.querySelectorAll('[data-to]')) b.setAttribute('aria-pressed', b.dataset.to === pick);
      for (const b of dialog.querySelectorAll('[data-source]')) b.setAttribute('aria-pressed', pick === 'glass' && b.dataset.source === source);
      const active = pick === 'glass' && source === 'live';
      if (live !== active) {
        live = active; generation++; checking = failed = false;
        clearInterval(timer);
        if (live) { check(); timer = setInterval(check, 60000); }
        else clear();
      }
      message();
    }
  };
}
