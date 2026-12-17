// The Napkin screen: write, read it as a zine page, draw on it, and have Claude, Astra or Gemini explain something on it.
// It stays mounted while it is open, so a refresh of the dashboard never touches your text or your pen.
import { WHO, full, toShapes, wide } from './figure.js';
import { zine, fence, napkinsIn, plain, told } from './zine.js';
import { film } from './film.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const VIEWS = { write: 'Write', read: 'Read', both: 'Read and draw', draw: 'Draw' };
const NAMES = Object.fromEntries(Object.entries(WHO).map(([k, [name]]) => [k, name])), IDEAS = ['Solve Two Sum, line by line', 'What happens when I open a website?', 'How does a flip-flop remember something?', 'Reverse a linked list', 'Why is the sky blue?', 'What is a deadlock?'];
let el, tools, dark = false, doc = null, list = [], view = localStorage.napkinView in VIEWS ? localStorage.napkinView : 'both', steps = [], films = [], board = null, boardFor = '', last = null, reading = 0;   /* reading: which topic of the open napkin */
const $ = (s) => el?.querySelector(s);
const ask = async (url) => { const r = await fetch(url), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'That did not open.'), { status: r.status }); return j; };
const guard = (work) => Promise.resolve().then(work).catch((e) => tools.toast(e.message));

/* ---------- saving ---------- */
// One save at a time per kind, always with the newest content, and tried again when it fails.
function saver(wait, send) {
  let timer, busy = null, dirty = false;
  const run = () => busy ??= (async () => { while (dirty) { dirty = false; try { await send(); } catch (e) { if (e.status === 409) throw e; dirty = true; throw e; } } })().finally(() => { busy = null; });
  return { touch() { dirty = true; state('Saving…'); clearTimeout(timer); timer = setTimeout(() => run().then(() => state('Saved'), problem), wait); }, async flush() { clearTimeout(timer); if (dirty || busy) await run(); }, stop() { clearTimeout(timer); dirty = false; }, get waiting() { return dirty || !!busy; } };
}
const state = (text) => { const s = $('.saved'); if (s) s.textContent = text; };
function problem(e) {
  if (e.status !== 409) { state('Not saved, trying again'); setTimeout(() => { if (doc) { if (texts.waiting) texts.touch(); if (scenes.waiting) scenes.touch(); } }, 5000); return; }
  state('Changed in Obsidian'); bar(`<p>This napkin was also changed in Obsidian.</p><button class="pill solid" data-nk="mine">Keep mine as a copy</button><button class="pill" data-nk="theirs">Open the Obsidian one</button>`);
}
const texts = saver(700, async () => { const d = doc, text = d.text, r = await tools.post('/api/napkin-save', { path: d.path, text, hash: d.hash }); d.hash = r.hash; });
const scenes = saver(900, async () => { const d = doc; if (d.sceneText) await tools.post('/api/drawing-save', { path: d.path, scene: d.sceneText }); });
const flush = async () => { await texts.flush(); await scenes.flush(); };

/* ---------- opening ---------- */
async function open(path) {
  if (doc) await flush();
  const d = await ask(`/api/napkin?path=${encodeURIComponent(path)}`);
  closeBoard(); doc = d; steps = []; last = null; reading = 0; localStorage.napkin = path; shell(); refill();
}
async function home() { if (doc) await flush(); closeBoard(); doc = null; last = null; delete localStorage.napkin; list = await ask('/api/napkins'); shell(); $('[name=ask]')?.focus(); }
const refill = () => ask('/api/napkins').then((l) => { list = l; refind(); }, () => {});
async function create(title, text) { if (doc) await flush(); const r = await tools.post('/api/napkin-new', { title, text }); await open(r.path); }

/* ---------- the list of everything you asked, newest first ---------- */
const BY = { all: 'By anyone', me: 'By me', ...NAMES }, find = { text: '', by: 'all', most: 40 };
const flat = (t) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const hour = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function group(iso) {
  const d = new Date(iso), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5);
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? d.toLocaleDateString('en-GB', { weekday: 'long' }) : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}
const clean = (n) => plain(n.text).replace(/^# .*\n/, '').replace(/^\s*(- \[.\]|[-*]|\d+\.)\s/gm, '').replace(/\(drawn: |\[!\w+\]/g, '').replace(/[#*>`|]/g, ' ').replace(/\s+/g, ' ').trim();
// The line around the first word that was found.
function snippet(n, words) {
  const all = `${clean(n)} ${n.words}`.replace(/\s+/g, ' '), at = flat(all).indexOf(words[0]); if (at < 0) return '';
  return `${at > 24 ? '…' : ''}${esc(all.slice(Math.max(0, at - 24), at))}<mark>${esc(all.slice(at, at + words[0].length))}</mark>${esc(all.slice(at + words[0].length, at + 90))}…`;
}
// One line for each topic. A follow-up question belongs to its topic, and a napkin without a question is a note of yours.
function topics() {
  const words = flat(find.text).split(/\s+/).filter(Boolean), made = (n) => n.naps ??= napkinsIn(n.text); let last = '';
  const hits = list.filter((n) => { const hay = n.hay ??= flat(`${n.title} ${plain(n.text)} ${n.words}`); return words.every((w) => hay.includes(w)); });
  const items = hits.flatMap((n) => {
    const asked = made(n).map((x, k) => x?.on && !x.follow && { at: x.on, n, k, title: x.title, by: x.by, hay: flat(`${x.asked} ${plain(fence(x))} ${x.title}`) }).filter(Boolean);
    return asked.length ? asked.filter((x) => asked.length === 1 || words.every((w) => x.hay.includes(w))) : [{ at: n.mtime, n, title: n.title }];
  }).filter((x) => find.by === 'all' || (find.by === 'me' ? !x.by : x.by === find.by)).sort((a, b) => new Date(b.at) - new Date(a.at));
  const heading = (at) => { const g = group(at); if (g === last) return ''; last = g; return `<h3>${g}</h3>`; };
  return `${items.slice(0, find.most).map((x) => `${heading(x.at)}<button data-nk="open" data-path="${esc(x.n.path)}" ${x.k === undefined ? '' : `data-k="${x.k}"`} ${x.n.path === doc?.path && (x.k === undefined || x.k === reading) ? 'aria-current="true"' : ''}><b>${esc(x.title)}</b><small>${words.length ? snippet(x.n, words) : `${x.by ? NAMES[x.by] : 'Your note'}${last === 'Today' || last === 'Yesterday' ? `, ${hour(x.at)}` : ''}`}</small></button>`).join('')
    || `<p class="empty">${words.length || find.by !== 'all' ? 'Nothing found. Try one shorter word.' : 'Every topic you ask about is kept here.'}</p>`}${items.length > find.most ? `<button class="pill" data-nk="older">${items.length - find.most} older</button>` : ''}`;
}
const start_ = () => `<section class="hello"><h2>What do you want to understand?</h2><p>Ask anything. You get it from zero, with moving drawings. Paste a coding problem, and an example runs through the code line by line.</p><div class="ideas">${IDEAS.map((x) => `<button class="pill" data-nk="idea">${x}</button>`).join('')}</div></section>
  ${list.length ? `<h3 class="when">Go on with</h3><div class="shelf">${list.slice(0, 6).map((n) => `<button data-nk="open" data-path="${esc(n.path)}"><span class="mini" aria-hidden="true"><span class="sheet">${zine(n.text, Array(9).fill({ all: true })).replace(/<(\/?)(button|a)\b/g, '<$1span')}</span></span><b>${esc(n.title)}</b><small>${tools.ago(n.mtime)}</small></button>`).join('')}</div>` : ''}
  <form class="blank" data-nk-form="new"><label>Or write it yourself <input name="title" required maxlength="80" autocomplete="off" placeholder="Name of the page"></label><button class="pill">Blank page</button></form>`;
function refind() { const t = $('.topics'); if (t) t.innerHTML = topics(); }

/* ---------- drawing the screen ---------- */
const tab = (v) => `<button data-nk="view" data-v="${v}" aria-pressed="${v === view}">${VIEWS[v]}</button>`;
function shell() {
  if (!el) return;
  const projects = tools.projects();
  el.dataset.view = doc ? view : 'home'; el.removeAttribute('data-rail');
  el.innerHTML = `<header class="nk"><h1>${doc ? `<button data-nk="home" title="All napkins">Napkin</button>` : 'Napkin'}</h1>${doc ? `<p class="name">${esc(doc.title)}</p><div class="tabs" role="group" aria-label="View">${Object.keys(VIEWS).map(tab).join('')}</div><span class="saved" role="status">Saved</span><button class="goal for-both" data-nk="topics" aria-expanded="false">Topics</button><button class="goal for-page" data-nk="clear">Clear page</button><button class="goal for-space" data-nk="wipe">Clear drawing</button><button class="goal for-space" data-nk="png" title="Save the drawing as a picture">Save picture</button><button class="goal" data-nk="obsidian">Obsidian</button><button class="goal" data-nk="remove">Delete</button>` : ''}</header>
  <div class="nk-main"><aside class="rail card" aria-label="Your topics"><button class="go" data-nk="home">New</button><input type="search" name="find" autocomplete="off" aria-label="Search your topics" placeholder="Search topics" value="${esc(find.text)}"><select name="by" aria-label="Explained by">${Object.entries(BY).map(([k, v]) => `<option value="${k}" ${k === find.by ? 'selected' : ''}>${v}</option>`).join('')}</select><nav class="topics">${topics()}</nav></aside>
  <div class="nk-side">${doc ? `<div class="nk-body" data-view="${view}"><section class="card source"><textarea aria-label="Your notes" spellcheck="true" placeholder="Write here. It turns into a zine page as you type."></textarea><div class="steps"><button class="pill" data-nk="drawit" title="A model turns these notes into a moving explanation">Explain these notes to me</button><button class="goal" data-nk="help">How to write</button></div></section><article class="card page"><div class="roll" tabindex="0" aria-label="Zine page"></div></article><section class="card space" aria-label="Drawing space"><p class="empty">Opening the drawing space…</p></section></div>` : `<div class="nk-home">${start_()}</div>`}
  <form class="nk-ask card" data-nk-form="ask"><div class="told" hidden></div><div class="row"><textarea name="ask" required maxlength="2000" rows="1" aria-label="Ask for an explanation" placeholder="${doc ? 'Ask more about this, or something new' : 'Ask anything, or paste a coding problem'}"></textarea><select name="who" aria-label="Who explains">${(tools.explainers().length ? tools.explainers() : Object.keys(NAMES)).map((k) => `<option value="${k}">${NAMES[k]}</option>`).join('')}</select><select name="about" aria-label="What it may look at"><option value="">Question only</option>${doc ? '<option value="page">This napkin</option>' : ''}${projects.map((p) => `<option value="project:${esc(p)}">Project: ${esc(p)}</option>`).join('')}</select><button class="go">Explain</button></div><p class="empty about"></p></form></div></div>`;
  const form = $('[data-nk-form=ask]'); form.who.value = localStorage.napkinWho; if (form.who.selectedIndex < 0) form.who.selectedIndex = 0; if (doc && plain(doc.text).length > 60) form.about.value = 'page'; grow(form.ask);
  about(); working();
  if (doc) { $('.source textarea').value = doc.text; paper(); if (view === 'both' || view === 'draw') openBoard(); }
}
const grow = (t) => { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight + 4, 190)}px`; };
function paper() {
  const p = $('.roll'); if (!p) return;
  const top = p.scrollTop, focus = document.activeElement?.dataset?.nap, fig = document.activeElement?.closest?.('.nap')?.dataset.i;
  for (const f of films) f?.stop(); films = [];
  p.innerHTML = `<div class="sheet">${zine(doc.text, steps) || '<p class="empty">An empty napkin. Write something, or ask for an explanation below.</p>'}</div>`; p.scrollTop = top;
  const all = napkinsIn(doc.text);
  p.querySelectorAll('.nap').forEach((x) => {
    const i = +x.dataset.i, box = x.querySelector('.film'), n = all[i], v = steps[i] ??= {}; if (!box || !n) return;
    films[i] = film(box, n, { at: v.step ?? 0, asTree: !v.array, onStep: (k) => { v.step = k; return told(n.steps[k]); } });
  });
  if (focus && fig) p.querySelector(`.nap[data-i="${fig}"] [data-nap="${focus}"]:not(:disabled)`)?.focus({ preventScroll: true });
}
function setText(text) { doc.text = text; const t = $('.source textarea'); if (t && t.value !== text) t.value = text; paper(); texts.touch(); }
function setView(v) {
  view = v; localStorage.napkinView = v; el.removeAttribute('data-rail'); $('[data-nk=topics]')?.setAttribute('aria-expanded', false); $('.nk-body').dataset.view = el.dataset.view = v; for (const b of el.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', b.dataset.v === v);
  if (v === 'both' || v === 'draw') openBoard(); else paper();
}

/* ---------- the drawing space (Excalidraw) ---------- */
let opening = null;
const openBoard = () => {
  if (board && boardFor === doc.path) { dispatchEvent(new Event('resize')); return Promise.resolve(board); }
  return opening ??= (async () => {
    const d = doc, space = $('.space');
    window.EXCALIDRAW_ASSET_PATH = '/vendor/excalidraw/';
    if (!document.querySelector('link[href$="draw.css"]')) await new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/vendor/excalidraw/draw.css'; l.onload = ok; l.onerror = () => no(new Error('The drawing space did not load.')); document.head.prepend(l); });
    const { mount } = await import('/vendor/excalidraw/draw.js');
    if (doc !== d || !space.isConnected) return null;             // another napkin was opened meanwhile
    space.innerHTML = '<div class="canvas"></div>'; boardFor = d.path;
    board = mount(space.firstChild, { scene: d.scene, dark, say: tools.toast, onChange: (text) => { if (doc !== d) return; d.sceneText = text; d.scene = null; scenes.touch(); } });
    return board;
  })().catch((e) => { tools.toast(e.message); return null; }).finally(() => { opening = null; });
};
function closeBoard() { if (board && doc?.sceneText) doc.scene = JSON.parse(doc.sceneText); board?.close(); board = null; boardFor = ''; }

/* ---------- explanations ---------- */
const job = () => { try { return JSON.parse(localStorage.napkinJob || 'null'); } catch { return null; } };
function bar(html) { const b = $('.told'); if (b) { b.hidden = !html; b.innerHTML = html; } }
function about() {
  const f = $('[data-nk-form=ask]'); if (!f) return;
  const name = NAMES[f.who.value], to = WHO[f.who.value][1], v = f.about.value;
  $('.about').textContent = v.startsWith('project:') ? `${name} gets this project's file names, README and up to 14 source files. They go to ${to}. Files that look secret are left out.` : v ? `${name} gets your question and the text of this page. They go to ${to}.` : `${name} gets only your question. It goes to ${to}.`;
}
async function start(body) {
  if (job()) throw new Error('One explanation is already being drawn.');
  const { shown, ...sent } = body, r = await tools.post('/api/explain', sent);
  localStorage.napkinJob = JSON.stringify({ id: r.job, who: body.who, body, to: doc?.path ?? null, from: Date.now(), sent: r.sent }); last = null; working();
}
function working() {
  const j = job(); $('.nk-ask')?.classList.toggle('busy', !!j);
  if (j) { if (!$('.told [data-nk=stop]')) bar(`<p><b>${NAMES[j.who]} is preparing it</b> <span class="sec"></span>${j.sent?.length ? `<small>It got ${esc(j.sent.join(', '))}</small>` : ''}</p><button class="pill" data-nk="stop">Stop</button>`); const s = $('.sec'); if (s) s.textContent = `${Math.round((Date.now() - j.from) / 1000)} s`; }
  else if (last) bar(`<p>${NAMES[last.who]} explained “${esc(last.title)}”.</p><button class="pill solid" data-nk="keep">Keep</button><button class="pill" data-nk="again">Try again</button><button class="pill" data-nk="away">Throw away</button>`);
}
const section = (n, text) => `${text.trim() ? `${text.trimEnd()}\n\n` : ''}${text.trim() ? '##' : '#'} ${n.title}\n${fence(n)}\n`;
// Runs all the time, so an explanation also arrives while you are on another screen.
let polling = false;
setInterval(async () => {
  const j = job(); if (!j || !tools) return;
  working(); if (polling || Math.round((Date.now() - j.from) / 1000) % 2) return;
  polling = true;
  try {
    const r = await ask(`/api/job?id=${j.id}`); if (r.state === 'working') return;
    delete localStorage.napkinJob;
    if (r.state === 'failed') { if (el) { working(); bar(`<p>${esc(NAMES[j.who])}: ${esc(r.error)}</p><button class="pill solid" data-nk="retry">Try again</button><button class="pill" data-nk="keep">Close</button>`); last = { ...j, failed: true }; } else tools.toast(`${NAMES[j.who]}: ${r.error}`); return; }
    const d = new Date(); await deliver(j, { by: j.who, asked: j.body.shown ?? (j.body.draw ? 'Explain my notes' : j.body.ask), on: new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), ...r.napkin, follow: !!r.napkin.follow });
  } catch (e) { if (e.status === 404) { delete localStorage.napkinJob; bar(''); working(); tools.toast('The explanation was lost because Hideout restarted. Ask again.'); } }
  finally { polling = false; }
}, 1000);
// A question that goes on from the open napkin is added to it. A new topic gets its own.
async function deliver(j, n) {
  let path = n.follow ? j.to : null, before = '';
  if (path && doc?.path === path) { before = doc.text; setText(section(n, before)); }
  else if (path) { const d = await ask(`/api/napkin?path=${encodeURIComponent(path)}`); before = d.text; await tools.post('/api/napkin-save', { path, text: section(n, before), hash: d.hash }); }
  else { const r = await tools.post('/api/napkin-new', { title: n.title, text: section(n, '') }); path = r.path; if (el && (doc?.path ?? null) === j.to) await open(path); }
  last = { ...j, title: n.title, path, fresh: !before, added: section(n, before).slice(before.trim() ? before.trimEnd().length : 0) };
  if (el && doc?.path === path) { if (view === 'write' || view === 'draw') setView('both'); const i = napkinsIn(doc.text).length - 1, d = doc; reading = i; paper(); working(); opening_(i, d); }
  else tools.toast(`${NAMES[j.who]} explained “${n.title}”. It is in Napkin.`);
  refill(); tools.done(!!el && doc?.path === path); working();
}
// First you read the one sentence, then the page glides to the film and it starts. Unless you already do something yourself.
function opening_(i, d) {
  const nap = $(`.nap[data-i="${i}"]`), roll = $('.roll'); if (!nap) return;
  (nap.previousElementSibling ?? nap).scrollIntoView({ block: 'start' }); const f = films[i], at = roll.scrollTop, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (!f || calm) return;
  setTimeout(() => { if (doc !== d || films[i] !== f || !roll.isConnected || Math.abs(roll.scrollTop - at) > 4 || f.at || f.playing) return; nap.querySelector('.film').scrollIntoView({ block: 'center', behavior: 'smooth' }); f.start(); }, 1400 + nap.querySelector('.idea').textContent.split(' ').length * 200);
}
async function throwAway() {
  if (last.fresh) { if (doc?.path === last.path) { texts.stop(); scenes.stop(); doc = null; } await tools.post('/api/napkin-remove', { path: last.path }); if (!doc) await home(); }
  else if (doc?.path === last.path && doc.text.includes(last.added.trim())) setText(`${doc.text.replace(last.added.trim(), '').trimEnd()}\n`);
}
let undo = null;
const undoable = (text, back) => { last = null; undo = back; bar(`<p>${text}</p><button class="pill solid" data-nk="undo">Undo</button><button class="pill" data-nk="keep">Close</button>`); };
const EMPTY = '{"type":"excalidraw","version":2,"source":"hideout","elements":[],"appState":{},"files":{}}';
function setDrawing(text) { closeBoard(); doc.scene = JSON.parse(text); doc.sceneText = text; $('.space').innerHTML = '<p class="empty">Opening the drawing space…</p>'; scenes.touch(); if (view === 'both' || view === 'draw') openBoard(); }

const HELP = `# How to write\n\n## Big words\nStart a line with **#** for a title and **##** for a part.\n\nTwo stars make a word **bright**. One star makes it *lean*.\n\n## Boxes with arrows\nWrite a line like \`Type -> Check -> Save\`\n\nType -> Check -> Save\n\n## Side notes\n> Start a line with > for a note in the margin.\n\n> [!tip] A box\n> Write [!tip], [!warning] or [!question] after the >\n\n## Lists\n1. Numbers\n2. Make steps\n\n- [x] Boxes can be ticked\n- [ ] with - [ ]`;
const DO = {
  home,
  older() { find.most += 60; refind(); },
  clear() { const before = doc.text, d = doc; steps = []; setText(`# ${doc.title}\n\n`); undoable('The page is empty now.', () => { if (doc === d) setText(before); }); },
  wipe() { const before = doc.sceneText ?? (doc.scene && JSON.stringify(doc.scene)), d = doc; if (!before || !JSON.parse(before).elements.some((x) => !x.isDeleted)) throw new Error('There is no drawing on this napkin.'); setDrawing(EMPTY); undoable('The drawing is empty now.', () => { if (doc === d) setDrawing(before); }); },
  async remove() { const { path, title } = doc; await flush(); closeBoard(); doc = null; await tools.post('/api/napkin-remove', { path }); await home(); undoable(`“${esc(title)}” is in the trash of your notes folder.`, async () => { await tools.post('/api/napkin-restore', { path }); await open(path); }); },
  async undo() { const back = undo; undo = null; bar(''); await back?.(); },
  async anew(b) { await start({ who: $('[data-nk-form=ask]').who.value, ask: b.dataset.ask }); },
  async more(b) { const n = napkinsIn(doc.text)[+b.closest('.nap').dataset.i]; await start({ who: $('[data-nk-form=ask]').who.value, ask: b.dataset.ask, page: plain(`${fence(n)}`), ...(b.classList.contains('next') ? {} : { shown: b.textContent }) }); },
  async open(b) { const { path, k } = b.dataset; await open(path); if (k === 'draw') return setView('draw'); if (k === undefined) return; reading = +k; refind(); if (view === 'draw' || view === 'write') setView('both'); el.querySelector(`.nap[data-i="${k}"]`)?.previousElementSibling?.scrollIntoView({ block: 'start' }); }, view: (b) => setView(b.dataset.v), topics: (b) => b.setAttribute('aria-expanded', el.toggleAttribute('data-rail')),
  idea(b) { const f = $('[data-nk-form=ask]'); f.ask.value = b.textContent; grow(f.ask); f.ask.focus(); },
  help(b) { b.dataset.on = b.dataset.on ? '' : '1'; b.textContent = b.dataset.on ? 'Back to my notes' : 'How to write'; if (b.dataset.on) $('.roll').innerHTML = `<div class="sheet">${zine(HELP)}</div>`; else paper(); },
  async drawit() { if (plain(doc.text).length < 20) throw new Error('Write a few lines first.'); await start({ who: $('[data-nk-form=ask]').who.value, ask: 'Draw these notes.', page: plain(doc.text), draw: true }); },
  async obsidian() { await flush(); await tools.post('/api/open', { path: doc.path }); },
  async png() {
    if (view === 'write' || view === 'read') setView('both'); const b = await openBoard(); if (!b?.count()) throw new Error('The drawing space is empty. Tap “Draw on it” under a drawing first.');
    const png = await b.png(), data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(png); });
    tools.toast(`Picture saved: ${(await tools.post('/api/picture-save', { path: doc.path, png: data })).saved}`);
  },
  async stop() { const j = job(); delete localStorage.napkinJob; bar(''); working(); if (j) await tools.post('/api/explain-stop', { id: j.id }); },
  keep() { last = null; bar(''); },
  async again() { const l = last; await throwAway(); last = null; bar(''); await start(l.body); },
  async retry() { const l = last; last = null; bar(''); await start(l.body); },
  async away() { await throwAway(); last = null; bar(''); },
  async mine() { const text = doc.text, title = doc.title; texts.stop(); bar(''); const r = await tools.post('/api/napkin-new', { title: `${title} (mine)`, text }); await open(r.path); },
  async theirs() { const p = doc.path; texts.stop(); bar(''); await scenes.flush(); doc = null; await open(p); },
};
async function nap(b) {
  const i = +b.closest('.nap').dataset.i, v = steps[i] ??= {}, n = napkinsIn(doc.text)[i], act = b.dataset.nap, f = films[i]; if (!n) return;
  if (f && act in f) return f[act]();
  if (act === 'go') return f.to(+b.dataset.n);
  if (act === 'big') return big(b.closest('.film'));
  if (act === 'all') v.all = !v.all; if (act === 'answer') v.answer = true; if (act === 'array') v.array = !v.array;
  if (act !== 'draw') return paper();
  setView('both'); const space = await openBoard(); if (!space) return;
  const chosen = v.all ? n.steps.filter((s) => s.figure) : [n.steps.slice(0, (v.step ?? 0) + 1).findLast((s) => s.figure) ?? n.steps.find((s) => s.figure)];
  await space.add((at) => { let y = at.y; return chosen.flatMap((s) => { const say = { type: 'text', x: at.x, y, text: s.say.replace(/(.{1,64})(\s|$)/g, '$1\n').trim(), fontSize: 16, fontFamily: 5, strokeColor: '#4a4740' }, rows = say.text.split('\n'), lines = rows.length, r = toShapes(full(n, s), { x: 0, y: y + 14 + lines * 20 }, s.figure.heap && !v.array), shift = at.x + Math.max(0, (Math.max(...rows.map((l) => wide(l, 16))) - r.width) / 2); r.shapes.forEach((x) => { x.x += shift; }); y += 34 + lines * 20 + r.height + 50; return [say, ...r.shapes]; }); });
}

// The film fills the window. It lies on top of everything, also in the Glass look.
function big(box, on = !box.hasAttribute('popover')) {
  if (on) { box.setAttribute('popover', 'manual'); box.showPopover(); box.focus(); } else if (box.hasAttribute('popover')) { box.hidePopover(); box.removeAttribute('popover'); box.querySelector('[data-nap=big]').focus(); }
  const b = box.querySelector('[data-nap=big]'); b.title = on ? 'Back to the page' : 'Full screen'; b.setAttribute('aria-label', b.title);
}

/* ---------- what the dashboard calls ---------- */
export function mount(stage, t) {
  el = stage; tools = t; dark = t.dark();
  el.onclick = (e) => { const b = e.target.closest('[data-nk], [data-nap]'); if (b) guard(() => (b.dataset.nap ? nap(b) : DO[b.dataset.nk](b))); };
  document.onkeydown = (e) => {   // on the whole page: Safari gives a clicked button no focus
    if (!el || e.defaultPrevented) return;
    if (e.target.name === 'ask' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); return; }
    if (e.target.closest('input, textarea, select, .space')) return;
    const box = e.target.closest('.film') ?? $('.film:popover-open') ?? (el.querySelectorAll('.film').length === 1 ? $('.film') : null), f = box && films[+box.closest('.nap').dataset.i]; if (!f || e.metaKey || e.ctrlKey || e.altKey) return;
    const act = { ArrowRight: f.next, ArrowLeft: f.back, Escape: () => big(box, false), f: () => big(box), ' ': e.target.closest('button') ? null : f.play }[e.key]; if (act) { e.preventDefault(); act(); }
  };
  el.oninput = (e) => { if (e.target.name === 'ask') { grow(e.target); return; } if (e.target.name === 'find') { find.text = e.target.value; find.most = 40; refind(); return; } if (e.target.matches('.source textarea')) { doc.text = e.target.value; paper(); texts.touch(); } };
  el.onchange = (e) => { if (e.target.name === 'by') { find.by = e.target.value; refind(); return; } if (e.target.name === 'who') localStorage.napkinWho = e.target.value; if (e.target.closest('[data-nk-form=ask]')) about(); };
  el.onsubmit = (e) => {
    const f = e.target; if (!f.dataset.nkForm) return; e.preventDefault();
    guard(async () => {
      if (f.dataset.nkForm === 'new') { view = 'write'; localStorage.napkinView = view; await create(f.title.value.trim() || 'Napkin'); const t = $('.source textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); return; }
      const v = f.about.value; await start({ who: f.who.value, ask: f.ask.value, ...(v === 'page' && { page: plain(doc.text) }), ...(v.startsWith('project:') && { project: v.slice(8) }) }); f.ask.value = ''; grow(f.ask);
    });
  };
  el.innerHTML = '<header class="nk"><h1>Napkin</h1></header>';
  guard(() => (localStorage.napkin ? open(localStorage.napkin).catch(home) : home()));
}
export function leave() { if (!el) return; const going = doc ? flush().catch(() => tools.toast('The last change of your napkin is not saved.')) : null; closeBoard(); for (const f of films) f?.stop(); films = []; delete el.dataset.view; el.removeAttribute('data-rail'); el.onclick = el.oninput = el.onchange = el.onsubmit = document.onkeydown = null; el = null; going?.finally(() => { if (!el) doc = null; }); }
export function theme(d) { if (d !== dark) { dark = d; board?.theme(d); } }
// Opens one napkin, from a search somewhere else in Hideout.
export const show = (path) => { localStorage.napkin = path; if (el) guard(() => open(path)); };
export const askAbout = (text) => { const f = $('[data-nk-form=ask]'); if (f) { f.ask.value = text; grow(f.ask); f.ask.focus(); } };
addEventListener('pagehide', () => {                              // the window closes: send what is left without waiting
  if (!doc) return; const send = (url, body) => fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Dark-Hour': '1' }, body: JSON.stringify(body) }).catch(() => {});
  if (texts.waiting) send('/api/napkin-save', { path: doc.path, text: doc.text, hash: doc.hash }); if (scenes.waiting && doc.sceneText) send('/api/drawing-save', { path: doc.path, scene: doc.sceneText });
});
