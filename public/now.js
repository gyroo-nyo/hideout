// "What now?": how long you are free, one thing that fits, and what to watch out for. Simple rules, no guessing.
// The page and the menu bar both use this, so it only takes the state of /api/state and a time.
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (s) => new Date(`${s}T00:00`);
const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return ymd(d); };
const hm = (d) => { const x = new Date(d); return `${pad(x.getHours())}:${pad(x.getMinutes())}`; };
export const span = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);

// No classes on a holiday or after the term. A day that was read from the college goes before the weekly timetable.
export const classesOn = ({ college: c }, d) => (c.holidays[d] || (c.term && d > c.term.end) ? [] : (c.days[d] || c.classes.filter((x) => x.day === day(d).getDay())).map((x) => ({ id: x.id, title: x.name, start: `${d}T${x.from}`, end: `${d}T${x.to}`, location: x.room, calendar: 'college', allDay: false, lesson: true })));
// One row per subject: how safe is it against the minimum. Whole numbers only, so 75% is never 74.99.
export function subjects(S) {
  const c = S.college, all = new Map(), min = S.goals.attendance, get = (n) => { const k = n.toLowerCase(); if (!all.has(k)) all.set(k, { name: n, went: 0, held: 0 }); return all.get(k); };
  for (const x of c.classes) get(x.name);
  // Totals that stop before this term began belong to the last one.
  for (const [n, [a, b, from]] of Object.entries(c.before)) if (!(c.term?.start && c.erp?.names?.includes(n) && from <= c.term.start)) Object.assign(get(n), { went: a, held: b, from });
  for (const [date, d] of Object.entries(c.marks)) for (const m of Object.values(d)) { const x = get(m.name); if ((x.from && date < x.from) || c.holidays[date]) continue; x.held++; if (m.went) x.went++; }
  // Every class that is still to come until the last day of term. A day that is already in the college's total is not counted again.
  for (let d = S.today, n = 0; c.term && d <= c.term.end && n <= 400; d = plus(d, 1), n++) for (const l of classesOn(S, d)) if (!c.marks[d]?.[l.id]) { const x = get(l.title); if (!x.from || d >= x.from) x.rest = (x.rest || 0) + 1; }
  return [...all.values()].map((x) => {
    const need = Math.max(0, Math.ceil(min * (x.held + (x.rest || 0)) / 100 - 1e-9) - x.went), ok = x.went * 100 >= min * x.held;
    return { ...x, leave: x.rest ? x.rest - need : null, need, ok, pct: x.held ? Math.floor(x.went * 100 / x.held) : null, left: !x.held ? null : ok ? Math.floor((x.went * 100 - min * x.held) / min) : Math.ceil((min * x.held - x.went * 100) / (100 - min)) };
  }).sort((a, b) => (a.held ? 0 : 1) - (b.held ? 0 : 1) || a.ok - b.ok || (a.ok ? a.left - b.left : b.left - a.left));
}

// "Solve two · 40 min (Log)": what to do is the title, the rest is small print.
export const parts = (text) => { const [, main, note] = /^(.*?)(?:\s*\(([^()]*)\))?$/s.exec(text.trim()), [head, ...more] = main.split(' · '); return head ? { head, more: [...more, ...(note ? [note] : [])] } : { head: text, more: [] }; };
// "40 min" or "1.5 h" written in a task says how long it takes.
export function minutesOf(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*(min|m|hours?|hrs?|h)\b/i.exec(text), n = m && parseFloat(m[1].replace(',', '.')) * (/^m/i.test(m[2]) ? 1 : 60);
  return n >= 5 && n <= 240 ? Math.round(n) : 25;
}
export function whatNow(S, now = new Date()) {
  const timed = [...S.events, ...[0, 1, 2, 3, 4, 5, 6].flatMap((n) => classesOn(S, plus(S.today, n)))].filter((e) => !e.allDay).sort((a, b) => new Date(a.start) - new Date(b.start));
  const on = timed.filter((e) => new Date(e.start) <= now && new Date(e.end) > now).at(-1), next = timed.find((e) => new Date(e.start) > now);
  const mins = next ? Math.ceil((new Date(next.start) - now) / 6e4) : Infinity, soon = next && (mins <= 60 || ymd(new Date(next.start)) === S.today);
  const free = on ? `${on.title} until ${hm(on.end)}` : soon ? `Free for ${span(mins)}` : 'Nothing else planned today';

  const inNote = new Set(S.tasks.today.map((t) => t.text)), open = (list) => list.filter((t) => !t.done && !inNote.has(t.text));
  const all = [
    ...S.tasks.today.filter((t) => !t.done).map((t) => [t.text, 'One of your targets today']),
    ...S.problems.filter((p) => p.due && p.due <= S.today).sort((a, b) => a.due.localeCompare(b.due)).map((p) => [`Revise ${p.name}`, 'Due for revision']),
    ...open(S.tasks.last).map((t) => [t.text, 'Left from your last day']),
    ...open(S.tasks.week).map((t) => [t.text, 'From this week']),
    ...open(S.tasks.apply).map((t) => [t.text, 'From Where to apply']),
  ].map(([text, why]) => { const { head, more } = parts(text); return { text: head, why: [why, ...more].join(', '), min: minutesOf(text) }; });
  // Five minutes to get there. What does not fit comes later, what is too long gets a shorter start.
  const room = on ? 0 : mins - 5, fits = all.filter((x) => x.min <= room);
  const todo = room < 15 ? [] : (fits.length ? fits : all).map((x) => ({ ...x, min: Math.min(x.min, 90, Math.floor(room / 5) * 5) }));

  const watch = [], rest = timed.filter((e) => ymd(new Date(e.start)) === S.today && new Date(e.end) > now);
  rest.forEach((a, i) => { for (const b of rest.slice(i + 1)) if (new Date(b.start) < new Date(a.end)) watch.push({ hot: true, text: `${b.title} at ${hm(b.start)} overlaps ${a.title}` }); });
  const rows = new Map(subjects(S).map((x) => [x.name, x])), told = new Set();
  for (const l of rest.filter((e) => e.lesson && !S.college.marks[S.today]?.[e.id])) {
    const x = rows.get(l.title); if (!(x?.held || x?.rest) || told.has(l.title)) continue; told.add(l.title);
    const can = x.ok ? x.leave ?? x.left : 0;
    watch.push(can > 0 ? { text: `You can skip ${l.title} today, ${can} left${x.leave === null ? '' : ' this semester'}` } : { hot: true, text: `Do not miss ${l.title} today${x.held ? `, you are at ${x.pct}%` : ''}` });
  }
  for (const d of S.deadlines) {
    const closes = Math.round((day(d.end) - day(S.today)) / 864e5), n = d.start <= S.today ? closes : Math.round((day(d.start) - day(S.today)) / 864e5);
    if (closes >= 0 && n <= 7) watch.push({ hot: n <= 2, text: `${d.title} ${d.start > S.today && d.start !== d.end ? 'opens' : 'closes'} ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}` });
  }
  const late = S.apps.reminders.on ? (S.apps.reminders.items || []).filter((r) => !r.done && r.due && r.due.slice(0, 10) < S.today).length : 0;
  if (late) watch.push({ text: `${late} late ${late === 1 ? 'reminder' : 'reminders'}` });
  watch.sort((a, b) => !!b.hot - !!a.hot);
  // The menu bar stays quiet until something is near.
  const bar = on ? `${on.title} until ${hm(on.end)}` : mins <= 180 ? `${hm(next.start)} ${next.title}` : '';
  return { free, state: on ? 'busy' : room < 15 ? 'ready' : '', next: next ? { title: next.title, at: `${ymd(new Date(next.start)) === S.today ? '' : `${new Date(next.start).toLocaleDateString('en-GB', { weekday: 'long' })} `}${hm(next.start)}`, where: (next.location || '').length > 40 ? next.location.split(/[,\n]/)[0].slice(0, 40) : next.location || '', url: next.url || '' } : null, todo, watch, bar };
}
