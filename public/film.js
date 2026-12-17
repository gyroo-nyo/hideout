// Plays the steps of an explanation as one moving drawing. Parts with the same name in two steps travel from the old place to the new one,
// new lines draw themselves, and the things a step sends go along their arrows.
import { along, bounds, full, ink, parts, tell } from './figure.js';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2), mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const still = (all) => all.map((p) => (p.t === 'move' ? { ...p, at: .5 } : p));
const runs = (n, i) => (n.code && { kind: 'code', lines: n.code.map((l) => l.text), now: (n.steps[i].line || 0) - 1, vars: n.steps[i].vars ?? [], out: n.steps[i].out ?? '' });

// One picture that changes from step to step. Steps of one kind share their frame, so nothing jumps.
function track(figures, width, asTree, least) {
  const frames = figures.map((f) => (f ? parts(f, width, asTree && f.heap) : [])), kinds = figures.map((f) => f?.kind), boxes = [];
  frames.forEach((_, i) => {
    let a = i, b = i; while (a > 0 && kinds[a - 1] === kinds[i]) a--; while (b < frames.length - 1 && kinds[b + 1] === kinds[i]) b++;
    const all = frames.slice(a, b + 1).filter((x) => x.length).map(bounds); if (!all.length) { boxes.push([0, 0, ...least]); return; }
    let x = Math.min(...all.map((q) => q.x)) - 10, y = Math.min(...all.map((q) => q.y)) - 10, w = Math.max(...all.map((q) => q.x + q.w)) + 10 - x, h = Math.max(...all.map((q) => q.y + q.h)) + 10 - y;
    // A scene may come closer when it is small, but not so much that it feels like another place.
    if (['scene', 'drawing'].includes(kinds[i]) && frames[i].length) { const o = bounds(frames[i]), W = Math.max(o.w + 20, w * .6), H = Math.max(o.h + 20, h * .6); x = o.x + o.w / 2 - W / 2; y = o.y + o.h / 2 - H / 2; w = W; h = H; }
    if (w < least[0]) { x -= (least[0] - w) / 2; w = least[0]; } if (h < least[1]) { y -= (least[1] - h) / 2; h = least[1]; }
    boxes.push([x, y, w, h]);
  });
  return { frames, boxes };
}
const name = (p) => `${p.k ?? ''}|${p.t}`;
function between(A, B, e) {
  const old = new Map(A.map((p) => [name(p), p])), out = [], fresh = B.filter((p) => p.t !== 'move' && !old.has(name(p))).length; let j = 0;
  for (const b of B) {
    if (b.t === 'move') continue;
    const a = old.get(name(b)); old.delete(name(b));
    if (!a) { const t = ease((e - .3 - .4 * j++ / fresh) / .3); out.push(b.t === 'text' || b.t === 'band' || b.t === 'smear' ? { ...b, o: t * (b.o ?? 1) } : { ...b, drawn: t }); continue; }
    const t = ease(e / .6), p = { ...b }; for (const k of ['x', 'y', 'w', 'h', 'r', 'x1', 'y1', 'x2', 'y2', 'bow', 'size']) if (typeof b[k] === 'number' && typeof a[k] === 'number') p[k] = mix(a[k], b[k], t);
    p.o = mix(a.o ?? 1, b.o ?? 1, t); if (a.look !== b.look && t < .5) p.look = a.look;
    if (b.points) { if (a.points.length === b.points.length) p.points = b.points.map(([x, y], i) => [mix(a.points[i][0], x, t), mix(a.points[i][1], y, t)]); else if (t < .5) p.points = a.points; }
    // Other words or another drawing in the same place: the old one goes, then the new one comes.
    if ((b.lines && b.lines.join() !== a.lines.join()) || (b.name && b.name !== a.name)) { if (t < .5) { p.lines = a.lines; p.name = a.name; } p.o *= Math.abs(1 - 2 * t); }
    out.push(p);
  }
  for (const a of old.values()) if (a.t !== 'move' && e < .3) out.push({ ...a, o: (a.o ?? 1) * (1 - e / .3) });
  return out;
}
// The things a step sends go one after the other, again and again.
const TRIP = 1.5, REST = .5;
function sent(moves, s) {
  if (!moves.length) return [];
  const t = s % (moves.length * TRIP + REST), i = Math.floor(t / TRIP), m = moves[i], at = (t - i * TRIP) / (TRIP * .85); if (!m || at > 1.1) return [];
  return [{ ...m, at: ease(at), o: Math.min(1, at * 6, (1.1 - at) * 8) }];
}

export function film(el, n, { at = 0, asTree = false, onStep = (i) => n.steps[i].say } = {}) {
  const last = []; let held = null; for (const s of n.steps) last.push(held = s.figure ? full(n, s) : held);
  // Scenes share their columns and rows, so a thing that stays does not jump.
  const grid = last.flatMap((f) => (f?.kind === 'scene' ? f.things : [])); for (const f of last) if (f?.kind === 'scene') f.grid = grid;
  const pairs = last.filter((f) => f?.also); for (const f of pairs) f.room = Math.max(...pairs.filter((o) => o.kind === f.kind).map((o) => bounds(parts({ ...o, also: null }, 720)).h));
  const tracks = [['.pic', track(last, 720, asTree, n.code ? [330, 180] : [430, 190])], ...(n.code ? [['.prog', track(n.steps.map((_, i) => runs(n, i)), 720, false, [330, 120])]] : [])].map(([s, t]) => ({ ...t, el: el.querySelector(s) })).filter((t) => t.el);
  const widest = (t) => Math.max(...t.boxes.map((b) => b[2])); if (tracks.length > 1) tracks[0].el.style.flexGrow = Math.min(1.2, Math.max(.8, widest(tracks[0]) / widest(tracks[1])));
  const from = { step: at, t: 1e9 }, told = new Set(); let playing = false, frozen = false, raf = 0, before = 0, speed = 900;
  const words = () => `${n.steps[at].say} ${n.steps[at].more ?? ''}`.trim().split(/\s+/).length, hold = () => Math.max(2600, 1200 + words() * 260, (tracks[0].frames[at].filter((p) => p.t === 'move').length * TRIP + REST) * 1000);
  function paint() {
    const e = from.t / speed;
    for (const { el: svg, frames, boxes } of tracks) {
      const A = frames[from.step], B = frames[at], done = calm.matches || e >= 1, box = done ? boxes[at] : boxes[at].map((v, i) => mix(frames[from.step].length ? boxes[from.step][i] : v, v, ease(e / .6)));
      const now = calm.matches ? still(B) : done ? [...B.filter((p) => p.t !== 'move'), ...sent(B.filter((p) => p.t === 'move'), (from.t - speed) / 1000)] : between(from.empty ? [] : A, B, e);
      svg.setAttribute('viewBox', box.map((v) => Math.round(v * 10) / 10).join(' ')); svg.innerHTML = ink(now);
    }
    el.style.setProperty('--read', Math.min(1, Math.max(0, (from.t - speed) / hold())));
  }
  function tick(now) {
    raf = 0; if (!el.isConnected) return;
    from.t += Math.min(80, now - (before || now)); before = now; const moving = from.t < speed; paint();
    if (playing && from.t > speed + hold()) { if (n.steps[at].guess && !told.has(at)) { playing = false; frozen = true; marks(true); } else if (at < n.steps.length - 1) { go(at + 1); return; } else { playing = false; marks(); } }
    // A picture that only waits costs nothing: what is sent goes round for a while, then it rests.
    if (moving || playing || (!frozen && tracks.some((t) => t.frames[at].some((p) => p.t === 'move')) && from.t < speed + 24_000 && !calm.matches)) raf = requestAnimationFrame(tick);
  }
  const run = () => { before = 0; raf ||= requestAnimationFrame(tick); };
  // Before the moment that matters the film asks you first. Whatever you choose, the next step shows why.
  function quiz(g) {
    const turn = (n.title.length + at) % 2, two = [[g.right, true], [g.wrong, false]]; if (turn) two.reverse();
    const box = el.querySelector('.say span'); box.textContent = ''; const q = document.createElement('em'); q.textContent = g.ask; box.append(q);
    for (const [label, good] of two) { const b = document.createElement('button'); b.className = 'pill'; b.textContent = label; b.onclick = (e) => {
      e.stopPropagation(); told.add(at); for (const x of box.querySelectorAll('button')) x.disabled = true; b.classList.add('wrong'); for (const x of box.querySelectorAll('button')) if (x.textContent === g.right) x.className = 'pill right'; q.textContent = good ? 'Yes. Watch why.' : `Not this time. It is: ${g.right}. Watch why.`;
      const was = at; setTimeout(() => { if (el.isConnected && at === was) { playing = !calm.matches; go(at + 1); } }, good ? 1100 : 2300);
    }; box.append(b); }
    box.querySelector('button').focus({ preventScroll: true });
  }
  function marks(ask = false) {
    el.querySelector('.say').innerHTML = `<b>${at + 1}</b><span>${onStep(at, playing)}</span>`; if (ask) quiz(n.steps[at].guess); el.classList.toggle('playing', playing);
    el.querySelectorAll('.dots button').forEach((b, i) => { b.className = i < at ? 'past' : i === at ? 'now' : ''; if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    const p = el.querySelector('[data-nap=play]'); p.dataset.state = playing ? 'pause' : at === n.steps.length - 1 ? 'again' : 'play'; p.setAttribute('aria-label', playing ? 'Pause' : at === n.steps.length - 1 ? 'Play again' : 'Play');
    el.querySelector('[data-nap=back]').disabled = at === 0; el.querySelector('[data-nap=next]').disabled = at === n.steps.length - 1;
    el.querySelector('.stage').setAttribute('aria-label', [tell(last[at]), n.code && tell(runs(n, at))].filter(Boolean).join('. '));
  }
  function go(to, empty = false) {
    frozen = false; from.step = to === at ? Math.max(0, at - 1) : at; from.empty = empty || (to === at && !at); at = Math.max(0, Math.min(n.steps.length - 1, to)); from.t = 0;
    const fresh = tracks[0].frames[at].filter((p) => !tracks[0].frames[from.step].some((q) => name(q) === name(p))).length; speed = 1000 + Math.min(last[at]?.kind === 'drawing' ? 1900 : 1100, (empty ? 12 : fresh) * 70);
    marks(); run();
  }
  const me = {
    next: () => (n.steps[at].guess && !told.has(at) && !el.querySelector('.say em') ? (playing = false, marks(true)) : go(at + 1)), back: () => go(at - 1), to: (i) => go(i), get at() { return at; }, get playing() { return playing; },
    play() { playing = !playing; frozen = !playing; if (playing && at === n.steps.length - 1 && from.t > speed) return go(0, true); if (playing && from.t > speed + hold()) { if (n.steps[at].guess && !told.has(at)) told.add(at); return go(at + 1); } marks(); run(); },
    start() { if (!calm.matches) { playing = true; go(0, true); } },
    stop() { cancelAnimationFrame(raf); raf = 0; playing = false; },
  };
  marks(); paint(); run();
  return me;
}
