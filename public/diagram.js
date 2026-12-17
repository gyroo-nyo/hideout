// Real diagrams: logic gates, electric parts, blocks with pins and free lines on one sheet. The sheet is drawn once for the whole explanation.
// A step only says what changes on it. This file finds the way for every wire and works out what every gate gives, so a 0 or 1 is never a guess.
import { ICONS } from './icons.js';

export const U = 7.2, WIDE = 100, HIGH = 60;   // the sheet is 100 by 60 units
// Each part on a field with its middle at 0, 0 and ten steps for one unit. Every stroke starts with a capital M (see strokes() in figure.js).
const BUBBLE = (x) => `M${x} 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`;
export const SYMBOLS = {
  and: 'M-40 -35H0C47 -35 47 35 0 35H-40ZM35 0H40',
  nand: `M-40 -35H-8C40 -35 40 35 -8 35H-40Z${BUBBLE(28)}`,
  or: 'M-40 -35C-28 -12 -28 12 -40 35H-12C10 34 28 18 36 0C28 -18 10 -34 -12 -35ZM36 0H40',
  nor: `M-40 -35C-28 -12 -28 12 -40 35H-14C6 34 21 18 28 0C21 -18 6 -34 -14 -35Z${BUBBLE(28)}`,
  xor: 'M-32 -35C-20 -12 -20 12 -32 35H-10C12 34 29 18 36 0C29 -18 12 -34 -10 -35ZM-41 -35C-29 -12 -29 12 -41 35M36 0H40',
  xnor: `M-32 -35C-20 -12 -20 12 -32 35H-12C8 34 21 18 28 0C21 -18 8 -34 -12 -35ZM-41 -35C-29 -12 -29 12 -41 35${BUBBLE(28)}`,
  not: `M-26 -24L22 0L-26 24ZM-40 0H-26${BUBBLE(22)}M32 0H40`,
  resistor: 'M-40 0H-26L-21 -12L-13 12L-4 -12L4 12L13 -12L21 12L26 0H40', battery: 'M-40 0H-6M-6 -20V20M6 -10V10M6 0H40', capacitor: 'M-40 0H-6M-6 -18V18M6 -18V18M6 0H40',
  coil: 'M-40 0H-28C-28 -18 -14 -18 -14 0C-14 -18 0 -18 0 0C0 -18 14 -18 14 0C14 -18 28 -18 28 0H40', bulb2: 'M-40 0H-18M18 0H40M-18 0a18 18 0 1 0 36 0a18 18 0 1 0 -36 0M-13 -13L13 13M-13 13L13 -13',
  open: 'M-40 0H-16M16 0H40M-16 0L13 -17', closed: 'M-40 0H-16M16 0H40M-16 0L16 -1', diode: 'M-40 0H-12M-12 -14L12 0L-12 14ZM12 -14V14M12 0H40', ground: 'M0 -20V0M-18 0H18M-11 7H11M-4 14H4',
};
const GATES = { and: (v) => v.every(Boolean), nand: (v) => !v.every(Boolean), or: (v) => v.some(Boolean), nor: (v) => !v.some(Boolean), xor: (v) => v.filter(Boolean).length % 2 === 1, xnor: (v) => v.filter(Boolean).length % 2 === 0, not: (v) => !v[0] };
const ELECTRIC = ['battery', 'resistor', 'capacitor', 'coil', 'lightbulb', 'switch', 'diode', 'ground'], PLAIN = ['in', 'out', 'box', 'circle', 'text'];
export const PARTS_OF = [...PLAIN, ...Object.keys(GATES), ...ELECTRIC, ...Object.keys(ICONS).filter((k) => !ELECTRIC.includes(k) && !PLAIN.includes(k))];
export const LINES = ['line', 'dash', 'arrow', 'curve', 'area'];
const isGate = (p) => Object.hasOwn(GATES, p.is), isElectric = (p) => ELECTRIC.includes(p.is), long = (s, size = 16) => s.length * size * .56 / U;   // the same guess on the server and on the page

/* ---------- where things are ---------- */
// Adds the size, the pins and the room every part takes.
const plans = new WeakMap();
export function plan(drawing) {
  if (plans.has(drawing)) return plans.get(drawing);
  const at = new Map(), bad = (m) => { throw new Error(m); };
  for (const p of drawing.parts) {
    const rows = p.text ? p.text.split('\n').length : 0, q = { ...p, ins: [], outs: [] };
    if (isGate(p)) { q.w = 8; q.h = 7; } else if (p.is === 'in' || p.is === 'out') q.w = q.h = 4; else if (isElectric(p)) { q.up = p.h > p.w; q.w = q.up ? 4 : 8; q.h = q.up ? 8 : 4; if (p.is === 'ground') q.w = q.h = 4; }
    else if (p.is === 'text') { q.w = Math.ceil(Math.max(...p.text.split('\n').map((l) => long(l)))) + 1; q.h = rows * 3; } else if (p.is === 'box' || p.is === 'circle') { q.w = Math.max(p.w || 12, p.is === 'circle' ? 3 : 5); q.h = p.is === 'circle' ? q.w : Math.max(p.h || 8, 4); } else q.w = q.h = Math.min(30, Math.max(6, p.w || 9));
    at.set(p.id, q);
  }
  const ends = drawing.wires.map((w) => { const [a, pa = ''] = w.from.split('.'), [b, pb = ''] = w.to.split('.'); return { w, a: at.get(a), pa, b: at.get(b), pb }; });
  const pins = (list, e, name, other) => { const key = name || (list === e.a?.outs || list === e.b?.outs ? 'out' : `${e.w.from}`); let p = list.find((x) => x.name === key); if (!p) list.push(p = { name: key, text: name, rank: other }); return p; };
  for (const e of ends) {
    // A wire that comes back from the right goes around the outside, so it takes the outer input.
    const rank = e.a.x - e.b.x > 1 ? (e.b.y < HIGH / 2 ? -1e3 + e.a.y : 1e3 + e.a.y) : e.a.y;
    if (isGate(e.b) || e.b.is === 'box' && e.pb) e.in = pins(e.b.ins, e, isGate(e.b) ? '' : e.pb, rank);
    if (e.a.is === 'box' && e.pa) e.out = pins(e.a.outs, e, e.pa, e.b.y);
  }
  for (const p of at.values()) {
    if (p.is === 'box') { const n = Math.max(p.ins.length, p.outs.length); p.h = Math.max(p.h, n * 4 + 1); p.w = Math.max(p.w, Math.ceil(Math.max(0, ...p.ins.map((x) => long(x.text, 13))) + Math.max(0, ...p.outs.map((x) => long(x.text, 13))) + (p.text && n ? long(p.text) + 3 : 2))); }
    if (p.ins.length > 4 && isGate(p)) bad(`gate "${p.id}" has ${p.ins.length} inputs, at most 4`); if (p.is === 'not' && p.ins.length > 1) bad(`the not gate "${p.id}" has more than one input`);
    if (isGate(p) && !p.ins.length) bad(`gate "${p.id}" has no input`);
    for (const list of [p.ins, p.outs]) { if (isGate(p)) list.sort((a, b) => a.rank - b.rank); const n = list.length, gap = p.is === 'box' ? 4 : n < 3 ? 4 : 2; list.forEach((x, i) => { x.dy = Math.round((i - (n - 1) / 2) * gap); }); }
    // `room` is the part with its words.
    const w = long(p.text || ''), e = isElectric(p) && p.text, below = !isGate(p) && !PLAIN.includes(p.is) && !e && p.text ? 3.2 : 0;   // electric parts have their words above, or on the right when they stand
    p.room = [p.x - p.w / 2 - (p.is === 'in' ? w + 1 : below ? Math.max(0, (w - p.w) / 2) : 0), p.y - p.h / 2 - (e && !p.up ? 2.4 : 0), p.x + p.w / 2 + (p.is === 'out' || e && p.up ? w + 1 : below ? Math.max(0, (w - p.w) / 2) : 0), p.y + p.h / 2 + below];
  }
  const all = [...at.values()]; for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { const [a, b, c, d] = all[i].room, [e, f, g, h] = all[j].room; if ((all[i].is !== 'circle' && all[j].is !== 'circle' && all[i].is !== 'text' && all[j].is !== 'text' || all[i].is === all[j].is && all[i].is === 'text') && Math.min(c, g) - Math.max(a, e) > 1 && Math.min(d, h) - Math.max(b, f) > 1) bad(`"${all[i].id}" and "${all[j].id}" lie on each other. Put them further apart`); }
  const done = { at, wires: ways(at, ends) }; plans.set(drawing, done); return done;
}

/* ---------- the way of every wire ---------- */
// Where a wire leaves a part, and in which direction.
function pin(p, e, start) {
  const o = start ? e.b : e.a, dx = o.x - p.x, dy = o.y - p.y, name = start ? e.pa : e.pb;
  if (isGate(p)) return start ? [p.x + 4, p.y, 1, 0] : [p.x - 4, p.y + e.in.dy, -1, 0];
  if (p.is === 'in') return [p.x + 2, p.y, 1, 0]; if (p.is === 'out') return [p.x - 2, p.y, -1, 0];
  if (p.is === 'ground') return [p.x, p.y - 2, 0, -1];
  if (isElectric(p)) { const s = name === 'b' || (!name && (p.up ? dy : dx) > 0) ? 1 : -1; return p.up ? [p.x, p.y + 4 * s, 0, s] : [p.x + 4 * s, p.y, s, 0]; }
  if (e.out && start) return [p.x + Math.ceil(p.w / 2), p.y + e.out.dy, 1, 0]; if (e.in && !start) return [p.x - Math.ceil(p.w / 2), p.y + e.in.dy, -1, 0];
  const [l, t, r, b] = p.room; return Math.abs(dx) * (p.h + 6) >= Math.abs(dy) * (p.w + 2) ? (dx > 0 ? [Math.ceil(p.x + p.w / 2), p.y, 1, 0] : [Math.floor(p.x - p.w / 2), p.y, -1, 0]) : dy > 0 ? [p.x, Math.ceil(b), 0, 1] : [p.x, Math.floor(t), 0, -1];
}
const X0 = -14, Y0 = -14, NX = 130, NY = 90, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function ways(at, ends) {
  const wall = new Uint8Array(NX * NY), cell = (x, y) => (y - Y0) * NX + x - X0, busy = new Map();   // busy: cell -> Map(net -> 1 flat, 2 upright, 3 a corner)
  const near = (v) => Math.round(v);
  for (const p of at.values()) if (p.is !== 'text' && p.is !== 'circle') { const [l, t, r, b] = p.room; for (let y = near(t) - 1; y <= near(b) + 1; y++) for (let x = near(l) - 1; x <= near(r) + 1; x++) if (x > X0 && y > Y0 && x < X0 + NX && y < Y0 + NY) wall[cell(x, y)] = 1; }
  const jobs = ends.map((e) => { const a = pin(e.a, e, true), b = pin(e.b, e, false); return { e, net: e.w.from, a: a.map(near), b: b.map(near), far: Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) }; }).sort((p, q) => p.far - q.far);
  const keep = new Map(); for (const j of jobs) for (const [x, y, dx, dy] of [j.a, j.b]) for (let k = 0; k < 3; k++) keep.set(cell(x + dx * k, y + dy * k), j.net);
  const mark = (j, on) => { for (let i = 1; i < j.points.length; i++) { const [x1, y1] = j.points[i - 1], [x2, y2] = j.points[i], sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1), n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)); for (let k = 0; k <= n; k++) { const c = cell(x1 + sx * k, y1 + sy * k), m = busy.get(c) ?? new Map(), key = `${j.net}|${j.e.w.id}`; if (on) m.set(key, (m.get(key) ?? 0) | (k === 0 || k === n ? 3 : sx ? 1 : 2)); else m.delete(key); busy.set(c, m); } } };
  const route = (j) => {
    const s = [j.a[0] + 2 * j.a[2], j.a[1] + 2 * j.a[3]], g = [j.b[0] + 2 * j.b[2], j.b[1] + 2 * j.b[3]], d0 = DIRS.findIndex(([x, y]) => x === j.a[2] && y === j.a[3]), dEnd = DIRS.findIndex(([x, y]) => x === -j.b[2] && y === -j.b[3]);
    const best = new Float64Array(NX * NY * 4).fill(1e9), from = new Int32Array(NX * NY * 4).fill(-1), heap = [], push = (f, i) => { let k = heap.push([f, i]) - 1; while (k) { const up = (k - 1) >> 1; if (heap[up][0] <= heap[k][0]) break; [heap[up], heap[k]] = [heap[k], heap[up]]; k = up; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const goal = cell(...g), begin = cell(...s) * 4 + d0; best[begin] = 0; push(0, begin); let end = -1;
    while (heap.length) {
      const [f, i] = pop(), c = i >> 2, d = i & 3, x = c % NX + X0, y = Math.floor(c / NX) + Y0; if (c === goal) { end = i; break; } if (f > best[i] + (Math.abs(x - g[0]) + Math.abs(y - g[1])) * .25 + 1e-6) continue;
      for (let t = 0; t < 4; t++) {
        if ((t + 2) % 4 === d) continue; const nx = x + DIRS[t][0], ny = y + DIRS[t][1]; if (nx <= X0 || ny <= Y0 || nx >= X0 + NX - 1 || ny >= Y0 + NY - 1) continue; const n = cell(nx, ny); if (wall[n] && n !== goal && n !== begin >> 2) continue;
        let cost = 1 + (t !== d ? 6 : 0); const flat = t % 2 === 0 ? 1 : 2; let own = false;
        for (const [key, how] of busy.get(n) ?? []) { if (key.startsWith(`${j.net}|`)) own = true; else cost += how & flat ? 60 : 5; }
        if (own) cost = Math.min(cost, .3 + (t !== d ? 3 : 0)); else for (const [ox, oy] of flat === 1 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]) for (const [key, how] of busy.get(cell(nx + ox, ny + oy)) ?? []) if (how & flat && !key.startsWith(`${j.net}|`)) cost += 3;
        if (keep.has(n) && keep.get(n) !== j.net) cost += 30; if (n === goal && t !== dEnd) cost += (t + 2) % 4 === dEnd ? 1e4 : 3;
        const k = n * 4 + t; if (best[i] + cost < best[k]) { best[k] = best[i] + cost; from[k] = i; push(best[k] + (Math.abs(nx - g[0]) + Math.abs(ny - g[1])) * .25, k); }
      }
    }
    if (end < 0) throw new Error(`there is no room for the wire from "${j.e.w.from}" to "${j.e.w.to}"`);
    const way = []; for (let i = end; i >= 0; i = from[i]) { const c = i >> 2; way.unshift([c % NX + X0, Math.floor(c / NX) + Y0]); }
    const all = [[j.a[0], j.a[1]], ...way, [j.b[0], j.b[1]]]; j.points = all.filter((p, i) => !i || i === all.length - 1 || (Math.sign(p[0] - all[i - 1][0]) !== Math.sign(all[i + 1][0] - p[0]) || Math.sign(p[1] - all[i - 1][1]) !== Math.sign(all[i + 1][1] - p[1])));
  };
  for (const j of jobs) { route(j); mark(j, true); }
  for (let k = 0; k < 2; k++) for (const j of jobs) { mark(j, false); route(j); mark(j, true); }   // once more, now that the others have their place
  // A dot where one wire splits. Lines that only cross have none.
  const dots = new Map(); for (const net of new Set(jobs.map((j) => j.net))) {
    const arms = new Map(); for (const j of jobs) if (j.net === net) for (let i = 1; i < j.points.length; i++) { let [x, y] = j.points[i - 1]; const [x2, y2] = j.points[i], sx = Math.sign(x2 - x), sy = Math.sign(y2 - y); while (x !== x2 || y !== y2) { const a = `${x},${y}`, b = `${x + sx},${y + sy}`; for (const [p, q] of [[a, b], [b, a]]) arms.set(p, (arms.get(p) ?? new Set()).add(q)); x += sx; y += sy; } }
    dots.set(net, [...arms].filter(([, s]) => s.size > 2).map(([k]) => k.split(',').map(Number)));
  }
  return { list: new Map(jobs.map((j) => [j.e.w.id, j])), dots };
}

/* ---------- what every gate gives ---------- */
// All gates look at the same moment, like real ones that need a little time each. Returns false when the circuit never comes to rest.
function settle(drawing, values, held = {}) {
  const gates = drawing.parts.filter((p) => isGate(p) && !Object.hasOwn(held, p.id)), into = new Map(gates.map((g) => [g.id, [...new Set(drawing.wires.filter((w) => w.to.split('.')[0] === g.id).map((w) => w.from))]])), give = (g) => +GATES[g.is](into.get(g.id).map((s) => values[s] ?? 0));
  for (let k = 0; k < 60; k++) { const next = gates.map((g) => [g.id, give(g)]); if (next.every(([id, v]) => values[id] === v)) return true; for (const [id, v] of next) values[id] = v; }
  for (let k = 0; k < 60; k++) { let still = true; for (const g of gates) { const v = give(g); if (values[g.id] !== v) { values[g.id] = v; still = false; } } if (still) return true; }
  return false;
}
// Fills in the values of every step, and stops when a step says something that the circuit does not do.
export function work(drawing, figures) {
  const gates = new Set(drawing.parts.filter(isGate).map((p) => p.id)), feeds = Object.fromEntries(drawing.wires.filter((w) => drawing.parts.find((p) => p.id === w.to)?.is === 'out').map((w) => [w.to, w.from])), now = {}; let first = true;
  for (const { f, at } of figures) {
    const said = Object.fromEntries(f.values.map((v) => [v.id, v.value])), claims = {}; for (const [id, v] of Object.entries(said)) { if (gates.has(feeds[id] ?? id)) claims[feeds[id] ?? id] = v; else now[id] = v; }
    if (first && gates.size) { Object.assign(now, claims); settle(drawing, now, claims); } first = false;   // a circuit that remembers starts with what the first step says
    if (gates.size) {
      if (!settle(drawing, now)) throw new Error(`${at}: with these inputs the circuit never comes to rest. Change the inputs or the wires`);
      const wrong = Object.entries(claims).filter(([id, v]) => now[id] !== v); if (wrong.length) throw new Error(`${at}: the circuit really gives ${wrong.map(([id]) => `${id}=${now[id]}`).join(', ')}, but the step says ${wrong.map(([id, v]) => `${id}=${v}`).join(', ')}. The inputs are ${drawing.parts.filter((p) => p.is === 'in').map((p) => `${p.id}=${now[p.id] ?? 0}`).join(', ')}. Correct the wires, the values and the words`);
    }
    for (const [id, from] of Object.entries(feeds)) now[id] = now[from] ?? now[id] ?? 0;
    f.values = Object.entries(now).map(([id, value]) => ({ id, value }));
  }
}

/* ---------- checking what a model sent ---------- */
export function checkDrawing(d, { bad, text, many }) {
  const num = (v, what, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : bad(`${what} must be a number`)), ids = new Set(), own = (v, what) => { const id = text(v, what, 40); if (/[.]/.test(id)) bad(`${what} "${id}" may not have a dot`); if (ids.has(id)) bad(`the drawing has two things with the id "${id}"`); ids.add(id); return id; };
  const point = (p, what) => (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? [Math.min(WIDE + 8, Math.max(-8, p[0])), Math.min(HIGH + 8, Math.max(-8, p[1]))] : bad(`${what}: a point is [x, y]`));
  const parts = many(d.parts ?? [], 'drawing parts', 0, 36).map((p) => { const id = own(p.id, 'part id'); if (!PARTS_OF.includes(p.is)) bad(`part "${id}" is "${p.is}", which is not a known part`); return { id, is: p.is, x: num(p.x, `x of "${id}"`, 0, WIDE), y: num(p.y, `y of "${id}"`, 0, HIGH), w: num(p.w ?? 0, `w of "${id}"`, 0, WIDE), h: num(p.h ?? 0, `h of "${id}"`, 0, HIGH), text: text(p.text ?? '', `text of "${id}"`, 40, p.is !== 'text') }; });
  const known = new Map(parts.map((p) => [p.id, p])), end = (v, what) => { const s = text(v, what, 60), [id, name] = s.split('.'), p = known.get(id); if (!p) bad(`${what} "${s}" is no part of the drawing`); if (p.is === 'text') bad(`${what}: a wire cannot end at the text "${id}"`); return p.is === 'box' || isElectric(p) ? (name ? `${id}.${name}` : id) : id; };
  const wires = many(d.wires ?? [], 'drawing wires', 0, 48).map((w) => ({ id: own(w.id, 'wire id'), from: end(w.from, 'wire from'), to: end(w.to, 'wire to'), text: text(w.text ?? '', 'wire text', 24, true) }));
  for (const w of wires) { const [a, b] = [w.from, w.to].map((s) => known.get(s.split('.')[0])); if (a.is === 'out') bad(`wire "${w.id}" starts at the output "${w.from}"`); if (b.is === 'in') bad(`wire "${w.id}" ends at the input "${w.to}"`); }
  const lines = many(d.lines ?? [], 'drawing lines', 0, 40).map((l) => ({ id: own(l.id, 'line id'), is: LINES.includes(l.is) ? l.is : bad(`line "${l.id}" must be one of ${LINES.join(', ')}`), points: many(l.points, `points of "${l.id}"`, 2, 24).map((p) => point(p, `line "${l.id}"`)), text: text(l.text ?? '', 'line text', 40, true) }));
  if (!parts.length && !lines.length) bad('the drawing is empty');
  const out = { parts, wires, lines }; plan(out); return out;
}
export function checkState(f, drawing, at, { bad, text, many, point }) {
  if (!drawing) bad(`${at} uses "drawing", but the answer has no drawing`);
  const all = new Map([...drawing.parts, ...drawing.wires, ...drawing.lines].map((p) => [p.id, p])), wired = new Set(drawing.wires.flatMap((w) => [w.from, w.to].map((s) => s.split('.')[0]))), ids = (list) => [...new Set(list ?? [])].filter((id) => all.has(id)), known = (id, what) => (all.has(id) ? id : bad(`${at} ${what}: "${id}" is not in the drawing`));
  const hide = ids(f.hide), off = ids(f.off);
  return { kind: 'drawing', hide, off, marks: ids(f.marks).filter((id) => !off.includes(id) && !hide.includes(id)),
    values: many(f.values ?? [], `${at} values`, 0, 80).map((v) => ({ id: /\./.test(v.id) && all.has(v.id.split('.')[0]) ? v.id : known(v.id, 'values'), value: v.value ? 1 : 0 })),
    texts: many(f.texts ?? [], `${at} texts`, 0, 12).map((t) => ({ id: known(t.id, 'texts'), text: text(t.text, `${at} text`, 40, true) })),
    places: many(f.places ?? [], `${at} places`, 0, 12).map((p) => ({ id: known(p.id, 'places'), x: Math.min(WIDE, Math.max(0, +p.x || 0)), y: Math.min(HIGH, Math.max(0, +p.y || 0)) })).filter((p) => !wired.has(p.id)),
    bends: many(f.bends ?? [], `${at} bends`, 0, 8).map((b) => ({ id: known(b.id, 'bends'), points: many(b.points, `${at} bends`, 2, 24).map((p) => (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? p : bad(`${at}: a point is [x, y]`))) })),
    moves: many(f.moves ?? [], `${at} moves`, 0, 6).map((m) => ({ along: all.get(known(m.along, 'moves')).points || drawing.wires.some((w) => w.id === m.along) ? m.along : bad(`${at} moves: "${m.along}" is not a wire or a line`), icon: Object.hasOwn(ICONS, m.icon) ? m.icon : 'text', label: text(m.label ?? '', `${at} move label`, 16, true) })) };
}

/* ---------- one step as flat parts ---------- */
// A soft curve through the points, always with the same number of places, so one curve can turn into another.
function soft(points, n = 36) {
  const q = [points[0], ...points, points.at(-1)], out = [], m = points.length - 1;
  for (let i = 0; i <= n; i++) { const s = Math.min(m - 1e-9, i / n * m), k = Math.floor(s), t = s - k, [a, b, c, d] = q.slice(k, k + 4); out.push([0, 1].map((x) => .5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3))); }
  return out;
}
export function drawn(f, { wrap, wide }) {
  const { at, wires } = plan(f.plan), val = Object.fromEntries(f.values.map((v) => [v.id, v.value])), gates = f.plan.parts.some(isGate), words = Object.fromEntries(f.texts.map((t) => [t.id, t.text])), place = Object.fromEntries(f.places.map((p) => [p.id, p])), hide = new Set(f.hide), off = new Set(f.off), marks = new Set(f.marks), out = [], going = [];
  const px = ([x, y]) => [x * U, y * U], add = (id, list) => { for (const p of list) out.push(off.has(id) ? { ...p, o: .32 } : p); }, say = (k, t, x, y, look = '', size = 16) => ({ t: 'text', k, lines: Array.isArray(t) ? t : [t], x: x * U, y: y * U, look, size });
  const gone = (end) => hide.has(end.split('.')[0]), trip = {};
  for (const l of f.plan.lines) {
    const raw = f.bends.find((b) => b.id === l.id)?.points ?? l.points, pts = (l.is === 'curve' || l.is === 'area' ? soft(l.is === 'area' ? [...raw, raw[0]] : raw) : raw).map(px); trip[l.id] = pts; if (hide.has(l.id)) continue;
    const t = words[l.id] ?? l.text, half = pts[Math.floor(pts.length / 2)], [a, b] = pts.length % 2 ? [half, half] : [pts[pts.length / 2 - 1], half], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, steep = Math.abs(pts.at(-1)[1] - pts[0][1]) > Math.abs(pts.at(-1)[0] - pts[0][0]);
    add(l.id, [...(marks.has(l.id) && l.is !== 'area' ? [{ t: 'glow', k: `y${l.id}`, points: pts }] : []), { t: { line: 'line', curve: 'line', dash: 'thin', area: 'area', arrow: 'wire' }[l.is], k: `n${l.id}`, points: pts, ...(l.is === 'arrow' && { head: true }), ...(l.is === 'area' && { look: marks.has(l.id) ? 'mark' : 'wash' }) }, ...(t ? [{ t: 'text', k: `t${l.id}`, lines: [t], x: l.is === 'area' ? pts.reduce((s, p) => s + p[0], 0) / pts.length : mx + (steep ? wide(t, 15) / 2 + 9 : 0), y: l.is === 'area' ? pts.reduce((s, p) => s + p[1], 0) / pts.length : my - (steep ? 0 : 13), look: 'small', size: 15 }] : [])]);
  }
  // First the wires near the inputs, so you see how a 1 runs through the circuit.
  const depth = new Map(), deep = (id, seen = new Set()) => { if (depth.has(id)) return depth.get(id); if (seen.has(id)) return 0; seen.add(id); const d = Math.max(-1, ...f.plan.wires.filter((w) => w.to.split('.')[0] === id).map((w) => deep(w.from.split('.')[0], seen))) + 1; depth.set(id, d); return d; };
  const wired = f.plan.wires.filter((w) => { trip[w.id] = wires.list.get(w.id).points.map(px); return !hide.has(w.id) && !gone(w.from) && !gone(w.to); }).sort((a, b) => deep(a.from.split('.')[0]) - deep(b.from.split('.')[0]));
  for (const w of wired) {
    const j = wires.list.get(w.id), b = j.e.b, pts = j.points.map(px), on = val[w.id] ?? val[w.from] ?? (gates ? 0 : undefined), into = isGate(b) ? [[j.b[0] + (b.is === 'not' ? .2 : 1), j.b[1]]].map(px) : [];
    add(w.id, [...(on || marks.has(w.id) ? [{ t: 'glow', k: `y${w.id}`, points: [...pts, ...into] }] : []), { t: 'wire', k: `n${w.id}`, points: [...pts, ...into], head: !isGate(b) && b.is !== 'out' && !isElectric(b) && !isElectric(j.e.a) }]);
    const t = words[w.id] ?? w.text; if (t) { let best = [0, 0, 0]; for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], len = Math.abs(x2 - x1) * 1.6 + Math.abs(y2 - y1); if (len > best[0]) best = [len, (x1 + x2) / 2 + (x1 === x2 ? wide(t, 14) / 2 + 8 : 0), (y1 + y2) / 2 - (x1 === x2 ? 0 : 12)]; } add(w.id, [{ t: 'text', k: `t${w.id}`, lines: [t], x: best[1], y: best[2], look: 'small', size: 14 }]); }
  }
  for (const [net, dots] of wires.dots) if (wired.some((w) => w.from === net)) dots.forEach(([x, y], i) => out.push({ t: 'spot', k: `d${net}${i}`, x: x * U, y: y * U, r: 4.2 }));
  for (const q of at.values()) {
    if (hide.has(q.id)) continue; const p = { ...q, ...place[q.id] }, t = words[p.id] ?? p.text, v = val[p.id], on = marks.has(p.id), x = p.x * U, y = p.y * U, w = p.w * U, h = p.h * U;
    const smear = (r) => (on ? [{ t: 'smear', k: `y${p.id}`, x, y, r }] : []);
    if (isGate(p) && off.has(p.id)) out.push({ t: 'sign', k: `b${p.id}`, name: p.is, x, y, size: U / 10, look: 'blank' });
    if (isGate(p)) add(p.id, [...smear(h * .86), { t: 'sign', k: `n${p.id}`, name: p.is, x, y, size: U / 10 }, say(`t${p.id}`, t || p.is.toUpperCase(), p.x - (p.is === 'not' ? 1.2 : .7), p.y, 'small flat', p.is === 'not' ? 10 : 12.5), ...(v === undefined ? [] : [say(`v${p.id}`, String(v), p.x + 5.2, p.y + (wired.some((w) => w.from === p.id && wires.list.get(w.id).points.some(([a, b], i, all) => i && a === all[i - 1][0] && a - p.x < 8 && b < all[i - 1][1])) ? 1.8 : -1.6), 'bold', 15)])]);
    else if (p.is === 'in' || p.is === 'out') add(p.id, [...smear(26), { t: 'round', k: `n${p.id}`, x, y, r: 2 * U, look: v ? 'mark' : 'fill' }, ...(v === undefined ? [] : [say(`v${p.id}`, String(v), p.x, p.y, v ? 'on' : '', 16)]), ...(t ? [{ ...say(`t${p.id}`, t, 0, p.y, 'left bold', 16), x: p.is === 'in' ? x - 2 * U - 7 - wide(t, 16, undefined, 600) : x + 2 * U + 7 }] : [])]);
    else if (isElectric(p)) add(p.id, [...(on || (v && p.is === 'lightbulb') ? [{ t: 'smear', k: `y${p.id}`, x, y, r: 25 }] : []), { t: 'sign', k: `n${p.id}`, name: p.is === 'switch' ? (v ? 'closed' : 'open') : p.is === 'lightbulb' ? 'bulb2' : p.is, x, y, size: U / 10, ...(p.up && p.is !== 'ground' && { turn: [90, x, y] }) }, ...(t ? [p.up ? { ...say(`t${p.id}`, t, 0, p.y, 'left bold', 15), x: x + 24 } : say(`t${p.id}`, t, p.x, p.y - 3.6, 'bold', 15)] : [])]);
    else if (p.is === 'text') add(p.id, [...(on ? [{ t: 'band', k: `y${p.id}`, x: x - wide(t, 17, undefined, 600) / 2 - 7, y: y - h / 2, w: wide(t, 17, undefined, 600) + 14, h }] : []), say(`t${p.id}`, t.split('\n'), p.x, p.y, 'bold', 17)]);
    else if (p.is === 'box') { const lines = t ? wrap(t, w - 12 - (p.ins.length ? 30 : 0) - (p.outs.length ? 30 : 0)) : []; add(p.id, [{ t: 'box', k: `n${p.id}`, x: x - w / 2, y: y - h / 2, w, h, look: on ? 'mark' : 'fill' }, ...(lines.length ? [say(`t${p.id}`, lines, p.x, p.y, on ? 'on' : '', 16)] : []), ...p.ins.map((i) => ({ ...say(`p${p.id}${i.name}`, i.text, 0, p.y + i.dy, on ? 'left small on' : 'left small', 13), x: x - w / 2 + 6 })), ...p.outs.map((i) => ({ ...say(`p${p.id}${i.name}`, i.text, 0, p.y + i.dy, on ? 'left small on' : 'left small', 13), x: x + w / 2 - 6 - wide(i.text, 13) }))]); }
    else if (p.is === 'circle') add(p.id, [{ t: 'round', k: `n${p.id}`, x, y, r: w / 2, look: on ? 'mark' : 'fill' }, ...(t ? [say(`t${p.id}`, wrap(t, w * .85, 15), p.x, p.y, on ? 'on' : '', 15)] : [])]);
    else add(p.id, [...(on || v ? [{ t: 'smear', k: `y${p.id}`, x, y, r: w * .62 }] : []), { t: 'icon', k: `n${p.id}`, x, y, size: w, name: p.is }, ...(t ? [say(`t${p.id}`, t, p.x, p.y + p.h / 2 + 1.8, '', 15)] : [])]);
  }
  for (const m of f.moves) if (!hide.has(m.along)) going.push({ t: 'move', k: `m${m.along}`, points: trip[m.along], icon: m.icon, label: m.icon === 'text' ? m.label : '' });
  return [...out, ...going];
}
export const inWords = (f) => { const val = Object.fromEntries(f.values.map((v) => [v.id, v.value])), text = Object.fromEntries(f.texts.map((t) => [t.id, t.text])); return f.plan.parts.filter((p) => !f.hide.includes(p.id)).map((p) => `${(text[p.id] ?? p.text) || p.id}${isGate(p) ? ` (${p.is} gate)` : ''}${val[p.id] === undefined ? '' : ` is ${val[p.id]}`}`).join(', '); };
