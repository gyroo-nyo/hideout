// The board you can arrange yourself: 12 columns and rows of 42 px. Tiles never overlap and always slide up.
export const COLS = 12, ROW = 42, GAP = 18;
const clash = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const order = (items) => [...items].sort((a, b) => a.y - b.y || a.x - b.x);
// Everything makes room for the tile `first`, then all gaps above tiles close.
export function settle(items, first) {
  const pack = (list, out) => {
    for (const it of list) {
      const c = { ...it }, hit = () => out.some((o) => clash(o, c));
      if (hit()) while (hit()) c.y++; else { while (c.y > 0) { c.y--; if (hit()) { c.y++; break; } } }
      out.push(c);
    }
    return out;
  };
  const lead = items.find((i) => i.id === first);
  return order(pack(order(lead ? pack(order(items.filter((i) => i !== lead)), [{ ...lead }]) : items), []));
}
// Changes one tile within the board and its smallest size.
export function change(items, id, to, least) {
  return settle(items.map((i) => {
    if (i.id !== id) return i;
    const w = Math.min(COLS, Math.max(least[0], to.w ?? i.w)), h = Math.min(30, Math.max(least[1], to.h ?? i.h));
    return { ...i, w, h, x: Math.min(COLS - w, Math.max(0, to.x ?? i.x)), y: Math.max(0, to.y ?? i.y) };
  }), id);
}

export let moving = false;
// Dragging, resizing and keys on the board. get() gives the tiles, set(tiles) shows them, done(before) keeps them, least(id) is the smallest size.
export function handles(board, { get, set, done, least, remove }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, tile = (id) => board.querySelector(`[data-w="${CSS.escape(id)}"]`);
  function show(items, but) {                                     // the others glide to their new places
    const before = new Map([...board.children].map((e) => [e, [e.offsetLeft, e.offsetTop]])); set(items);
    if (!calm) for (const [e, [x, y]] of before) if (e !== but && (e.offsetLeft !== x || e.offsetTop !== y)) e.animate([{ translate: `${x - e.offsetLeft}px ${y - e.offsetTop}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.16, 1, .3, 1)' });
  }
  let d = null, scroller;
  function follow() {
    const col = (board.clientWidth + GAP) / COLS, dx = d.px - d.sx, dy = d.py + scrollY - d.sy, b = d.from;
    const to = d.size ? { w: Math.round(b.w + dx / col), h: Math.round(b.h + dy / ROW) } : { x: Math.round(b.x + dx / col), y: Math.round(b.y + dy / ROW) }, key = JSON.stringify(to);
    if (key !== d.key) { d.key = key; show(change(d.base, b.id, to, least(b.id)), d.el); }
    if (!d.size) d.el.style.translate = `${d.left + dx - d.el.offsetLeft}px ${d.top + dy - d.el.offsetTop}px`;
  }
  function end(keep) {
    if (!d) return; clearInterval(scroller); const { el, base } = d, was = el.style.translate; el.classList.remove('held'); el.style.translate = ''; if (!keep) show(base);
    else if (was && !calm) el.animate([{ translate: was }, { translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    const changed = keep && d.key; d = null; moving = false; if (changed) done(base);
  }
  board.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.grip'); if (!grip || e.button || e.target.closest('button')) return;
    e.preventDefault(); const el = grip.parentElement, base = get(); grip.focus({ preventScroll: true }); grip.setPointerCapture(e.pointerId);
    d = { el, base, from: base.find((i) => i.id === el.dataset.w), size: !!e.target.closest('.corner'), px: e.clientX, py: e.clientY, sx: e.clientX, sy: e.clientY + scrollY, left: el.offsetLeft, top: el.offsetTop };
    moving = true; el.classList.add('held');
    scroller = setInterval(() => { const step = d.py > innerHeight - 70 ? 14 : d.py < 70 ? -14 : 0; if (step) { const y = scrollY; scrollBy(0, step); if (scrollY !== y) follow(); } }, 16);
  });
  board.addEventListener('pointermove', (e) => { if (d) { d.px = e.clientX; d.py = e.clientY; follow(); } });
  board.addEventListener('pointerup', () => end(true)); board.addEventListener('pointercancel', () => end(false));
  board.addEventListener('keydown', (e) => {
    const grip = e.target.closest('.grip'); if (e.key === 'Escape' && d) { e.stopPropagation(); return end(false); } if (!grip || e.target !== grip) return;
    const id = grip.parentElement.dataset.w, i = get().find((x) => x.id === id), [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [];
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return remove(id); }
    if (x === undefined) return; e.preventDefault();
    // Moving down by one row would slide back up, so a key press jumps past the tile below.
    const below = y > 0 && !e.shiftKey ? Math.min(...get().filter((o) => o.id !== id && o.y >= i.y + i.h && o.x < i.x + i.w && i.x < o.x + o.w).map((o) => o.h)) : 1;
    const was = get(); show(change(was, id, e.shiftKey ? { w: i.w + x, h: i.h + y } : { x: i.x + x, y: i.y + (y > 0 ? (Number.isFinite(below) ? below : 1) : y < 0 ? -Math.min(i.y, 3) : 0) }, least(id))); done(was); tile(id)?.scrollIntoView({ block: 'nearest' }); tile(id)?.querySelector('.grip')?.focus({ preventScroll: true });
  });
}
