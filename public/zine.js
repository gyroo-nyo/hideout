// Plain notes in, zine page out. Everything is escaped first, so a note can never put its own HTML on the page.
import { WHO, check, drawFigure, full, tell } from './figure.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function inline(text) {
  const kept = [], hold = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  return esc(text.replace(/\u0000/g, ''))
    .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => hold(`<a href="${u}" target="_blank" rel="noreferrer">${t}</a>`))
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, a, u) => a + hold(`<a href="${u}" target="_blank" rel="noreferrer">${u.replace(/^https?:\/\//, '')}</a>`))
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '<b>$1</b>')
    .replace(/(\*\*|==)(?=\S)(.+?)\1/g, '<mark>$2</mark>').replace(/(^|[\s(])[*_](?=\S)(.+?)[*_](?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>')
    .replace(/-&#62;/g, '→').replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}
// "Type -> Check -> Save" on a line of its own becomes drawn boxes with arrows.
const STEP = /\s*(?:->|→)\s*/;
const isFlow = (l) => STEP.test(l) && !/^[-*>#|\d]/.test(l.trim()) && l.split(STEP).length > 1 && l.split(STEP).every((p) => p.trim() && p.trim().length <= 60);
function flow(parts) {
  const nodes = parts.map((p, i) => ({ id: String(i), label: p.trim() }));
  return `<div class="figure">${drawFigure({ kind: 'flow', nodes, edges: nodes.slice(1).map((n, i) => ({ from: String(i), to: n.id, label: '' })), marks: ['0'], direction: 'right' })}</div>`;
}
const CALL = { note: 'Note', tip: 'Tip', warning: 'Careful', important: 'Important', question: 'Question', example: 'Example', todo: 'To do' };

/* A drawn explanation. The film is drawn by film.js on the Napkin screen; here it stands still on its first picture.
   `view` keeps the step, the answer and the picture you chose. */
const SIGN = { back: 'M30 10L14 24l16 14', next: 'M18 10l16 14-16 14', play: 'M15 8l24 16-24 16z', pause: 'M16 9v30M32 9v30', again: 'M38 24a14 14 0 1 1-5-11M34 4v10H24', big: 'M6 17V6h11M31 6h11v11M42 31v11H31M17 42H6V31' };
export const sign = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${SIGN[k]}"/></svg>`;
// The caption of a step, and below it the same thing explained in full.
export const told = (s) => `${inline(s.say)}${s.more ? `<small class="deeper">${inline(s.more)}</small>` : ''}`;
export function napkinHtml(n, i, view = {}) {
  const at = Math.min(view.step ?? 0, n.steps.length - 1), heap = n.steps.some((s) => s.figure?.heap), tree = heap && !view.array, drawn = !!n.code || n.steps.some((s) => s.figure);
  const code = (s) => (n.code ? drawFigure({ kind: 'code', lines: n.code.map((l) => l.text), now: (s.line || 0) - 1, vars: s.vars, out: s.out }) : '');
  const step = (s, k) => `<section class="step"><p class="say"><b>${k + 1}</b><span>${told(s)}</span></p>${s.figure || s.line ? `<div class="figure" role="img" aria-label="${esc(tell(full(n, s)))}">${s.line ? code(s) : ''}${s.figure ? drawFigure(full(n, s), 660, tree && s.figure.heap) : ''}</div>` : ''}</section>`;
  const button = (act, label, cls = '') => `<button class="pill ${cls}" data-nap="${act}">${label}</button>`, round = (act, label, signs = [act]) => `<button class="round ${act}" data-nap="${act}" aria-label="${label}" title="${label}">${signs.map(sign).join('')}</button>`;
  const film = () => `<div class="film${n.code ? ' coded' : ''}${n.steps.some((s) => s.more) ? ' deep' : ''}" tabindex="-1"><div class="stage" role="img">${n.code ? '<svg class="fig prog"></svg>' : ''}${n.steps.some((s) => s.figure) ? '<svg class="fig pic"></svg>' : ''}</div><p class="say" aria-live="polite"><b>${at + 1}</b><span>${told(n.steps[at])}</span></p>
    <div class="deck">${round('back', 'Back')}${round('play', 'Play', ['play', 'pause', 'again'])}${round('next', 'Next')}<div class="dots">${n.steps.map((_, k) => `<button data-nap="go" data-n="${k}" aria-label="Step ${k + 1}"></button>`).join('')}</div>${round('big', 'Full screen')}</div></div>`;
  return `<figure class="nap" data-i="${i}">${n.asked ? `<p class="asked"><span>${esc(n.asked)}</span></p>` : ''}<p class="idea">${inline(n.idea)}</p>    ${!n.steps.length ? '' : drawn && !view.all ? film() : n.steps.map(step).join('')}
    ${drawn ? `<div class="walk">${button('all', view.all ? 'Play it' : 'All steps on one page')}${heap ? button('array', view.array ? 'Show the tree' : 'Show the array') : ''}${n.steps.some((s) => s.figure) ? button('draw', 'Draw on it') : ''}</div>` : ''}
    ${n.read.length ? `<div class="tale">${n.steps.length ? '<h4>The whole explanation</h4>' : ''}${n.read.map((r) => `${r.head ? `<h5>${inline(r.head)}</h5>` : ''}<p>${inline(r.text)}</p>`).join('')}</div>` : ''}
    ${n.like ? `<div class="like"><h4>Think of it like this</h4><p>${inline(n.like)}</p></div>` : ''}${n.words.length ? `<div class="words"><h4>New words</h4><dl>${n.words.map((w) => `<div><dt>${inline(w.word)}</dt><dd>${inline(w.means)}</dd></div>`).join('')}</dl></div>` : ''}${n.exact ? `<div class="exact"><h4>For the exam</h4><p>${inline(n.exact)}</p></div>` : ''}
    ${n.question ? `<div class="ask"><h4>Check yourself</h4><p>${inline(n.question)}</p>${view.answer ? `<p class="answer">${inline(n.answer)}</p>` : button('answer', 'Show the answer')}</div>` : ''}
    ${n.by ? `<div class="onward">${n.steps.length && !n.read.length && n.asked ? `<button class="pill again" data-nk="anew" data-ask="${esc(n.asked)}">Explain it again, the new way</button>` : ''}${n.steps.length ? `<button class="pill" data-nk="more" data-ask="I still do not get it. Explain it again in a simpler way, with a different everyday comparison and smaller steps.">Simpler</button><button class="pill" data-nk="more" data-ask="Show me the same thing with a completely different example.">Another example</button>` : ''}${n.next.map((q) => `<button class="pill next" data-nk="more" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div><figcaption>${WHO[n.by][0]}${n.on ? `, ${new Date(n.on).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}</figcaption>` : ''}</figure>`;
}
export const fence = (n) => { const { steps, ...rest } = n; return `\`\`\`napkin\n{${Object.entries(rest).map(([k, v]) => `"${k}":${JSON.stringify(v)},\n`).join('')}"steps":[\n${steps.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n\`\`\``; };
const read = new Map();   // finding the way of every wire takes a moment, and the page asks for the same napkin often
export function napkinsIn(text) {
  const out = [];
  text.replace(/^```napkin\n([\s\S]*?)\n```$/gm, (_, j) => { if (!read.has(j)) { if (read.size > 200) read.clear(); let n = null; try { n = check(JSON.parse(j)); } catch { /* not a napkin */ } read.set(j, n); } out.push(read.get(j)); });
  return out;
}
// The notes without drawing data, to give to a model.
export const plain = (text) => { const all = napkinsIn(text); let i = 0; return text.replace(/^```napkin\n[\s\S]*?\n```$/gm, () => { const n = all[i++]; return n ? `(${n.asked ? `asked: ${n.asked} ` : ''}drawn: ${n.idea} ${n.like} ${n.read.map((r) => `${r.head}: ${r.text}`).join(' ')} ${n.steps.map((s) => `${s.say}${s.more ? ` ${s.more}` : ''}${s.figure ? ` [${tell(full(n, s))}]` : ''}`).join(' ')} ${n.words.map((w) => `${w.word}: ${w.means}`).join(' ')}${n.code ? `\nCode:\n${n.code.map((l) => l.text).join('\n')}\n` : ''})` : ''; }).trim(); };

export function zine(text, views = []) {
  const lines = text.replace(/\r/g, '').split('\n'), out = []; let i = 0, naps = 0, title = false;
  const until = (test) => { const from = i; while (i < lines.length && test(lines[i])) i++; return lines.slice(from, i); };
  while (i < lines.length) {
    const l = lines[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (m = /^(```|~~~)\s*([\w+#-]*)\s*$/.exec(l)) {
      i++; const body = until((x) => x.trim() !== m[1]).join('\n'); i++;
      if (m[2] !== 'napkin') { out.push(`<pre><code>${esc(body)}</code></pre>`); continue; }
      const k = naps++; try { out.push(napkinHtml(check(JSON.parse(body)), k, views[k])); } catch (e) { out.push(`<div class="call"><h4>Broken drawing</h4><p>${esc(e.message)}. The text is safe in the note.</p></div>`); }
      continue;
    }
    if (m = /^(#{1,6})\s+(.+?)\s*#*$/.exec(l)) { i++; const n = m[1].length; out.push(n === 1 && !title ? `<h1><span>${inline(m[2])}</span></h1>` : n <= 2 ? `<h2><span>${inline(m[2])}</span></h2>` : `<h3>${inline(m[2])}</h3>`); title ||= n === 1; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { i++; out.push('<hr>'); continue; }
    if (/^>/.test(l)) {
      const q = until((x) => /^>/.test(x)).map((x) => x.replace(/^>\s?/, '')), c = /^\[!(\w+)\][-+]?\s*(.*)$/.exec(q[0]);
      out.push(c ? `<div class="call ${esc(c[1].toLowerCase())}"><h4>${inline(c[2] || CALL[c[1].toLowerCase()] || c[1])}</h4>${q.slice(1).filter(Boolean).map((x) => `<p>${inline(x.replace(/^[-*]\s/, '• '))}</p>`).join('')}</div>` : `<p class="margin">${q.filter(Boolean).map(inline).join('<br>')}</p>`); continue;
    }
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] ?? '')) {
      const rows = until((x) => /^\s*\|/.test(x)).map((r) => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|'))));
      out.push(`<div class="table"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    if (item.test(l)) {
      const rows = until((x) => item.test(x) || (/^\s{2,}\S/.test(x))), num = /\d/.test(item.exec(l)[2]), li = [];
      for (const r of rows) { const p = item.exec(r); if (p) li.push([Math.min(3, Math.floor(p[1].replace(/\t/g, '  ').length / 2)), p[3]]); else if (li.length) li.at(-1)[1] += ` ${r.trim()}`; }
      let n = 0; out.push(`<${num ? 'ol' : 'ul'}>${li.map(([d, t]) => { const box = /^\[([ xX])\]\s+(.*)$/.exec(t); if (!d) n++; return `<li class="d${d} ${box ? (box[1] === ' ' ? 'todo' : 'todo done') : ''}" ${num && !d ? `data-n="${n}"` : ''}>${inline(box ? box[2] : t)}</li>`; }).join('')}</${num ? 'ol' : 'ul'}>`); continue;
    }
    if (isFlow(l)) { i++; out.push(flow(l.split(STEP))); continue; }
    const para = until((x) => x.trim() && !/^(#{1,6}\s|>|```|~~~|\s*\||\s*([-*+]|\d+[.)])\s)/.test(x) && !isFlow(x));
    out.push(`<p>${(para.length ? para : [lines[i++]]).map(inline).join('<br>')}</p>`);
  }
  return out.join('\n');
}
