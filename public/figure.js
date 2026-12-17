// The napkin drawing language. A model (or you) says what things are and how they connect; this file decides where they go.
// Used by the page to draw, and by the server to check what a model sent.
import { ICONS } from './icons.js';
import { LINES, PARTS_OF, SYMBOLS, checkDrawing, checkState, drawn, inWords, work } from './diagram.js';

/* ---------- the shape of an explanation ---------- */
const str = { type: 'string' }, list = (items) => ({ type: 'array', items }), obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const node = obj({ id: str, label: str }), edge = obj({ from: str, to: str, label: str });
const kind = (name, properties) => obj({ kind: { type: 'string', enum: [name] }, ...properties });
// Who can explain something, and the company that then gets the question.
export const WHO = { claude: ['Claude', 'Anthropic'], astra: ['Astra', 'OpenAI'], gemini: ['Gemini', 'Google'] };
const int = { type: 'integer' };
const ARRAY = kind('array', { cells: list(str), marks: list(int), pointers: list(obj({ name: str, at: int })), heap: { type: 'boolean' } }),
  TABLE = kind('table', { head: list(str), rows: list(list(str)), marks: list(int) }),
  BOXES = kind('boxes', { groups: list(obj({ title: str, lines: list(str) })) }), NONE = { type: 'null' },
  SIGNALS = kind('signals', { rows: list(obj({ name: str, levels: str })), now: int }), num = { type: 'number' }, path = list(list(num));
export const SCHEMA = obj({
  title: str, idea: str, like: str, code: list(obj({ n: int, text: str })),
  drawing: { anyOf: [NONE, obj({ parts: list(obj({ id: str, is: { type: 'string', enum: PARTS_OF }, x: num, y: num, w: num, h: num, text: str })), wires: list(obj({ id: str, from: str, to: str, text: str })), lines: list(obj({ id: str, is: { type: 'string', enum: LINES }, points: path, text: str })) })] },
  steps: list(obj({ say: str, more: str, line: int, vars: list(obj({ name: str, value: str })), out: str, figure: { anyOf: [
    NONE, ARRAY, TABLE, BOXES,
    kind('scene', { things: list(obj({ id: str, icon: { type: 'string', enum: [...Object.keys(ICONS), 'text'] }, label: str, col: int, row: int })), links: list(edge), moves: list(obj({ from: str, to: str, icon: { type: 'string', enum: [...Object.keys(ICONS), 'text'] }, label: str })), marks: list(str), off: list(str) }),
    SIGNALS,
    kind('drawing', { hide: list(str), values: list(obj({ id: str, value: int })), marks: list(str), off: list(str), texts: list(obj({ id: str, text: str })), places: list(obj({ id: str, x: num, y: num })), bends: list(obj({ id: str, points: path })), moves: list(obj({ along: str, icon: { type: 'string', enum: [...Object.keys(ICONS), 'text'] }, label: str })) }),
    kind('chart', { line: { type: 'boolean' }, unit: str, points: list(obj({ label: str, value: { type: 'number' } })), marks: list(str) }),
    kind('tree', { nodes: list(node), edges: list(edge), marks: list(str) }),
    kind('graph', { nodes: list(node), edges: list(edge), directed: { type: 'boolean' }, marks: list(str) }),
    kind('flow', { nodes: list(node), edges: list(edge), direction: { type: 'string', enum: ['right', 'down'] }, marks: list(str) }),
    kind('sequence', { actors: list(str), messages: list(edge) }),
  ] }, also: { anyOf: [NONE, ARRAY, TABLE, BOXES, SIGNALS] }, guess: { anyOf: [NONE, obj({ ask: str, right: str, wrong: str })] } })),
  read: list(obj({ head: str, text: str })), words: list(obj({ word: str, means: str })), exact: str, question: str, answer: str, next: list(str), follow: { type: 'boolean' },
});

// Some models draw doors and boxes when they are asked for a circuit, so these questions get their own form. "Maximum XOR" or "travel around the circuit" is a coding problem and needs its code.
const GATES = /flip.?flops?\b|\b(sr|jk|d|t|s-r|gated|nand|nor) latch|logic (gate|circuit)|\b(nand|nor|xor|xnor|and|or|not) gates?\b|\b(half|full)[ -](adder|subtractor)|\b(de)?multiplexer|shift register/i;
const ELECTRIC = /\b(series|parallel|resistors?|capacitors?|battery|bulbs?|voltage|current|electric(al|ity)?|logic|rc|rlc|rectifier|transistor)\b/i;
const CODING = /\n[\s\S]*\n|leetcode|\b(array|integers?|nums|string|linked list|graph|return|solve|algorithm|python|java|c\+\+|dsa)\b|[{};]|\(\w*\)/i;
export const aboutCircuit = (ask) => !CODING.test(ask) && (GATES.test(ask) || /\bcircuits?\b/i.test(ask) && ELECTRIC.test(ask));
// The same form for a question about a circuit: the sheet must be filled, and a step shows the circuit, a comparison or a table, never nothing.
const only = (s, kinds) => ({ anyOf: s.anyOf.filter((x) => kinds.includes(x.properties?.kind?.const ?? x.properties?.kind?.enum?.[0])) });
export const CIRCUIT_SCHEMA = structuredClone(SCHEMA);
CIRCUIT_SCHEMA.properties.drawing = CIRCUIT_SCHEMA.properties.drawing.anyOf[1];
{ const s = CIRCUIT_SCHEMA.properties.steps.items.properties; s.figure = only(s.figure, ['scene', 'drawing', 'table']); }

// Returns a clean copy, or throws an error that says exactly what to fix (the model gets that text for its second try).
export function check(data) {
  const bad = (m) => { throw new Error(m); };
  const text = (v, what, max, empty) => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : bad(`${what} must be text`); if (!s && !empty) bad(`${what} is empty`); if (s.length > max) bad(`${what} is longer than ${max} characters: "${s.slice(0, 40)}"`); return s; };
  const many = (v, what, min, max) => (Array.isArray(v) && v.length >= min && v.length <= max ? v : bad(`${what} needs ${min} to ${max} items, it has ${Array.isArray(v) ? v.length : 'none'}`));
  if (!data || typeof data !== 'object') bad('This is not a napkin');
  const own = (v, list, what) => (list.has(v) ? v : bad(`${what} "${v}" is not one of: ${[...list].join(', ')}`));
  const code = many(data.code ?? [], 'code', 0, 30).map((l, i) => ({ n: i + 1, text: typeof l?.text !== 'string' || l.text.length > 76 ? bad(`code line ${i + 1} is longer than 76 characters`) : l.text.replace(/\t/g, '  ').replace(/[\r\n]/g, ' ').trimEnd() }));
  const tools = { bad, text, many }, drawing = data.drawing ? checkDrawing(data.drawing, tools) : null;
  const picture = (f, at) => {
    const out = { kind: f.kind };
    if (f.kind === 'drawing') return checkState(f, drawing, at, tools);
    if (f.kind === 'scene') {
      const cells = new Set(), ids = new Set();
      out.things = many(f.things, `${at} things`, 1, 10).map((t) => {
        const id = text(t.id, `${at} thing id`, 40), col = Math.min(5, Math.max(1, Math.round(Number(t.col) || 1))), row = Math.min(3, Math.max(1, Math.round(Number(t.row) || 1)));
        if (ids.has(id)) bad(`${at} has two things with the id "${id}"`); if (cells.has(`${col}/${row}`)) bad(`${at}: two things are in column ${col}, row ${row}. Give each its own place`); ids.add(id); cells.add(`${col}/${row}`);
        return { id, icon: Object.hasOwn(ICONS, t.icon) ? t.icon : 'text', label: text(t.label ?? '', `${at} label`, 48, Object.hasOwn(ICONS, t.icon)), col, row };
      });
      const line = (e) => ({ from: own(e.from, ids, `${at}: from`), to: own(e.to, ids, `${at}: to`), label: text(e.label ?? '', `${at} link label`, 34, true) });
      out.links = many(f.links ?? [], `${at} links`, 0, 12).map(line);
      out.moves = many(f.moves ?? [], `${at} moves`, 0, 4).map((m) => ({ ...line(m), icon: Object.hasOwn(ICONS, m.icon) ? m.icon : 'text' })).filter((m) => m.from !== m.to);
      out.off = (f.off ?? []).filter((m) => ids.has(m)); out.marks = (f.marks ?? []).filter((m) => ids.has(m) && !out.off.includes(m));
    } else if (f.kind === 'signals') {
      out.rows = many(f.rows, `${at} rows`, 1, 6).map((r) => ({ name: text(r.name, `${at} signal name`, 24), levels: /^[01x]{2,16}$/i.test(r.levels) ? r.levels.toLowerCase() : bad(`${at}: levels must be 2 to 16 of the signs 0, 1 and x, like "00110"`) }));
      if (new Set(out.rows.map((r) => r.levels.length)).size > 1) bad(`${at}: all signals need the same number of levels`);
      out.now = Number.isInteger(f.now) && f.now >= 0 && f.now < out.rows[0].levels.length ? f.now : out.rows[0].levels.length - 1;
    } else if (f.kind === 'table') {
      out.head = many(f.head, `${at} table head`, 2, 4).map((h) => text(h, `${at} head`, 34, true));
      out.rows = many(f.rows, `${at} table rows`, 1, 7).map((r) => many(r, `${at} table row`, out.head.length, out.head.length).map((c) => text(String(c), `${at} cell`, 90, true)));
      out.marks = (f.marks ?? []).filter((n) => Number.isInteger(n) && n >= 0 && n < out.rows.length);
    } else if (f.kind === 'chart') {
      out.line = f.line === true; out.unit = text(f.unit ?? '', `${at} unit`, 16, true);
      out.points = many(f.points, `${at} points`, 2, 10).map((q) => ({ label: text(q.label, `${at} point`, 20), value: Number.isFinite(q.value) && q.value >= 0 ? q.value : bad(`${at}: chart values must be 0 or more`) }));
      out.marks = (f.marks ?? []).filter((m) => out.points.some((q) => q.label === m));
    } else if (f.kind === 'array') {
      out.cells = many(f.cells, `${at} cells`, 1, 16).map((c) => text(String(c), `${at} cell`, 12, true));
      out.marks = (f.marks ?? []).filter((n) => Number.isInteger(n) && n >= 0 && n < out.cells.length);
      out.heap = f.heap === true;
      out.pointers = (f.pointers ?? []).slice(0, 5).filter((q) => Number.isInteger(q?.at) && q.at >= 0 && q.at < out.cells.length).map((q) => ({ name: text(q.name, `${at} pointer`, 16), at: q.at }));
    } else if (['tree', 'graph', 'flow'].includes(f.kind)) {
      out.nodes = many(f.nodes, `${at} nodes`, 1, 14).map((n) => ({ id: text(n.id, `${at} node id`, 40), label: text(n.label, `${at} label`, 34) }));
      const ids = new Set(out.nodes.map((n) => n.id)); if (ids.size !== out.nodes.length) bad(`${at} has two nodes with the same id`);
      out.edges = many(f.edges ?? [], `${at} edges`, 0, 20).map((e) => ({ from: ids.has(e.from) ? e.from : bad(`${at} edge starts at unknown node "${e.from}"`), to: ids.has(e.to) ? e.to : bad(`${at} edge ends at unknown node "${e.to}"`), label: text(e.label ?? '', `${at} edge label`, 22, true) }));
      out.marks = (f.marks ?? []).filter((m) => ids.has(m));
      if (f.kind === 'graph') out.directed = f.directed === true;
      if (f.kind === 'flow') out.direction = f.direction === 'down' ? 'down' : 'right';
      if (f.kind === 'tree') {
        const parents = new Set(out.edges.map((e) => e.to));
        if (parents.size !== out.edges.length) bad(`${at}: a tree node has two parents, use a graph`);
        if (out.edges.length !== out.nodes.length - 1) bad(`${at}: a tree needs exactly one root and no loops`);
        let walk = out.nodes.filter((n) => !parents.has(n.id)).map((n) => n.id), reached = 0; if (walk.length !== 1) bad(`${at}: a tree needs exactly one root`);
        while (walk.length) { reached += walk.length; walk = out.edges.filter((e) => walk.includes(e.from)).map((e) => e.to); }
        if (reached !== out.nodes.length) bad(`${at}: the tree has a loop`);
      }
    } else if (f.kind === 'boxes') {
      out.groups = many(f.groups, `${at} groups`, 1, 4).map((g) => ({ title: text(g.title, `${at} box title`, 28), lines: many(g.lines ?? [], `${at} box lines`, 0, 6).map((l) => text(l, `${at} box line`, 70)) }));
    } else if (f.kind === 'sequence') {
      out.actors = many(f.actors, `${at} actors`, 2, 5).map((a) => text(a, `${at} actor`, 18));
      out.messages = many(f.messages, `${at} messages`, 1, 9).map((m) => ({ from: out.actors.includes(m.from) ? m.from : bad(`${at} message from unknown actor "${m.from}"`), to: out.actors.includes(m.to) ? m.to : bad(`${at} message to unknown actor "${m.to}"`), label: text(m.label ?? '', `${at} message`, 40, true) }));
    } else bad(`${at} has an unknown kind "${f.kind}"`);
    return out;
  };
  const steps = many(data.steps, 'steps', 0, 30).map((s, i) => {
    const at = `step ${i + 1}`, f = s?.figure ?? s?.also ?? null, also = s?.figure && s.also;
    // What the program does in this step: the line that runs, the values after it, and what it printed.
    const run = code.length ? { line: code[s?.line - 1] ? s.line : 0, vars: many(s?.vars ?? [], `${at} vars`, 0, 7).map((v) => ({ name: text(v.name, `${at} variable`, 24), value: text(String(v.value), `${at} value`, 44, true) })), out: text(s?.out ?? '', `${at} out`, 90, true) } : {};
    if (s?.more) run.more = text(s.more, `${at} more`, 900, true);
    if (s?.guess) run.guess = { ask: text(s.guess.ask, `${at} guess`, 160), right: text(s.guess.right, `${at} guess`, 70), wrong: text(s.guess.wrong, `${at} guess`, 70) };
    if (!f) return { say: text(s?.say, `${at} say`, 360), ...run, figure: null };   // only words, or the last picture stays
    return { say: text(s.say, `${at} say`, 360), ...run, figure: picture(f, at), ...(also && { also: picture(also, `${at} also`) }) };
  });
  if (drawing) work(drawing, steps.flatMap((s, i) => (s.figure?.kind === 'drawing' ? [{ f: s.figure, at: `step ${i + 1}` }] : [])));
  // Who drew it, when, and what you asked. Added by the page, not by the model.
  const from = { ...(Object.hasOwn(WHO, data.by) && { by: data.by }), ...(data.asked && { asked: text(data.asked, 'asked', 2000) }), ...(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(data.on) && { on: data.on }), ...(data.follow === true && { follow: true }) };
  return { ...from, title: text(data.title, 'title', 80), idea: text(data.idea, 'idea', 420), like: text(data.like ?? '', 'like', 420, true), ...(code.length && { code }), ...(drawing && { drawing }), steps, read: many(data.read ?? [], 'read', 0, 10).map((r) => ({ head: text(r.head ?? '', 'read head', 80, true), text: text(r.text, 'read text', 1400) })), words: many(data.words ?? [], 'words', 0, 8).map((w) => ({ word: text(w.word, 'word', 44), means: text(w.means, 'means', 200) })), exact: text(data.exact ?? '', 'exact', 460, true), question: text(data.question ?? '', 'question', 280, true), answer: text(data.answer ?? '', 'answer', 400, true), next: many(data.next ?? [], 'next', 0, 4).map((x) => text(x, 'next', 120)) };
}

// A picture with everything it needs: the second picture below it, and the sheet that all steps share.
export const full = (n, s) => s.figure && { ...s.figure, also: s.also, ...(s.figure.kind === 'drawing' && { plan: n.drawing }) };
// Arrows that cross make a picture that nobody can read. Only for new answers: what is already in your notes stays as it is.
export function tidy(n) {
  if (n.steps.length && !n.code && !n.steps.some((s) => s.figure)) throw new Error('every "figure" is null, so there is nothing to see. Give each step its picture');
  n.steps.forEach((s, i) => {
    // The lines over time and the circuit tell the same moment.
    if (s.figure?.kind === 'drawing' && s.also?.kind === 'signals') for (const r of s.also.rows) {
      const p = n.drawing.parts.find((q) => ['in', 'out'].includes(q.is) && [q.id, q.text].some((x) => x.toLowerCase() === r.name.toLowerCase())), v = p && s.figure.values.find((x) => x.id === p.id)?.value;
      if (v !== undefined && r.levels[s.also.now] !== 'x' && +r.levels[s.also.now] !== v) throw new Error(`step ${i + 1}: in "also" the line ${r.name} is ${r.levels[s.also.now]} at "now", but in the drawing ${r.name} is ${v}. Correct "now", the levels or the inputs`);
    }
    if (!['graph', 'flow'].includes(s.figure?.kind)) return;
    const lines = parts(s.figure).filter((p) => p.t === 'arrow'), side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); let cross = 0;
    lines.forEach((p, j) => { for (const q of lines.slice(0, j)) { const a = [p.x1, p.y1], b = [p.x2, p.y2], c = [q.x1, q.y1], d = [q.x2, q.y2]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) cross++; } });
    if (cross) throw new Error(`step ${i + 1}: ${cross} pairs of arrows cross in this ${s.figure.kind}, so nobody can read it. Draw the real thing with "drawing", or leave out arrows`);
  });
  return n;
}

/* ---------- drawing ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let pen;
export function wide(text, size = 16, font = '"Shantell Sans"', weight = 500) {
  pen ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!pen) return text.length * size * .56;
  pen.font = `${weight} ${size}px ${font}`; return pen.measureText(text).width;
}
export function wrap(text, width, size = 16) {
  const out = []; let row = '';
  for (const w of text.split(' ')) { const next = row ? `${row} ${w}` : w; if (row && wide(next, size) > width) { out.push(row); row = w; } else row = next; }
  return [...out, row];
}
const n1 = (n) => Math.round(n * 10) / 10;
// Every figure becomes a flat list of simple parts. toSvg() draws them in ink, toShapes() turns them into shapes you can move in the drawing space.
const box = (x, y, w, h, look = 'fill') => ({ t: 'box', x, y, w, h, look }), round = (x, y, r, look = 'fill') => ({ t: 'round', x, y, r, look });
// `k` names a part, so the film knows that a box in one step is the same box in the next.
const named = (k, part) => ({ ...part, k });
const arrow = (x1, y1, x2, y2, head = true, bow = 0) => ({ t: 'arrow', x1, y1, x2, y2, head, bow }), loop = (x, y, down) => ({ t: 'loop', x, y, down }), dash = (x, y1, y2) => ({ t: 'dash', x, y1, y2 });
const words = (lines, x, y, look = '', size = 16) => ({ t: 'text', lines, x, y, look, size });   // x, y is the middle; for "left" and "head" x is the left edge

// A circle for short labels, a box for longer ones.
function shape(label) {
  if (label.length <= 3) return { lines: [label], w: 46, h: 46, dot: true };
  const lines = wrap(label, 150), w = Math.max(...lines.map((l) => wide(l, 16, '"Shantell Sans"', 600))) + 30;
  return { lines, w: Math.max(64, w), h: 24 + lines.length * 20 };
}
// Where a line from the middle of a to b meets the edge of a.
function rim(a, b, pad = 5) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const t = a.dot ? (23 + pad) / len : Math.min((a.w / 2 + pad) / (Math.abs(dx) || .01), (a.h / 2 + pad) / (Math.abs(dy) || .01));
  return [a.x + dx * Math.min(t, .48), a.y + dy * Math.min(t, .48)];
}
function scene(nodes, edges, marks, directed) {
  const at = new Map(nodes.map((n) => [n.id, n])), both = (e) => edges.some((x) => x.from === e.to && x.to === e.from), out = [];
  for (const e of edges) {
    const a = at.get(e.from), b = at.get(e.to);
    if (a === b) { out.push(named(`e${e.from}>`, loop(a.x, a.y - a.h / 2 - 3))); if (e.label) out.push(named(`l${e.from}>`, words([e.label], a.x, a.y - a.h / 2 - 38, 'small', 14))); continue; }
    const [x1, y1] = rim(a, b), [x2, y2] = rim(b, a), bow = both(e) ? 16 : 0, len = Math.hypot(x2 - x1, y2 - y1) || 1;
    out.push(named(`e${e.from}>${e.to}`, arrow(x1, y1, x2, y2, directed, bow)));
    if (e.label) { const off = bow / 2 + 13; out.push(named(`l${e.from}>${e.to}`, words([e.label], (x1 + x2) / 2 - (y2 - y1) / len * off, (y1 + y2) / 2 + (x2 - x1) / len * off, 'small', 14))); }
  }
  for (const n of nodes) {
    const look = marks.includes(n.id) ? 'mark' : 'fill';
    out.push(named(`n${n.id}`, n.dot ? round(n.x, n.y, 23, look) : box(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h, look)), named(`t${n.id}`, words(n.lines, n.x, n.y, look === 'mark' ? 'on' : '')));
  }
  return out;
}

// The same value keeps its name when it moves to another place: "7", and a second 7 is "7#1".
const same = () => { const seen = {}; return (v) => { const n = seen[v] = (seen[v] ?? -1) + 1; return n ? `${v}#${n}` : v; }; };

const PARTS = {
  drawing: (f) => drawn(f, { wrap, wide }),
  array({ cells, marks, pointers = [] }) {
    const out = [], id = same(), mid = []; let x = 0;
    cells.forEach((c, i) => { const k = id(c); const w = Math.max(48, wide(c, 18, '"Shantell Sans"', 600) + 24), on = marks.includes(i); out.push(named(`n${k}`, box(x, 0, w, 48, on ? 'mark' : 'fill')), named(`t${k}`, words([c], x + w / 2, 24, on ? 'on' : '', 18)), named(`i${i}`, words([String(i)], x + w / 2, 64, 'small', 14))); mid.push(x + w / 2); x += w + 5; });
    // Named hands below the cells, like left and right. Two on one cell stand below each other.
    pointers.forEach((q, i) => { const low = pointers.slice(0, i).filter((o) => o.at === q.at).length * 22; if (!low) out.push(named(`a${q.name}`, arrow(mid[q.at], 108, mid[q.at], 78))); out.push(named(`p${q.name}`, words([q.name], mid[q.at], 120 + low, 'bold', 17))); });
    return out;
  },
  heap({ cells, marks }) {
    const id = same(), nodes = cells.map((label) => ({ id: id(label), label }));
    return PARTS.tree({ nodes, edges: nodes.slice(1).map((n, i) => ({ from: nodes[Math.floor(i / 2)].id, to: n.id, label: '' })), marks: marks.map((i) => nodes[i].id), heap: true });
  },
  tree({ nodes, edges, marks, heap }) {
    const all = new Map(nodes.map((n) => [n.id, { ...n, ...shape(n.label), kids: [] }])), child = new Set(), gap = 22;
    for (const e of edges) { all.get(e.from).kids.push(all.get(e.to)); child.add(e.to); }
    const kidsWide = (n) => n.kids.reduce((s, k) => s + k.span + gap, -gap), span = (n) => { n.kids.forEach(span); n.span = Math.max(n.w + (heap && n.kids.length === 1 ? 40 : 0), kidsWide(n)); };
    const put = (n, left, y) => {
      n.y = y; let x = left + (n.span - kidsWide(n)) / 2;
      for (const k of n.kids) { put(k, x, y + 84); x += k.span + gap; }
      n.x = n.kids.length ? (n.kids[0].x + n.kids.at(-1).x) / 2 : left + n.span / 2; if (heap && n.kids.length === 1) n.x += 26;   // a lone heap child is a left child
    };
    const root = [...all.values()].find((n) => !child.has(n.id)); span(root); put(root, 0, 0);
    return scene([...all.values()], edges, marks, false);
  },
  graph({ nodes, edges, marks, directed }) {
    const all = nodes.map((n) => ({ ...n, ...shape(n.label) })), big = Math.max(...all.map((n) => n.w)), r = Math.max(78, all.length * Math.max(big + 34, 78) / (2 * Math.PI));
    all.forEach((n, i) => { const a = 2 * Math.PI * i / all.length - Math.PI / 2 + (all.length === 2 ? Math.PI / 2 : all.length === 4 ? Math.PI / 4 : 0); n.x = Math.cos(a) * r * (all.length > 4 ? 1.25 : 1); n.y = Math.sin(a) * r * .86; });
    return scene(all, edges, marks, directed);
  },
  flow({ nodes, edges, marks, direction }, width) {
    const all = nodes.map((n) => ({ ...n, ...shape(n.label) })).map((n) => ({ ...n, dot: false, w: Math.max(n.w, 60) }));
    const rank = new Map(), walk = (id, depth, seen) => { if (seen.has(id) || (rank.get(id) ?? -1) >= depth) return; rank.set(id, depth); for (const e of edges) if (e.from === id) walk(e.to, depth + 1, new Set(seen).add(id)); };
    const into = new Set(edges.filter((e) => e.from !== e.to).map((e) => e.to)); for (const n of all) if (!into.has(n.id)) walk(n.id, 0, new Set()); for (const n of all) if (!rank.has(n.id)) walk(n.id, 0, new Set());
    const rows = []; for (const n of all) (rows[rank.get(n.id)] ??= []).push(n);
    const filled = rows.filter(Boolean), gap = edges.some((e) => e.label) ? 84 : 50, long = filled.reduce((s, row) => s + Math.max(...row.map((n) => n.w)) + gap, -gap), down = direction === 'down' || long > width - 40; let pos = 0;
    for (const row of filled) {
      if (down) { let x = -row.reduce((s, n) => s + n.w + 26, -26) / 2; const h = Math.max(...row.map((n) => n.h)); for (const n of row) { n.x = x + n.w / 2; n.y = pos + h / 2; x += n.w + 26; } pos += h + 46; }
      else { let y = -row.reduce((s, n) => s + n.h + 22, -22) / 2; const w = Math.max(...row.map((n) => n.w)); for (const n of row) { n.x = pos + w / 2; n.y = y + n.h / 2; y += n.h + 22; } pos += w + gap; }
    }
    // Each box leans a little differently.
    const lean = [-2, 1.5, -1, 2]; let k = 0;
    return scene(all, edges, marks, true).map((p) => (p.t === 'box' ? { ...p, turn: [lean[k % 4], p.x + p.w / 2, p.y + p.h / 2] } : p.t === 'text' && p.look !== 'small' ? { ...p, turn: [lean[k++ % 4], p.x, p.y] } : p));
  },
  boxes({ groups }, width) {
    const each = Math.min(300, (Math.min(width, 720) - 24 - (groups.length - 1) * 22) / groups.length), two = each < 190, w = two ? Math.min(330, (width - 46) / 2) : each, out = []; let x = 0, y = 0, low = 0;
    groups.forEach((g, i) => {
      if (two && i && i % 2 === 0) { x = 0; y = low + 22; }
      const rows = g.lines.map((l) => wrap(l, w - 34, 15)), title = wrap(g.title, w - 30, 21), h = 26 + title.length * 24 + rows.reduce((s, r) => s + r.length * 20 + 8, 0); let t = y + 12;
      out.push(named(`n${g.title}`, box(x, y, w, h, i || groups.length < 2 ? 'fill' : 'wash')), named(`t${g.title}`, words(title, x + 15, t + title.length * 12, 'head', 21))); t += title.length * 24;
      for (const r of rows) { out.push(named(`b${i}${r.join(' ')}`, words(r, x + 15, t + 4 + r.length * 10, 'left', 15))); t += r.length * 20 + 8; }
      low = Math.max(low, y + h); x += w + 22;
    });
    return out;
  },
  sequence({ actors, messages }, width) {
    const gap = Math.max(130, Math.min(230, (width - 150) / (actors.length - 1))), at = (a) => actors.indexOf(a) * gap, end = 66 + messages.length * 48, out = [];
    actors.forEach((a, i) => { const w = Math.max(84, wide(a, 16, '"Shantell Sans"', 600) + 26); out.push(named(`n${a}`, box(i * gap - w / 2, 0, w, 36)), named(`d${a}`, dash(i * gap, 40, end)), named(`t${a}`, words([a], i * gap, 18))); });
    messages.forEach((m, i) => {
      const y = 78 + i * 48, a = at(m.from), b = at(m.to), room = Math.abs(b - a) - 16;
      if (a === b) { out.push(named(`m${i}`, loop(a, y, true))); if (m.label) out.push(named(`l${i}`, words([m.label], a + 46, y + 2, 'left', 14))); return; }
      out.push(named(`m${i}`, arrow(a + (b > a ? 5 : -5), y, b + (b > a ? -5 : 5), y, true, 2))); if (m.label) { const l = wrap(m.label, room, 14).slice(0, 2); out.push(named(`l${i}`, words(l, (a + b) / 2, y - 5 - l.length * 8, 'small', 14))); }
    });
    return out;
  },
  // Drawn things on a stage of up to 5 by 3 places. What moves goes along its arrow.
  scene({ things, links, moves, marks, off, grid = things }) {
    const cols = [...new Set(grid.map((t) => t.col))].sort(), rows = [...new Set(grid.map((t) => t.row))].sort(), gapX = cols.length > 4 ? 150 : cols.length > 2 ? 176 : 230, at = new Map(), out = [];
    for (const t of things) { const lines = t.label ? wrap(t.label, gapX - 18) : [], word = t.icon === 'text'; at.set(t.id, { ...t, x: cols.indexOf(t.col) * gapX, y: rows.indexOf(t.row) * 150, lines, low: word ? 12 + lines.length * 10 : 42 + lines.length * 20, high: word ? 12 + lines.length * 10 : 38, half: word ? Math.max(...lines.map((l) => wide(l, 16, undefined, 600)), 24) / 2 + 16 : 40 }); }
    const between = (a, b) => things.some((t) => t.id !== a.id && t.id !== b.id && ((t.row === a.row && a.row === b.row && (t.col - a.col) * (t.col - b.col) < 0) || (t.col === a.col && a.col === b.col && (t.row - a.row) * (t.row - b.row) < 0)));
    const path = (from, to) => {
      const a = at.get(from), b = at.get(to), dx = b.x - a.x, dy = b.y - a.y, far = between(a, b), flat = Math.abs(dy) < 2;
      // Walks from the middle outwards until it has left the drawing and the words below it.
      const label = (n) => (n.lines.length && n.icon !== 'text' ? Math.max(...n.lines.map((l) => wide(l, 16, undefined, 600))) / 2 + 7 : 0), edge = (n, ux, uy) => {
        if (flat && far) return [n.x + ux * n.half * .5, n.y - n.high - 4];
        let d = 20; const w = label(n), inside = (x, y) => (Math.abs(x) < n.half + 5 && y > -n.high - 5 && y < (n.icon === 'text' ? n.low + 5 : 42)) || (w && Math.abs(x) < w && y > 34 && y < n.low + 5); while (inside(ux * d, uy * d) && d < 200) d += 3;
        return [n.x + ux * d, n.y + uy * d];
      };
      const len = Math.hypot(dx, dy) || 1, [x1, y1] = edge(a, dx / len, dy / len), [x2, y2] = edge(b, -dx / len, -dy / len);
      return { x1, y1, x2, y2, bow: far ? (dx > 0 || dy < 0 ? -1 : 1) * (flat ? 70 : 130) : [...links, ...moves].some((l) => l.from === to && l.to === from) ? 20 : 0 };
    };
    const line = (e, k) => {
      const p = path(e.from, e.to), len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1) || 1, push = p.bow / 2 + (p.bow < 0 ? -12 : p.bow ? 12 : p.x2 < p.x1 ? 13 : -13), text = e.label && wrap(e.label, Math.max(70, Math.abs(p.x2 - p.x1) > 30 ? len - 8 : 120), 14).slice(0, 2), steep = Math.abs(p.y2 - p.y1) > Math.abs(p.x2 - p.x1);
      out.push(named(`e${k}`, arrow(p.x1, p.y1, p.x2, p.y2, true, p.bow)));
      if (text) { const w = Math.max(...text.map((l) => wide(l, 14))), side = steep ? w / 2 + 2 : (text.length - 1) * 9; out.push(named(`l${k}`, words(text, (p.x1 + p.x2) / 2 - (p.y2 - p.y1) / len * (push + Math.sign(push) * side), (p.y1 + p.y2) / 2 + (p.x2 - p.x1) / len * (push + Math.sign(push) * side), 'small', 14))); }
      return p;
    };
    for (const l of links) if (!moves.some((m) => m.from === l.from && m.to === l.to)) line(l, `${l.from}>${l.to}`);
    const going = moves.map((m) => ({ t: 'move', k: `m${m.from}>${m.to}`, icon: m.icon, label: m.icon === 'text' ? m.label : '', ...line(m.icon === 'text' ? { ...m, label: '' } : m, `${m.from}>${m.to}`) }));
    for (const t of at.values()) {
      const on = marks.includes(t.id), o = off.includes(t.id) ? .34 : 1, text = t.lines.length ? [named(`t${t.id}`, words(t.lines, t.x, t.icon === 'text' ? t.y : t.y + 42 + t.lines.length * 10, t.icon === 'text' && on ? 'on' : '', 16))] : [];
      if (t.icon === 'text') out.push(named(`n${t.id}`, box(t.x - t.half, t.y - t.high, t.half * 2, t.high * 2, on ? 'mark' : 'fill')), ...text);
      else out.push(...(on ? [named(`y${t.id}`, { t: 'smear', x: t.x, y: t.y, r: 42 })] : []), named(`n${t.id}`, { t: 'icon', x: t.x, y: t.y, size: 66, name: t.icon }), ...text);
      if (o < 1) for (const q of out.slice(-1 - text.length)) q.o = o;
    }
    return [...out, ...going];
  },
  // Lines that are high or low, and the moment we look at.
  signals({ rows, now }) {
    const n = rows[0].levels.length, left = Math.max(...rows.map((r) => wide(r.name, 16, undefined, 600))) + 22, w = Math.min(64, Math.max(34, 520 / n)), gap = 62, out = [named('now', { t: 'band', x: left + now * w, y: -12, w, h: rows.length * gap + 8 })];
    rows.forEach((r, i) => {
      const high = i * gap + 4, low = high + 34, y = (c) => (c === '1' ? high : c === '0' ? low : (high + low) / 2), points = [];
      [...r.levels].forEach((c, j) => { if (j && y(c) !== points.at(-1)[1]) points.push([left + j * w, points.at(-1)[1]]); if (!j || y(c) !== points.at(-1)[1]) points.push([left + j * w, y(c)]); }); points.push([left + n * w, points.at(-1)[1]]);
      out.push(named(`f${i}`, dash(0, 0, 0)), named(`t${r.name}`, words([r.name], 0, high + 17, 'left bold', 16)), named(`n${r.name}`, { t: 'line', points }));
      out.push(named(`v${r.name}`, words([r.levels[now] === 'x' ? '?' : r.levels[now]], left + n * w + 20, high + 17, 'bold', 18)));
    });
    return out.filter((p) => p.t !== 'dash');
  },
  code({ lines, now, vars, out: printed }) {
    const out = [], w = Math.max(300, ...lines.map((l) => wide(l, 15, MONO) + 60)), h = lines.length * 24;
    out.push(named('paper', box(0, 0, w, h + 22)));
    if (now >= 0) out.push(named('now', { t: 'band', x: 6, y: 9 + now * 24, w: w - 12, h: 25 }));
    lines.forEach((l, i) => out.push(named(`i${i}`, words([String(i + 1)], 22, 22 + i * 24, 'small flat', 13)), named(`c${i}`, words([l], 42, 22 + i * 24, 'code', 15))));
    let x = 0, y = h + 46;
    for (const v of vars) { const vw = Math.max(54, wide(v.value, 17, undefined, 600) + 26, wide(v.name, 14) + 12); if (x && x + vw > w) { x = 0; y += 64; } out.push(named(`n${v.name}`, box(x, y + 18, vw, 36)), named(`t${v.name}`, words([v.name], x + vw / 2, y + 6, 'small', 14)), named(`v${v.name}`, words([v.value], x + vw / 2, y + 36, '', 17))); x += vw + 16; }
    if (printed) out.push(named('out', words([`Result: ${printed}`], 0, y + (vars.length ? 82 : 8), 'left bold', 16)));
    return out;
  },
  table({ head, rows, marks }, width) {
    const most = Math.min(width, 700) / head.length - 22, top = (t) => wide(t.toUpperCase(), 20, '"Gochi Hand"', 400), cols = head.map((h, c) => Math.min(most, Math.max(top(h) + 4, ...rows.map((r) => wide(r[c], 16, undefined, 600) + 4)))), xs = cols.map((_, c) => cols.slice(0, c).reduce((s, w) => s + w + 22, 10)), full = xs.at(-1) + cols.at(-1) + 12, out = [];
    const heads = head.map((h, c) => h.split(' ').reduce((l, w) => { if (l.length && top(`${l.at(-1)} ${w}`) <= cols[c] + 4) l[l.length - 1] += ` ${w}`; else l.push(w); return l; }, [])), tall = Math.max(...heads.map((h) => h.length)) * 24;
    let y = tall + 10; heads.forEach((h, c) => out.push(named(`h${c}`, words(h, xs[c], tall + 2 - h.length * 12, 'head', 20)))); out.push(named('rule', { t: 'line', points: [[0, tall + 6], [full, tall + 6]] }));
    rows.forEach((r, i) => {
      const cells = r.map((c, j) => wrap(c, cols[j] + 6)), h = Math.max(...cells.map((c) => c.length)) * 20 + 14;
      if (marks.includes(i)) out.push(named(`y${r[0]}`, { t: 'band', x: 0, y: y + 1, w: full, h: h - 2 }));
      cells.forEach((c, j) => out.push(named(`c${r[0]}${j}`, words(c, xs[j], y + h / 2, j ? 'left' : 'left bold', 16)))); y += h;
      if (i < rows.length - 1) out.push(named(`r${r[0]}`, { t: 'thin', points: [[0, y], [full, y]] }));
    });
    return out;
  },
  chart({ line, unit, points, marks }) {
    const gap = Math.max(74, Math.min(120, 620 / points.length)), top = Math.max(...points.map((q) => q.value)) || 1, out = [named('rule', { t: 'line', points: [[0, 220], [gap * points.length, 220]] })], y = (v) => 220 - v / top * 180, spots = points.map((q, i) => [gap * (i + .5), y(q.value)]);
    if (line) out.push(named('curve', { t: 'line', points: spots }));
    points.forEach((q, i) => { const on = marks.includes(q.label), [x, t] = spots[i]; out.push(line ? named(`n${q.label}`, round(x, t, 7, on ? 'mark' : 'fill')) : named(`n${q.label}`, box(x - gap * .3, t, gap * .6, Math.max(2, 220 - t), on ? 'mark' : 'wash')), named(`v${q.label}`, words([`${q.value.toLocaleString('en')}${unit && ` ${unit}`}`], x, t - (line ? 22 : 13), 'bold', 15)), named(`t${q.label}`, words(wrap(q.label, gap - 8, 15), x, 240, 'small', 15))); });
    return out;
  },
};
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const shift = (p, dx, dy) => ({ ...p, ...Object.fromEntries(['x', 'x1', 'x2'].filter((k) => k in p).map((k) => [k, p[k] + dx])), ...Object.fromEntries(['y', 'y1', 'y2'].filter((k) => k in p).map((k) => [k, p[k] + dy])), ...(p.points && { points: p.points.map(([x, y]) => [x + dx, y + dy]) }), ...(p.turn && { turn: [p.turn[0], p.turn[1] + dx, p.turn[2] + dy] }) });
// A second picture (`also`) stands below the first, in its middle.
export function parts(f, width = 720, asTree = false) {
  const all = PARTS[asTree && f.kind === 'array' ? 'heap' : f.kind](f, width); if (!f.also) return all;
  const low = PARTS[f.also.kind](f.also, width), a = bounds(f.kind === 'drawing' ? PARTS.drawing({ ...f, hide: [] }) : all), b = bounds(low);
  return [...all, ...low.map((p) => ({ ...shift(p, a.x + a.w / 2 - b.x - b.w / 2, a.y + Math.max(a.h, f.room ?? 0) + 44 - b.y), k: `also ${p.k ?? ''}` }))];
}
const isLeft = (p) => /left|head|code/.test(p.look), textWide = (p) => Math.max(...p.lines.map((l) => wide(l, p.size, p.look === 'head' ? '"Gochi Hand"' : p.look === 'code' ? MONO : undefined, /bold/.test(p.look) ? 600 : 500)));
export function bounds(all) {
  let L = 1e9, T = 1e9, R = -1e9, B = -1e9; const take = (x1, y1, x2, y2) => { L = Math.min(L, x1, x2); R = Math.max(R, x1, x2); T = Math.min(T, y1, y2); B = Math.max(B, y1, y2); };
  for (const p of all) {
    if (p.t === 'move') continue;
    if (p.t === 'box' || p.t === 'band') take(p.x, p.y, p.x + p.w, p.y + p.h); else if (p.t === 'icon') take(p.x - p.size / 2, p.y - p.size / 2, p.x + p.size / 2, p.y + p.size / 2); else if (p.t === 'sign') { const a = 40 * p.size, b = 30 * p.size, v = p.turn?.[0] === 90; take(p.x - (v ? b : a), p.y - (v ? a : b), p.x + (v ? b : a), p.y + (v ? a : b)); } else if (p.t === 'smear' || p.t === 'spot') take(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r); else if (p.points) for (const [x, y] of p.points) take(x, y, x, y); else if (p.t === 'round') take(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r); else if (p.t === 'arrow') { take(p.x1, p.y1, p.x2, p.y2); if (p.bow) { const m = along(p, .5); take(m.x, m.y, m.x, m.y); } }
    else if (p.t === 'loop') take(p.x - 20, p.y - 30, p.x + 44, p.y + 24); else if (p.t === 'dash') take(p.x, p.y1, p.x, p.y2);
    else { const w = textWide(p), h = p.lines.length * p.size * 1.2, x = isLeft(p) ? p.x : p.x - w / 2; take(x, p.y - h / 2, x + w, p.y + h / 2); }
  }
  return { x: L, y: T, w: R - L, h: B - T };
}

/* ---------- in ink, on the page ---------- */
// Hand-drawn lines: corners miss each other by a little. The numbers come from the place, so a redraw looks the same.
// A part with a name takes them from its name, so it keeps its shape while it moves.
const jig = (x, y, k) => Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 1.6, seed = (p) => { if (p.k === undefined) return [p.x, p.y]; let h = 7; for (const c of p.k) h = (h * 31 + c.charCodeAt(0)) % 9973; return [h, h % 61]; };
const curve = ({ x1, y1, x2, y2, bow }) => { const len = Math.hypot(x2 - x1, y2 - y1) || 1, b = bow || Math.min(7, len / 14); return [(x1 + x2) / 2 - (y2 - y1) / len * b, (y1 + y2) / 2 + (x2 - x1) / len * b]; };
// The place on an arrow, from 0 at its start to 1 at its head.
export const along = (p, t) => {
  if (p.points) { const far = p.points.slice(1).map(([x, y], i) => Math.hypot(x - p.points[i][0], y - p.points[i][1])); let d = Math.min(1, Math.max(0, t)) * far.reduce((a, b) => a + b, 0), i = 0; while (i < far.length - 1 && d > far[i]) d -= far[i++]; const [a, b] = [p.points[i], p.points[i + 1]], k = far[i] ? d / far[i] : 0; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k }; }
  const [cx, cy] = curve(p), u = 1 - t; return { x: u * u * p.x1 + 2 * u * t * cx + t * t * p.x2, y: u * u * p.y1 + 2 * u * t * cy + t * t * p.y2 }; };
// A wire with soft corners.
const bent = (q, r = 7) => q.map(([x, y], i) => { if (!i) return `M${n1(x)} ${n1(y)}`; if (i === q.length - 1) return `L${n1(x)} ${n1(y)}`; const cut = ([a, b]) => { const len = Math.hypot(a - x, b - y) || 1, k = Math.min(r, len / 2) / len; return `${n1(x + (a - x) * k)} ${n1(y + (b - y) * k)}`; }; return `L${cut(q[i - 1])}Q${n1(x)} ${n1(y)} ${cut(q[i + 1])}`; }).join('');
const INK = {
  wire({ points, head }) { const [x, y] = points.at(-1), [a, b] = points.findLast(([u, v]) => Math.hypot(u - x, v - y) > 3) ?? points[0], t = Math.atan2(y - b, x - a), wing = (k) => `${n1(x - 10 * Math.cos(t + k))} ${n1(y - 10 * Math.sin(t + k))}`; return `<path d="${bent(points)}${head ? `M${wing(.5)}L${n1(x)} ${n1(y)}L${wing(-.5)}` : ''}"/>`; },
  glow: ({ points }) => `<path class="glow" d="${bent(points)}"/>`,
  area: ({ points, look }) => `<path class="${look}" d="M${points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}z"/>`,
  spot: ({ x, y, r }) => `<circle class="spot" cx="${n1(x)}" cy="${n1(y)}" r="${r}"/>`,
  sign: ({ x, y, size, name, look = 'fill' }) => `<g transform="translate(${n1(x)} ${n1(y)}) scale(${size})"><path class="${look} thing" d="${SYMBOLS[name]}"/></g>`,
  box(p) { const { x, y, w, h, look } = p, [sx, sy] = seed(p), j = (k) => jig(sx, sy, k), r = Math.min(9, h / 3); return `<path class="${look}" d="M${n1(x + r)} ${n1(y + j(1))}L${n1(x + w - r)} ${n1(y + j(2))}Q${n1(x + w + j(3))} ${n1(y)} ${n1(x + w + j(3))} ${n1(y + r)}L${n1(x + w + j(4))} ${n1(y + h - r)}Q${n1(x + w)} ${n1(y + h + j(5))} ${n1(x + w - r)} ${n1(y + h + j(5))}L${n1(x + r)} ${n1(y + h + j(6))}Q${n1(x + j(7))} ${n1(y + h)} ${n1(x + j(7))} ${n1(y + h - r)}L${n1(x + j(8))} ${n1(y + r)}Q${n1(x)} ${n1(y + j(1))} ${n1(x + r)} ${n1(y + j(1))}"/>`; },
  round(p) { const { x, y, r, look } = p, [sx, sy] = seed(p), j = (k) => jig(sx, sy, k); return `<path class="${look}" d="M${n1(x - r)} ${n1(y + j(1))}C${n1(x - r + j(2))} ${n1(y - r * .6)} ${n1(x - r * .55)} ${n1(y - r + j(3))} ${n1(x)} ${n1(y - r + j(3))}S${n1(x + r + j(4))} ${n1(y - r * .5)} ${n1(x + r + j(4))} ${n1(y)}S${n1(x + r * .5)} ${n1(y + r + j(5))} ${n1(x)} ${n1(y + r + j(5))}S${n1(x - r)} ${n1(y + r * .6)} ${n1(x - r)} ${n1(y + j(1) - 2)}"/>`; },
  arrow({ x1, y1, x2, y2, head, bow }) {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, [cx, cy] = curve({ x1, y1, x2, y2, bow }), a = Math.atan2(y2 - cy, x2 - cx), s = Math.min(11, len / 3);
    const wing = (t) => `${n1(x2 - s * Math.cos(a + t))} ${n1(y2 - s * Math.sin(a + t))}`;
    return `<path d="M${n1(x1)} ${n1(y1)}Q${n1(cx)} ${n1(cy)} ${n1(x2)} ${n1(y2)}${head ? `M${wing(.5)}L${n1(x2)} ${n1(y2)}L${wing(-.5)}` : ''}"/>`;
  },
  loop: ({ x, y, down }) => (down ? `<path d="M${n1(x + 4)} ${n1(y - 8)}c44 -4 44 24 6 22m9 -7l-9 7l8 7"/>` : `<path d="M${n1(x - 9)} ${n1(y)}c-20 -34 38 -34 18 0m1 -11l-1 11l-11 -2"/>`),
  icon: ({ x, y, size, name }) => `<g transform="translate(${n1(x - size / 2)} ${n1(y - size / 2)}) scale(${n1(size / 4.8) / 10})"><path class="fill thing" d="${ICONS[name]}"/></g>`,
  smear: ({ x, y, r }) => `<path class="smear" d="M${n1(x - r)} ${n1(y - r * .5)}C${n1(x - r * .6)} ${n1(y - r * 1.05)} ${n1(x + r * .7)} ${n1(y - r * .95)} ${n1(x + r)} ${n1(y - r * .4)}S${n1(x + r * .8)} ${n1(y + r * .9)} ${n1(x + r * .1)} ${n1(y + r * .88)}S${n1(x - r * 1.15)} ${n1(y + r * .7)} ${n1(x - r)} ${n1(y - r * .5)}"/>`,
  band: ({ x, y, w, h }) => `<path class="smear" d="M${n1(x + 2)} ${n1(y + 1)}L${n1(x + w - 1)} ${n1(y)}L${n1(x + w)} ${n1(y + h - 1)}L${n1(x)} ${n1(y + h)}z"/>`,
  line: ({ points }) => `<path d="M${points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}"/>`,
  thin: ({ points }) => `<path class="dash" d="M${points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}"/>`,
  move: (p) => { const { x, y } = along(p, p.at ?? .5); if (p.label) { const w = wide(p.label, 16, undefined, 600) + 22; return INK.box({ x: x - w / 2, y: y - 14, w, h: 28, look: 'mark', k: p.k }) + `<text class="on" font-size="16" x="${n1(x)}" y="${n1(y + 5.5)}">${esc(p.label)}</text>`; } return INK.smear({ x, y, r: 19 }) + INK.icon({ x, y, size: 32, name: p.icon }); },
  dash: ({ x, y1, y2 }) => `<path class="dash" d="M${n1(x)} ${y1}V${y2}"/>`,
  text: ({ lines, x, y, look, size }) => lines.map((l, i) => `<text class="${look}" font-size="${size}" x="${n1(x)}" y="${n1(y + (i - (lines.length - 1) / 2) * size * 1.2 + size * .35)}">${esc(l)}</text>`).join(''),
};
// `p.drawn` from 0 to 1 is how much of the line is on the paper, `p.o` how strong it is.
const put = (p) => {
  let ink = INK[p.t](p);
  if (p.drawn < 1 && p.t !== 'text') ink = p.t === 'dash' || p.t === 'thin' || p.t === 'band' || p.t === 'smear' || p.t === 'area' || p.t === 'spot' ? `<g opacity="${n1(p.drawn * 10) / 10}">${ink}</g>` : ink.replaceAll('<path ', `<path pathLength="1" stroke-dasharray="1.02 1.02" stroke-dashoffset="${(1 - p.drawn).toFixed(3)}" fill-opacity="${p.drawn.toFixed(2)}" `);
  if (p.turn) ink = `<g transform="rotate(${p.turn.map(n1).join(' ')})">${ink}</g>`;
  return p.o < 1 ? `<g opacity="${p.o.toFixed(2)}">${ink}</g>` : ink;
};
// Highlighter lies under everything, words on top.
export const ink = (all) => { const low = (p) => ['band', 'smear', 'glow', 'area'].includes(p.t), high = (p) => p.t === 'text' || p.t === 'move'; return `<g class="ink">${all.filter((p) => p.k === 'paper').map(put).join('')}${all.filter(low).map(put).join('')}${all.filter((p) => !low(p) && !high(p) && p.k !== 'paper').map(put).join('')}</g><g>${all.filter((p) => p.t === 'text').map(put).join('')}</g><g class="ink">${all.filter((p) => p.t === 'move').map(put).join('')}</g>`; };
export function drawFigure(f, width, asTree) {
  const all = parts(f, width, asTree), b = bounds(all), x = b.x - 8, y = b.y - 8, w = b.w + 16, h = b.h + 16;
  return `<svg class="fig" viewBox="${n1(x)} ${n1(y)} ${n1(w)} ${n1(h)}" width="${Math.ceil(w)}" height="${Math.ceil(h)}" aria-hidden="true">${ink(all)}</svg>`;
}
// The same picture in words, for screen readers and plain text.
export function tell(f) {
  if (!f) return '';
  if (f.also) return `${tell({ ...f, also: null })}. ${tell(f.also)}`;
  if (f.kind === 'scene') { const name = Object.fromEntries(f.things.map((t) => [t.id, t.label || t.icon])); return [f.things.map((t) => name[t.id]).join(', '), ...[...f.links, ...f.moves].map((l) => `${name[l.from]} to ${name[l.to]}${l.label ? `: ${l.label}` : ''}`)].join('. '); }
  if (f.kind === 'drawing') return inWords(f);
  if (f.kind === 'signals') return f.rows.map((r) => `${r.name}: ${[...r.levels].join(' ')}`).join('. ');
  if (f.kind === 'code') return `${f.lines.join(' / ')}${f.now >= 0 ? `. Now at line ${f.now + 1}` : ''}${f.vars.map((v) => `. ${v.name} is ${v.value}`).join('')}${f.out ? `. Prints ${f.out}` : ''}`;
  if (f.kind === 'table') return f.rows.map((r) => r.map((c, i) => `${f.head[i]}: ${c}`).join(', ')).join('. ');
  if (f.kind === 'chart') return f.points.map((q) => `${q.label}: ${q.value} ${f.unit}`).join(', ');
  if (f.kind === 'array') return `Array: ${f.cells.join(', ')}${f.marks.length ? `. Marked: ${f.marks.map((i) => `index ${i}`).join(', ')}` : ''}`;
  if (f.kind === 'boxes') return f.groups.map((g) => `${g.title}: ${g.lines.join('; ')}`).join('. ');
  if (f.kind === 'sequence') return f.messages.map((m) => `${m.from} to ${m.to}: ${m.label}`).join('. ');
  const name = Object.fromEntries(f.nodes.map((n) => [n.id, n.label])); return f.edges.length ? f.edges.map((e) => `${name[e.from]} to ${name[e.to]}${e.label ? ` (${e.label})` : ''}`).join(', ') : f.nodes.map((n) => n.label).join(', ');
}

// The lines of a small drawing as points, so it can be changed in the drawing space.
function strokes(d) {
  return d.split(/(?=M)/).map((part) => {
    // A part that starts with a capital M stands on its own, because every drawing in icons.js uses only capital M.
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', part); const len = path.getTotalLength(), n = Math.max(1, Math.min(40, Math.ceil(len / 3)));
    return Array.from({ length: n + 1 }, (_, k) => { const q = path.getPointAtLength(len * k / n); return [q.x, q.y]; });
  });
}

/* ---------- as shapes in the drawing space (Excalidraw's "skeleton" format) ---------- */
export function toShapes(f, at = { x: 0, y: 0 }, asTree = false) {
  const deep = (p) => (['band', 'smear', 'glow', 'area'].includes(p.t) ? 0 : 1), all = parts(f, 900, asTree).filter((p) => p.t !== 'move').sort((a, b) => deep(a) - deep(b)), b = bounds(all), X = at.x - b.x, Y = at.y - b.y, fill = { mark: '#ffe84d', wash: '#fff3a0', fill: 'transparent' }, pen = { strokeColor: '#141414', strokeWidth: 2, roughness: 1 };
  const holds = (p, t) => (p.t === 'box' ? t.x > p.x && t.x < p.x + p.w && t.y > p.y && t.y < p.y + p.h : Math.hypot(t.x - p.x, t.y - p.y) < p.r), used = new Set(), out = [];
  for (const p of all) {
    if (p.t === 'box' || p.t === 'round') {
      const inside = all.filter((t) => t.t === 'text' && holds(p, t)), label = inside.length === 1 && (p.t === 'box' || p.r > 20) && !['left', 'head'].includes(inside[0].look) ? inside[0] : null; if (label) used.add(label);
      out.push({ type: p.t === 'box' ? 'rectangle' : 'ellipse', x: X + (p.t === 'box' ? p.x : p.x - p.r), y: Y + (p.t === 'box' ? p.y : p.y - p.r), width: p.t === 'box' ? p.w : p.r * 2, height: p.t === 'box' ? p.h : p.r * 2, backgroundColor: fill[p.look], fillStyle: 'solid', roundness: p.t === 'box' ? { type: 3 } : null, ...pen, ...(label && { label: { text: label.lines.join('\n'), fontSize: label.size, strokeColor: '#141414' } }) });
    } else if (p.t === 'arrow') out.push({ type: p.head ? 'arrow' : 'line', x: X + p.x1, y: Y + p.y1, points: [[0, 0], [p.x2 - p.x1, p.y2 - p.y1]], ...pen });
    else if (p.t === 'band' || p.t === 'smear') out.push({ type: 'rectangle', x: X + (p.w ? p.x : p.x - p.r), y: Y + (p.w ? p.y : p.y - p.r), width: p.w ?? p.r * 2, height: p.h ?? p.r * 2, backgroundColor: fill.mark, fillStyle: 'solid', roundness: p.w ? null : { type: 3 }, strokeColor: 'transparent', strokeWidth: 1, roughness: 1 });
    else if (p.t === 'wire' || p.t === 'glow' || p.t === 'area') { const [ox, oy] = p.points[0], q = p.t === 'area' ? [...p.points, p.points[0]] : p.points; out.push({ type: p.head ? 'arrow' : 'line', x: X + ox, y: Y + oy, points: q.map(([x, y]) => [x - ox, y - oy]), ...pen, roughness: 0, ...(p.t === 'glow' && { strokeColor: fill.mark, strokeWidth: 8 }), ...(p.t === 'area' && { backgroundColor: fill[p.look], fillStyle: 'solid' }) }); }
    else if (p.t === 'spot') out.push({ type: 'ellipse', x: X + p.x - p.r, y: Y + p.y - p.r, width: p.r * 2, height: p.r * 2, ...pen, backgroundColor: '#141414', fillStyle: 'solid' });
    else if (p.t === 'sign') out.push(...strokes(SYMBOLS[p.name]).map((s) => { const q = s.map(([x, y]) => (p.turn ? [-y * p.size, x * p.size] : [x * p.size, y * p.size])), [ox, oy] = q[0]; return { type: 'line', x: X + p.x + ox, y: Y + p.y + oy, points: q.map(([x, y]) => [x - ox, y - oy]), ...pen, roughness: 0 }; }));
    else if (p.points) out.push({ type: 'line', x: X + p.points[0][0], y: Y + p.points[0][1], points: p.points.map(([x, y]) => [x - p.points[0][0], y - p.points[0][1]]), ...pen, strokeWidth: p.t === 'thin' ? 1 : 2 });
    else if (p.t === 'icon') out.push(...strokes(ICONS[p.name]).map((s) => { const k = p.size / 48, q = s.map(([x, y]) => [x * k, y * k]), [ox, oy] = q[0]; return { type: 'line', x: X + p.x - p.size / 2 + ox, y: Y + p.y - p.size / 2 + oy, points: q.map(([x, y]) => [x - ox, y - oy]), ...pen, roughness: 0 }; }));
    else if (p.t === 'dash') out.push({ type: 'line', x: X + p.x, y: Y + p.y1, points: [[0, 0], [0, p.y2 - p.y1]], ...pen, strokeStyle: 'dashed', strokeWidth: 1 });
    else if (p.t === 'loop') out.push({ type: 'arrow', x: X + p.x + (p.down ? 4 : -9), y: Y + p.y - (p.down ? 8 : 0), points: p.down ? [[0, 0], [36, 8], [4, 22]] : [[0, 0], [9, -28], [18, 0]], roundness: { type: 2 }, ...pen });
  }
  for (const t of all) if (t.t === 'text' && !used.has(t)) { const left = isLeft(t), h = t.lines.length * t.size * 1.25; out.push({ type: 'text', x: X + t.x /* for centred text Excalidraw wants the middle */, y: Y + t.y - h / 2, text: t.lines.join('\n'), fontSize: t.size, fontFamily: t.look === 'head' ? 7 : t.look === 'code' ? 3 : 5, textAlign: left ? 'left' : 'center', strokeColor: '#141414' }); }
  return { shapes: out, width: b.w, height: b.h };
}
