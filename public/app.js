import { workPage } from './work.js';
import { dailyTools } from './daily.js';
import { appearance } from './glass.js';
import { understand } from './understand.js';
import * as napkin from './napkin.js';
import { settle as slide, change, handles, moving, COLS } from './layout.js';
import { whatNow, span, classesOn as lessons, subjects as attendance } from './now.js';
import { DEFAULT, WIDGETS, OWN, ownTile, countdownForm, nameOf, least, known } from './board.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => new Date(`${s}T00:00`);                       // local midnight, never UTC
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmt = (d, o) => new Date(d).toLocaleDateString('en-GB', o);
const hm = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const ago = t => { const n = gap(ymd(new Date(t)), ymd(new Date())); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const starPath = (R, r, n = 5) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n - Math.PI / 2, q = i % 2 ? r : R; return `${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`; }).join('L') + 'Z';

const SCREENS = ['Today', 'Calendar', 'College', 'Training', 'Confidants', 'Notes', 'Napkin', 'Work'];
const STATS = {
  knowledge: ['Oblivious', 'Learned', 'Scholarly', 'Encyclopedic', 'Erudite'],
  guts: ['Milquetoast', 'Bold', 'Staunch', 'Dauntless', 'Lionhearted'],
  proficiency: ['Bumbling', 'Decent', 'Skilled', 'Masterful', 'Transcendent'],
  kindness: ['Inoffensive', 'Considerate', 'Empathetic', 'Selfless', 'Angelic'],
  charm: ['Existent', 'Head-turning', 'Suave', 'Charismatic', 'Debonair'],
};
const LEVELS = [0, 10, 30, 70, 140];                            // points for level 1..5; one habit day or gym day = 1 point
const ARCANA = ['Fool', 'Magician', 'Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers', 'Chariot', 'Justice', 'Hermit', 'Fortune', 'Strength', 'Hanged Man', 'Death', 'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'Faith', 'Councillor', 'World'];
const RANKS = [1, 2, 4, 7, 11, 16, 22, 30, 40, 55];             // days worked needed for rank 1..10

let S, screen = SCREENS.find(s => s.toLowerCase() === location.hash.slice(1)) || 'Today';
let seen = '', shown = '', cache = {}, was = {}, quiet = localStorage.quiet === '1';
let month = new Date(), picked = ymd(new Date()), note = null, found = null, gymDay = null, touched = Date.now();

// On the board, choosing an earlier day turns the tiles into that day, so a late night or a missed tick can be fixed.
const fixing = () => screen === 'Today' && picked < S.today;
const onDay = () => fixing() ? picked : S.today;
const dayName = d => d === S.today ? 'today' : fmt(day(d), { weekday: 'long' });

/* ---------- server ---------- */
let loading, writes = 0, laying = 0;
// One load at a time. If something was saved while it ran, its answer may be old, so it asks again.
const load = () => loading ??= (async () => {
  let before, fresh;
  do {
    before = writes;
    const r = await fetch('/api/state');
    if (!r.ok) throw new Error('The dashboard server had a problem.');
    fresh = await r.json();
  } while (before !== writes);
  if (S && S.today !== fresh.today && picked === S.today) picked = fresh.today;   // left open overnight
  if (S && (moving || laying)) fresh.board = S.board;                             // a tile is in your hand, or its place is still being saved
  S = fresh;
})().finally(() => { loading = null; });
async function post(path, body) {
  writes++;
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Dark-Hour': '1' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'That did not save.'), { status: r.status });
    return j;
  } finally { writes++; }
}
let toastTimer;
function toast(text) { if ($('#appearance').open) { $('#look-status').textContent = text; return; } const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4000); }
function replay(el) { el.classList.remove('run'); void el.offsetWidth; el.classList.add('run'); }
function hud(text) { $('#hud').innerHTML = `<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="${starPath(46, 21)}"/></svg>${esc(text)}`; replay($('#hud')); }
const wait = ms => new Promise(r => setTimeout(r, ms));
let audio;
function chime(notes = [196, 294]) {                            // low and short, made in code
  if (quiet) return;
  audio ??= new AudioContext();
  notes.forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .09;
    o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .52);
  });
}
// Shows the change at once, then saves it. If saving fails, the screen goes back to what is really stored.
async function mark(el, on, save) {
  delete cache[el.closest('[data-w]')?.dataset.w];              // the page no longer matches the last drawing
  el.setAttribute('aria-checked', on); el.closest('.task, .chain').classList.toggle('done', on);
  el.closest('.chain')?.querySelector('.now').classList.toggle('on', on);
  if (on) { el.classList.add('pop'); chime(); }
  try { await Promise.all([save(), on && wait(560)]); } finally { await refresh(true); }
}

/* ---------- pieces ---------- */
const tickBox = '<svg viewBox="0 0 22 22" aria-hidden="true"><path class="bx" d="M2 2.500h17.500v17H2.500z"/><path class="ck" pathLength="1" d="M5 10.500l5 6L21-1"/></svg>';
const safe = u => /^https?:\/\//i.test(u || '');
const links = t => (t.links || []).filter(l => safe(l.url)).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noreferrer">${esc(l.text || 'Open link')}</a>`).join('');
const task = (t, group, i) => `<div class="task ${t.done ? 'done' : ''}"><button class="tick" role="checkbox" aria-checked="${t.done}" aria-label="${esc(t.text)}" data-do="tick" data-group="${group}" data-i="${i}">${tickBox}</button><div><p><span>${esc(t.text)}</span></p>${links(t)}</div></div>`;
function tasks(group, empty, big) {
  const list = S.tasks[group];
  if (!list.length) return `<p class="empty">${empty}</p>`;
  return `<div class="tasks ${big ? 'big' : ''}">${list.map((t, i) => task(t, group, i)).join('')}</div>`;
}
function streak(days) {
  const set = new Set(days); let d = day(S.today), n = 0;
  if (!set.has(S.today)) d = plus(d, -1);                       // today is still open, so it doesn't break the chain
  while (set.has(ymd(d))) { n++; d = plus(d, -1); }
  return n;
}
function chain(h, n, remove) {
  const on = new Set(h.days), at = onDay(), done = on.has(at), run = streak(h.days);
  const cells = Array.from({ length: n }, (_, i) => { const d = ymd(plus(day(S.today), i - n + 1)); return `<i class="${on.has(d) ? 'on' : ''} ${d === at ? 'now' : ''}" title="${d}"></i>`; }).join('');
  return `<div class="chain"><button class="tick" role="checkbox" aria-checked="${done}" aria-label="${esc(h.name)} ${dayName(at)}" data-do="habit" data-id="${esc(h.id)}" data-done="${!done}">${tickBox}</button><div class="n"><b>${esc(h.name)}</b><small>${esc(h.stat)}${remove ? ` <button class="plain" data-do="habit-remove" data-id="${esc(h.id)}" data-name="${esc(h.name)}">Remove</button>` : ''}</small></div><div class="links" aria-hidden="true">${cells}</div><div class="streak" aria-label="${run} day streak">${run}<small> day${run === 1 ? '' : 's'}</small></div></div>`;
}
const eventsOn = d => { const a = day(d), b = plus(a, 1); return S.events.filter(e => { const s = new Date(e.start), f = new Date(e.end); return s < b && (f > a || (s >= a && +s === +f)); }).sort((x, y) => y.allDay - x.allDay || new Date(x.start) - new Date(y.start)); };
const classesOn = d => lessons(S, d), subjects = () => attendance(S);
const planOn = d => [...eventsOn(d), ...classesOn(d)].sort((x, y) => y.allDay - x.allDay || new Date(x.start) - new Date(y.start));
const dueOn = d => S.deadlines.filter(x => x.start === d || x.end === d).map(x => `${x.title}${x.start === x.end ? '' : x.start === d ? ' opens' : ' closes'}`);
const eventRow = e => `<div class="ev"><time>${e.allDay ? 'All day' : hm(e.start)}</time><div><b>${esc(e.title)}</b><small>${e.allDay ? '' : `until ${hm(e.end)}, `}${esc(e.mine ? 'added here' : e.calendar)}${e.location ? `, ${esc(e.location)}` : ''}</small>${safe(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noreferrer">Join</a>` : ''}${e.mine ? `<button class="plain" data-do="event-remove" data-id="${esc(e.id)}">Remove</button>` : ''}</div></div>`;
const onWindows = () => S.system === 'windows';
const calendarHelp = () => S.calendar.status === 'ok' ? '' : S.calendar.status === 'denied' ? '<p>macOS is blocking your calendar. Turn it on in System Settings, Privacy &amp; Security, Calendars.</p><button class="go" data-do="calendar">Connect calendar</button>' : `<p>${onWindows() ? 'No calendar yet. Add its link on the Calendar page, under Connected apps.' : 'Your Mac calendar is not connected yet.'}</p>${onWindows() ? '' : '<button class="go" data-do="calendar">Connect calendar</button>'}`;

/* ---------- connected apps ---------- */
const WHAT = { reminders: ['Apple Reminders', 'In Your Day, and you can tick them'], mail: ['Apple Mail', 'Unread count and the newest three'], music: ['Apple Music', 'Song and buttons in the Focus box'], github: ['GitHub', 'Contributions and notifications'], leetcode: ['LeetCode', 'Solved problems fill DSA by themselves'], icloudems: ['iCloudEMS', 'Timetable, attendance and holidays, read twice a day'] };
const WHAT_WINDOWS = { reminders: ['Reminders', 'In Your Day, and the tray shows them when they are due'], mail: ['Outlook', 'Unread count and the newest three. Only classic Outlook'], music: ['Music', 'The song in Spotify, Apple Music or any player, with buttons'] };
const WHAT_PHONE = ['iCloudEMS', 'Timetable, attendance and holidays, from an Android phone with a cable, when you press Sync now'];
const what = n => (n === 'icloudems' && byPhone() && WHAT_PHONE) || (onWindows() && WHAT_WINDOWS[n]) || WHAT[n], byPhone = () => onWindows() || S.college.via === 'phone';
const appState = n => { const a = S.apps[n], phone = n === 'icloudems' && byPhone(); return !a.on ? what(n)[1] : phone && a.busy ? 'Reading the phone now. Please leave it alone. The first time can take half an hour.' : phone && a.status === 'waiting' ? 'Connecting.' : phone && a.status === 'failed' && !a.error ? 'That did not work. Press Sync now to try again.' : n === 'icloudems' && a.busy ? 'Reading it now. This takes a few minutes.' : a.status === 'waiting' ? (onWindows() ? 'Connecting.' : 'Connecting. Click Allow if macOS asks.') : a.status === 'ok' ? (n === 'leetcode' ? `${S.apps.leetUser}, ${a.total} solved` : a.open === false ? 'Connected. The app is closed now.' : 'Connected') : a.error || (a.status === 'denied' ? 'macOS is blocking it. Allow Hideout in System Settings, Privacy & Security, Automation.' : 'No answer at the moment. I keep trying.'); };
const working = () => Object.keys(WHAT).filter(n => S.apps[n].on).length + (S.calendar.status === 'ok');
// Settings stay folded once they are set up. What you open stays open.
const fold = (id, title, right, body, open) => `<section class="card"><details data-fold="${id}" ${(localStorage[`fold-${id}`] ?? (open ? '1' : '')) ? 'open' : ''}><summary><h2><span>${title}</span><small>${right}</small></h2></summary>${body}</details></section>`;
const appsCard = () => fold('apps', 'Connected apps', `${working()} on`, `<div class="applist">
  ${onWindows() ? '' : `<div><p><b>Mac calendar</b><small>${S.calendar.status === 'ok' ? `Updated ${S.calendar.updatedAt ? `${ago(S.calendar.updatedAt)} at ${hm(S.calendar.updatedAt)}` : 'just now'}` : S.calendar.status === 'denied' ? 'macOS is blocking it. Allow it in System Settings, Privacy &amp; Security, Calendars.' : 'Not connected yet'}</small></p><button class="pill" data-do="calendar">${S.calendar.status === 'ok' ? 'Refresh' : 'Connect'}</button></div>
  <div><p><b>Outlook calendar</b><small>Add the account there and turn on Calendars. Its meetings then come in with your Mac calendar.</small></p><button class="pill" data-do="launch" data-n="Accounts">Open settings</button></div>`}
  ${S.calendar.links.map(l => `<div><p><b>${esc(l.name)}</b><small>${esc(l.error || 'Calendar link, read every 15 minutes')}</small></p><button class="pill" data-do="link-remove" data-id="${esc(l.id)}" data-name="${esc(l.name)}">Remove</button></div>`).join('')}
  ${Object.keys(WHAT).map(n => n === 'icloudems' && byPhone() && !S.apps[n].on ? `<div><p><b>${what(n)[0]}</b><small>${what(n)[1]}</small></p><button class="pill solid" data-do="phone-steps" data-on="on" aria-label="Set up iCloudEMS">Set up</button></div>` : `<div><p><b>${what(n)[0]}</b><small>${esc(appState(n))}</small></p><button class="pill ${S.apps[n].on ? '' : 'solid'}" data-do="app" data-n="${n}" data-t="${S.apps[n].on ? 'off' : 'on'}" aria-label="${S.apps[n].on ? 'Turn off' : 'Connect'} ${what(n)[0]}">${S.apps[n].on ? 'Turn off' : 'Connect'}</button></div>`).join('')}
  ${S.apps.music.lists?.length ? `<label>Playlist for the focus timer<select data-pick="focus-list"><option value="">None</option>${S.apps.music.lists.map(l => `<option ${l === S.apps.focusList ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}</div>
  <form data-do="calendar-link"><label style="flex-basis:100%">Add a calendar by its private link<input name="url" required autocomplete="off" spellcheck="false" placeholder="https://… .ics"></label><label>Name<input name="name" required maxlength="40" autocomplete="off" placeholder="Work"></label><button class="go">Add</button></form>
  <p class="empty">Google Calendar: Settings, your calendar, Secret address in iCal format. Outlook on the web: Settings, Calendar, Shared calendars, Publish a calendar. The link stays in Hideout's own folder.</p>`, working() < 2);
const placesCard = () => fold('places', 'Your folders', '', `<form data-do="setup" style="margin:0"><label style="flex-basis:100%">Notes, for example your Obsidian vault<input name="vault" required spellcheck="false" autocomplete="off" value="${esc(S.setup.vault)}"></label><label style="flex-basis:100%">Projects<input name="projects" spellcheck="false" autocomplete="off" value="${esc(S.setup.projects)}"></label><label>LeetCode name<input name="leetcode" maxlength="40" spellcheck="false" autocomplete="off" value="${esc(S.setup.leetcode)}"></label><button class="go">Save</button></form>
  <p class="empty">Hideout adds the few notes it needs to that folder. It changes your own notes only when you tick or write something here.</p>
  <div class="applist"><div><p><b>Appearance</b><small>Theme and Glass background</small></p><button class="pill" data-do="appearance">Customize</button></div></div>`, !S.setup.done);
const LESSON_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const collegeCard = () => fold('college', 'College timetable', S.college.classes.length ? `${S.college.classes.length} classes a week` : '', `<form data-do="timetable" style="margin:0"><label style="flex-basis:100%">One class on each line. A line like DBMS: 20/25 means you already went to 20 of 25.<textarea name="text" spellcheck="false" placeholder="Mon 9:00-9:50 DBMS, room 204&#10;Mon 10:00-10:50 Networks&#10;DBMS: 20/25">${esc([...S.college.classes.map(c => `${LESSON_DAYS[c.day]} ${c.from}-${c.to} ${c.name}${c.room ? `, ${c.room}` : ''}`), ...Object.entries(S.college.before).map(([n, [a, b]]) => `${n}: ${a}/${b}`)].join('\n'))}</textarea></label><button class="go">Save</button></form>
  <form data-do="term-end"><label>Last day of term, only if you know it better<input name="date" type="date" value="${esc(S.college.end)}"></label><button class="go">Save</button></form>
  <form data-do="attendance"><label style="flex-basis:100%">Or copy the whole attendance page in iCloudEMS and paste it here<textarea name="text" required style="min-height:64px"></textarea></label><button class="go">Read it</button></form>`, !S.college.classes.length && !Object.keys(S.college.before).length);
// iCloudEMS on an Android phone. Only what the last try proves is ticked: a phone that asks for Allow already has USB debugging on.
const PHONE_AT = { adb: [1], phone: [2, 3], allow: [3], one: [3], unlock: [4], login: [4], home: [4], app: [4], read: [5] };
let gotTool = false, toolBusy = false, toolError = '';
const viaPick = () => onWindows() || S.apps.icloudems.busy ? '' : `<fieldset class="via"><legend>Read it from</legend>${[['mac', 'This Mac'], ['phone', 'Android phone']].map(([v, n]) => `<label><input type="radio" name="via" value="${v}" data-do="via" data-t="${v}" ${S.college.via === v ? 'checked' : ''}>${n}</label>`).join('')}</fieldset>`;
function phoneSteps(a, button) {
  const need = a.busy ? '' : a.need === 'adb' && gotTool ? 'phone' : a.need, now = a.on && a.busy ? [5] : PHONE_AT[need] ?? [], before = a.on && a.status === 'ok' ? 6 : now[0] <= 5 ? now[0] : gotTool ? 2 : 1;
  const steps = [
    `<b>Get Google's phone tool</b>${before > 1 ? '' : `<button class="pill ${now[0] === 1 ? 'solid' : ''}" data-do="phone-tool" ${toolBusy ? 'disabled' : ''}>${toolBusy ? 'Installing' : 'Install'}</button>`}<small>${toolBusy ? 'This may take a minute.' : 'It comes from Google, under Google\'s terms.'} <a href="https://developer.android.com/tools/releases/platform-tools" target="_blank" rel="noreferrer">See Google's page</a></small>${toolError ? `<small class="no">${esc(toolError)}</small>` : ''}`,
    `<b>Turn on USB debugging on the phone</b><small>Open Settings, About phone, and tap “Build number” seven times. Then open Settings, System, Developer options, and turn on “USB debugging”.</small><small>The names differ a little by brand. On Xiaomi, Redmi and POCO, also turn on “USB debugging (Security settings)”.</small>`,
    '<b>Plug in the cable</b><small>The phone asks “Allow USB debugging?”. Tap Allow.</small>',
    '<b>Open iCloudEMS on the phone and log in</b><small>You do this once. Keep the phone unlocked.</small>',
    `<b>Read your classes</b>${button}<small>${button ? 'Then leave' : 'Press Sync now, then leave'} the phone alone. The first time can take half an hour.</small>`];
  return `<ol class="phone" role="list">${steps.map((t, i) => { const n = i + 1, ok = n < before, at = now.includes(n); return `<li class="${ok ? 'ok' : at ? 'at' : ''}" ${n === now[0] ? 'aria-current="step"' : ''}><i aria-hidden="true">${ok ? '<svg viewBox="0 0 22 22"><path d="M4 11l5 6L19 4"/></svg>' : n}</i><div>${t}${ok ? '<span class="sr">Done</span>' : ''}</div></li>`; }).join('')}</ol>
    <p class="empty phone-safe"><b>Stay safe.</b> USB debugging gives a connected computer wide control of the phone. Turn it off when you are not syncing, and tap Allow only for your own computer.</p>`;
}
function phoneRow() {
  const a = S.apps.icloudems, e = S.college.erp, synced = a.on && (a.status === 'ok' || a.phone), open = a.on || localStorage.phoneSteps === '1';
  const sync = `<button class="pill ${synced ? '' : 'solid'}" data-do="college-sync" ${a.busy || toolBusy ? 'disabled' : ''}>${a.busy ? 'Reading' : 'Sync now'}</button>`;
  const wrong = a.on && !a.busy && a.status === 'failed' && !(a.need === 'adb' && gotTool);
  const text = a.on && a.status === 'ok' && !a.busy && e ? `Updated ${dayName(ymd(new Date(e.at))).toLowerCase()} at ${hm(e.at)}${a.phone ? `, from ${a.phone}` : ''}` : wrong || (a.on && a.busy) ? appState('icloudems') : 'Hideout can read your timetable, attendance and holidays from an Android phone with a USB cable. It opens iCloudEMS on the phone and presses only menu buttons, arrows and days. It never types and never logs in. It reads only when you press Sync now.';
  return `<div class="pickrow"><p>iCloudEMS<small ${wrong && a.need ? 'class="no"' : ''}>${esc(text)}</small></p>${synced ? sync : a.on ? '' : `<button class="pill ${open ? '' : 'solid'}" data-do="phone-steps" data-on="${open ? 'off' : 'on'}" aria-expanded="${open}">${open ? 'Close' : 'Set up'}</button>`}</div>${viaPick()}
    ${synced && wrong && a.need ? phoneSteps(a, '') : synced ? `<details data-fold="phone" ${localStorage['fold-phone'] ? 'open' : ''}><summary class="phone-sum"><small>The steps for the phone</small></summary>${phoneSteps(a, '')}</details>` : open ? `<p class="empty phone-new">This is new and not yet tested on a real phone. Tell me what happens.</p>${phoneSteps(a, sync)}` : ''}
    ${synced ? '' : '<p class="empty phone-other">With an iPhone, type your timetable and paste your attendance under College timetable below.</p>'}`;
}
const syncRow = () => { if (byPhone()) return phoneRow(); const a = S.apps.icloudems, e = S.college.erp; return `<div class="pickrow"><p>iCloudEMS<small>${a.on ? esc(a.busy || a.status !== 'ok' || !e ? appState('icloudems') : `Updated ${dayName(ymd(new Date(e.at))).toLowerCase()} at ${hm(e.at)}${e.form ? `, ${e.form}` : ''}`) : 'Hideout can open it in the background twice a day and read your timetable, attendance and holidays. It only opens pages. It never types.'}</small></p><button class="pill ${a.on ? '' : 'solid'}" ${a.on ? `data-do="college-sync" ${a.busy ? 'disabled' : ''}` : 'data-do="app" data-n="icloudems" data-t="on"'}>${a.on ? 'Sync now' : 'Connect'}</button></div>${viaPick()}`; };
let weekAt = 0;
// Right now means: miss that many in a row and you are still at your minimum.
const termDone = () => S.college.erp && !S.college.classes.length;   // iCloudEMS plans nothing more
const leaveText = x => {
  const min = S.goals.attendance, low = x.held && !x.ok ? `below ${min}% now, ` : '';
  if (termDone() && x.held) { const n = canSkip(x); return n < 0 ? `ended ${-n} ${n === -1 ? 'class' : 'classes'} short of ${min}%` : n ? `ended with ${n} ${n === 1 ? 'skip' : 'skips'} left` : 'ended with no skips left'; }
  if (x.leave === null) return S.college.term && x.held ? `${low}no more classes planned` : !x.held ? 'no class marked yet' : x.ok ? (x.left ? 'right now' : 'do not skip the next one') : `go to the next ${x.left} first`;
  return x.leave < 0 ? `${min}% is out of reach. With all ${x.rest} left you end at ${Math.floor((x.went + x.rest) * 100 / (x.held + x.rest))}%` : `${low}go to ${x.leave ? `${x.need} of the ${x.rest}` : `all ${x.rest}`} left`;
};
// How many classes of a subject you can skip. With the end of term known it is for the whole rest of it.
const canSkip = x => termDone() ? x.held ? x.went - Math.ceil(x.held * S.goals.attendance / 100) : null : S.college.term && x.leave === null ? null : x.leave !== null ? Math.max(0, x.leave) : !x.held ? null : x.ok ? x.left : 0;
const longDay = d => fmt(day(d), { weekday: 'short', day: 'numeric', month: 'long' });
// Between two semesters there is nothing to count, so this says what the next one will allow if it is like the last one.
const semester = () => { const m = /Sem ([IVX]+)/.exec(S.college.erp?.form ?? ''), all = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'], n = m ? all.indexOf(m[1]) + 1 : 0; return { now: n ? `Semester ${n}` : 'The semester', next: n ? `Semester ${n + 1}` : 'The next one' }; };
const lastClass = () => Object.keys(S.college.days).filter(d => S.college.days[d].length && d <= S.today).sort().at(-1);
function nextPlan(rows) {
  const held = rows.reduce((n, x) => n + x.held, 0), skip = Math.floor(held * (100 - S.goals.attendance) / 100), { now, next } = semester(); if (!held) return '';
  return `<p class="empty"><b>${now} is over${lastClass() ? `. The last class was on ${longDay(lastClass())}` : ''}.</b> ${next} is not in iCloudEMS yet. ${byPhone() ? 'Press Sync now when it starts, and I count every class for you.' : 'I look for it every week, and then count every class for you.'} If it is as long as this one:</p>
    <div class="plan"><p><b class="num">${held - skip}</b>to attend</p><p><b class="num">${skip}</b>you can skip</p><p><b class="num">${held}</b>classes</p></div><h3>How ${now.toLowerCase()} ended</h3>`;
}
function termPlan(rows) {
  if (termDone()) return nextPlan(rows);
  const t = S.college.term, open = rows.filter(x => x.rest); if (!t || termDone() || !open.length) return '';
  const add = f => open.reduce((n, x) => n + f(x), 0), rest = add(x => x.rest), skip = add(x => Math.max(0, x.leave));
  return `<div class="plan"><p><b class="num">${rest - skip}</b>to attend</p><p><b class="num">${skip}</b>you can skip</p><p><b class="num">${rest}</b>still to come</p></div>
    <p class="empty">${t.by === 'you' ? `Until ${longDay(t.end)}, the last day you set.` : t.by === 'college' ? `Until ${longDay(t.end)}, the last class in iCloudEMS.` : `Until about ${longDay(t.end)}. This is my guess, as long as last semester. I use the real weeks as soon as iCloudEMS shows them.`} Holidays are left out.</p>`;
}
const freeDay = d => S.college.holidays[d] || (S.college.term && d > S.college.term.end ? 'Term is over' : '');
const nextHoliday = () => Object.keys(S.college.holidays).filter(d => d >= S.today).sort()[0];
// All-day events from your Mac's holiday calendars, as a question: not every one of them closes your college.
const maybeHolidays = () => [...new Map(S.events.filter(e => e.allDay && /holiday/i.test(`${e.calendar} ${e.title}`)).map(e => [e.start.slice(0, 10), e.title])).entries()].filter(([d]) => d > S.today && d <= ymd(plus(day(S.today), 120)) && !S.college.holidays[d] && classesOn(d).length).sort();
function collegeBox(at, right) {
  const marks = S.college.marks[at] || {}, today = classesOn(at), rows = subjects();
  return box('college', 'College', `<div class="college"><div class="scroll">${today.map(c => { const m = marks[c.id]; return `<div class="lesson"><time>${c.start.slice(11)}</time><p>${esc(c.title)}<small>${esc(c.location)}</small></p><button class="pill ${m?.went ? 'solid' : ''}" data-do="attend" data-id="${esc(c.id)}" data-t="yes" aria-pressed="${!!m?.went}" aria-label="Went to ${esc(c.title)}">Went</button><button class="pill ${m && !m.went ? 'missed' : ''}" data-do="attend" data-id="${esc(c.id)}" data-t="no" aria-pressed="${!!m && !m.went}" aria-label="Missed ${esc(c.title)}">Missed</button></div>`; }).join('') || `<p class="empty">${freeDay(at) ? `${esc(freeDay(at))}. No college.` : `No classes ${at === S.today ? 'today' : `on ${dayName(at)}`}.`}</p>`}${nextHoliday() && !freeDay(at) ? `<p class="empty">Next holiday: ${esc(S.college.holidays[nextHoliday()])}, ${dayName(nextHoliday())}</p>` : ''}</div>
    <div class="scroll subj">${rows.map(x => `<div class="${x.held && !x.ok ? 'low' : ''}"><b>${esc(x.name)}</b><span>${x.held ? `${x.pct}%` : ''}</span><small>${!termDone() && canSkip(x) && x.ok ? `skip ${canSkip(x)}, ` : ''}${leaveText(x)}</small></div>`).join('')}</div></div>`, right);
}
// Small signs in the top line: they only show a number when there is something.
const signs = () => { const m = S.apps.mail, g = S.apps.github, n = m.on && m.unread; return `<nav class="signs" aria-label="Apps">
  ${m.on && m.status === 'ok' ? `<span class="peek"><button data-do="launch" data-n="Mail">${icon('mail')}${m.open === false ? 'Mail' : n ? `<b>${n > 99 ? '99+' : n}</b> unread` : 'No new mail'}</button>${m.list?.length ? `<div class="card">${m.list.map(x => `<p><b>${esc(x.from)}</b>${esc(x.subject)}</p>`).join('')}</div>` : ''}</span>` : ''}
  ${g.on && g.unread ? `<a href="https://github.com/notifications" target="_blank" rel="noreferrer">${icon('bell')}<b>${g.unread >= 50 ? '50+' : g.unread}</b> on GitHub</a>` : ''}${g.on && g.review ? `<a href="https://github.com/pulls/review-requested" target="_blank" rel="noreferrer"><b>${g.review}</b> to review</a>` : ''}
  <button data-do="go" data-s="Work">Work</button><button data-do="go" data-s="College">College</button><button data-os="panel" data-arg="Search" aria-label="Search and capture" title="Search and capture">⌘K</button><button data-os="panel" data-arg="Workspace">${esc(daily.active())}</button><button data-do="appearance" aria-haspopup="dialog" aria-label="Appearance" title="Appearance">${icon('party')}</button><button class="arr" data-do="arrange">Edit board</button></nav>`; };
// Apple Reminders for one day. Today also shows late ones and ones without a date.
const dueDay = r => r.due.slice(0, 10);
const remindersOn = d => !S.apps.reminders.on ? [] : (S.apps.reminders.items || []).filter(r => r.due ? dueDay(r) === d || (d === S.today && !r.done && dueDay(r) < d) : d === S.today).sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9'));
const reminder = r => `<div class="task ${r.done ? 'done' : ''}"><button class="tick" role="checkbox" aria-checked="${r.done}" aria-label="${esc(r.title)}" data-do="reminder" data-id="${esc(r.id)}">${tickBox}</button><div><p><span>${esc(r.title)}</span><small>${!r.due ? '' : dueDay(r) < S.today ? `late, ${fmt(day(dueDay(r)), { day: 'numeric', month: 'short' })}` : r.timed ? hm(r.due) : ''}</small></p></div></div>`;

const SCENES = { paper: 'Paper', pixel: 'Pixel', glass: 'Glass', night: 'Night page', auto: 'Night after 7 pm' };
let pick = localStorage.scene in SCENES ? localStorage.scene : 'paper';
const scenes = () => Object.keys(SCENES);
const looks = appearance(post);

/* ---------- small drawings ---------- */
const num = text => `<span class="num">${esc(text)}</span>`;          // numbers in marker
const ICON = { terminal:'M3 5h18v14H3z M7 9l3 3-3 3 M13 15h4',
  up: 'M12 19V5M6 11l6-6 6 6',
  day: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  say: 'M4 5h16v11H9l-5 4z',
  ring: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4',
  gym: 'M3 9v6M6 6v12M6 12h12M18 6v12M21 9v6',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5',
  party: 'M12 4l2 5 5 2-5 2-2 5-2-5-5-2 5-2z',
  folder: 'M3 6h7l2 3h9v10H3z',
  cap: 'M2 10l10-5 10 5-10 5zM6 12v5c3 3 9 3 12 0v-5M22 10v6', mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4',
  back: 'M18 6l-8 6 8 6zM7 6v12', skip: 'M6 6l8 6-8 6zM17 6v12', play: 'M7 5l12 7-12 7z', pause: 'M8 5v14M16 5v14',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
};
const icon = n => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const box = (id, title, body, right = '') => [id, `<section class="card w-${id}" data-w="${id}"><h2><span>${title}</span>${right ? `<small>${right}</small>` : ''}</h2>${body}</section>`];
const step = (key, n, label, name) => `<button class="round" data-do="add" data-key="${key}" data-n="${n}" aria-label="${name}">${label}</button>`;

/* ---------- daily numbers ---------- */
const val = (key, d = onDay()) => S.log[d]?.[key] ?? 0;
const monday = () => plus(day(S.today), -((day(S.today).getDay() + 6) % 7));
const week = f => Array.from({ length: 7 }, (_, i) => f(ymd(plus(monday(), i))));
const goal = (key, unit) => `<button class="goal" data-do="goal" data-key="${key}" title="Change this goal">Goal ${S.goals[key]}${unit}</button>`;
const meter = (key, d) => `<div class="meter" aria-hidden="true"><i data-v="${key}=${Math.min(1, val(key, d) / S.goals[key])}"></i></div>`;
const active = d => { const l = S.log[d] || {}; return Object.keys(l).some(k => l[k] > 0) || S.habits.some(h => h.days.includes(d)) || S.gym.some(g => g.date === d && g.type !== 'rest'); };
const days = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => ymd(plus(day(S.today), from + i)));
async function setLog(key, value, date = onDay()) {
  const most = { water: 40, protein: 500, dsa: 100, focus: 1440, sleep: 16, energy: 5, weight: 300 }[key], v = Math.round(Math.max(0, Math.min(most, value)) * 100) / 100, before = val(key, date);
  (S.log[date] ??= {})[key] = v; draw();
  if (S.goals[key] && before < S.goals[key] && v >= S.goals[key]) chime([196, 247, 294]); else if (v > before) chime([196]);
  try { await post('/api/log', { date, key, value: v }); } catch (e) { await refresh(true); throw e; }
}

// What "Tell me your day" will do with the text, shown while you type.
function reading(text) {
  const w = understand(text, S.today, val), on = fixing() ? ` on ${dayName(picked)}` : '';
  if (w.error) return w.error;
  if (w.log) { const [k, v] = w.log; return `${{ water: `${v} glasses of water`, sleep: `${v} h of sleep`, protein: `${v} g of protein`, weight: `${v} kg`, dsa: `${v} problems solved` }[k]}${on || ' today'}`; }
  if (w.gym) return `Gym: ${w.gym}${on || ' today'}`;
  if (w.problem) return `Solved ${w.problem}${on}. I bring it back for revision.`;
  if (w.note) return "Saved in today's note";
  if (w.remind) { const { title, due } = w.remind; return S.apps.reminders.on ? `Reminder: ${title}${!due ? '' : `, ${/T/.test(due) ? fmt(due, { weekday: 'long' }) + ' ' + hm(due) : dayName(due)}`}` : 'Connect Reminders on the Calendar screen first'; }
  if (w.task) return 'A target for today';
  const n = gap(S.today, w.date), when = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : fmt(day(w.date), { weekday: 'long', day: 'numeric', month: 'long' });
  return `${when}, ${/T/.test(w.event.start) ? `${hm(w.event.start)} to ${hm(w.event.end)}` : 'all day'}, in Hideout's calendar`;
}
function hear() {
  const i = $('form[data-do=say] input'), p = $('.heard'); if (!i) return;
  const text = i.value.trim(), say = text && reading(text);
  p.hidden = !say; p.textContent = say; p.nextElementSibling.hidden = !!say;
}

/* ---------- focus timer ---------- */
const timer = () => { try { return JSON.parse(localStorage.timer || 'null'); } catch { return null; } };
const leftNow = t => Math.max(0, t.until - Date.now());
const mmss = ms => `${String(Math.floor(Math.ceil(ms / 1000) / 60)).padStart(2, '0')}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
// The focus playlist starts and stops with the timer, if you chose one.
const playFocus = on => { const name = S.apps.focusList; if (S.apps.music.on && name) post('/api/music', on ? { action: 'list', name } : { action: 'pause' }).then(() => refresh()).catch(e => toast(e.message)); };
let stopping = false, againAt = 0;
async function stopTimer() {
  const t = timer(); if (!t || stopping) return;
  stopping = true;
  const left = leftNow(t), min = Math.floor((t.minutes * 6e4 - left) / 6e4), date = t.date || S.today;   // minutes belong to the day it started
  try {
    if (min) await setLog('focus', val('focus', date) + min, date);
    delete localStorage.timer; draw(); playFocus(false);        // only forgotten once the minutes are saved
    if (!left) hud('Focus done');
  } catch (e) { againAt = Date.now() + 20000; throw new Error(`Your focus minutes are not saved yet. ${e.message}`); }
  finally { stopping = false; }
}

/* ---------- screens ---------- */
const VIEWS = {
  Calendar() {
    const first = new Date(month.getFullYear(), month.getMonth(), 1), start = plus(first, -((first.getDay() + 6) % 7));
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
    const cells = Array.from({ length: weeks * 7 }, (_, i) => {
      const d = plus(start, i), k = ymd(d), ev = eventsOn(k), due = dueOn(k);
      return `<button class="day ${d.getMonth() !== first.getMonth() ? 'out' : ''} ${d.getDay() === 0 ? 'sun' : ''} ${k === S.today ? 'today' : ''} ${k === picked ? 'sel' : ''}" data-do="pick" data-d="${k}" aria-pressed="${k === picked}" aria-label="${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${ev.length + due.length} items"><b>${d.getDate()}</b>${due.map(x => `<em class="due">${esc(x)}</em>`).join('')}${ev.slice(0, 2).map(e => `<em>${esc(e.title)}</em>`).join('')}${ev.length > 2 ? `<em>+${ev.length - 2} more</em>` : ''}</button>`;
    }).join('');
    return `<div class="grid two"><div class="stack"><section class="card"><div class="nav"><h2><span>${fmt(first, { month: 'long', year: 'numeric' })}</span></h2><button class="plain" data-do="month" data-n="-1">Previous</button><button class="plain" data-do="month" data-n="0">Today</button><button class="plain" data-do="month" data-n="1">Next</button></div><div class="month">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('')}${cells}</div></section>${appsCard()}${placesCard()}</div>
      <div class="stack"><section class="card"><h2><span>${fmt(day(picked), { weekday: 'long', day: 'numeric', month: 'short' })}</span></h2>${dueOn(picked).map(x => `<p><b>${esc(x)}</b></p>`).join('')}${planOn(picked).map(eventRow).join('') || '<p class="empty">A free day.</p>'}</section>
      <section class="card"><h2><span>Add to this day</span></h2><form data-do="event"><label style="flex-basis:100%">What<input name="title" required maxlength="200" autocomplete="off"></label><label>From<input name="from" type="time" required value="10:00"></label><label>To<input name="to" type="time" required value="11:00"></label><label style="flex-basis:100%">Link (optional)<input name="url" type="url" placeholder="https://"></label><button class="go">Add</button></form></section>
      </div></div>`;
  },
  College() {
    const c = S.college, monday = plus(day(S.today), -((day(S.today).getDay() + 6) % 7) + weekAt * 7), week = Array.from({ length: 7 }, (_, i) => ymd(plus(monday, i))), known = c.classes.length ? c.classes.map(x => x.day) : Object.keys(c.days).filter(d => c.days[d].length).map(d => day(d).getDay()), busy = known.length ? known.map(d => (d + 6) % 7) : [0, 4], unread = c.erp && !week.slice(0, 6).every(d => c.days[d] || c.holidays[d]), shown = week.filter((d, i) => (i >= Math.min(...busy) && i <= Math.max(...busy)) || classesOn(d).length)   /* from your first college day of the week to the last */;
    const rows = subjects(), off = Object.entries(c.holidays).filter(([d]) => d >= S.today).sort(), runs = [];
    for (const [d, name] of off) { const r = runs.at(-1); if (r && r.name === name && ymd(plus(day(r.to), 1)) === d) r.to = d; else runs.push({ from: d, to: d, name }); }
    const short = d => fmt(day(d), { weekday: 'short', day: 'numeric', month: 'short' });
    const lesson = (d, x) => { const m = c.marks[d]?.[x.id], inner = `<time>${x.start.slice(11)}</time><b>${esc(x.title)}</b><small>${esc(x.location)}</small>`; return d > S.today || d <= (c.erp?.to ?? '') ? `<div class="class">${inner}</div>` : `<button class="class ${m ? (m.went ? 'went' : 'left') : ''}" data-do="lesson" data-d="${d}" data-id="${esc(x.id)}" aria-label="${esc(x.title)}, ${short(d)}, ${m ? (m.went ? 'went' : 'missed') : 'not marked'}">${inner}<em>${m ? (m.went ? 'Went' : 'Missed') : 'Mark'}</em></button>`; };
    return `<div class="stack"><section class="card course-list" id="coursework">${daily.coursework()}</section><section class="card w-week"><div class="nav"><h2><span>${weekAt === 0 ? 'This week' : `${fmt(monday, { day: 'numeric', month: 'short' })} to ${fmt(plus(monday, 6), { day: 'numeric', month: 'short' })}`}</span></h2><button class="plain" data-do="week" data-n="-1">Previous</button><button class="plain" data-do="week" data-n="0">This week</button><button class="plain" data-do="week" data-n="1">Next</button></div>
      ${c.classes.length || week.some(d => c.days[d]?.length) ? `<div class="timetable" style="--n:${shown.length}">${shown.map(d => `<div class="col ${d === S.today ? 'now' : ''} ${freeDay(d) ? 'free' : ''}"><h3>${fmt(day(d), { weekday: 'short' })} <b>${day(d).getDate()}</b></h3>${freeDay(d) ? `<p class="off">${esc(freeDay(d))}</p>` : classesOn(d).map(x => lesson(d, x)).join('') || '<p class="empty">No classes</p>'}${c.term && d > c.term.end ? '' : `<button class="goal" data-do="holiday" data-d="${d}" data-t="${c.holidays[d] ? 'on' : 'off'}">${c.holidays[d] ? 'There is college' : classesOn(d).length ? 'No college this day' : ''}</button>`}</div>`).join('')}</div>` : `<p class="empty">${!c.erp ? 'Add your timetable below, and your week is drawn here.' : unread ? 'This week is not read yet. Press Sync now, and Hideout reads every week of the semester.' : week.every(d => c.holidays[d] || !classesOn(d).length) && week.some(d => c.holidays[d]) ? 'Holidays. No college.' : 'No classes in this week.'}</p>${lastClass() && !week.includes(lastClass()) ? `<p><button class="pill" data-do="week" data-d="${lastClass()}">Show the last week with classes</button></p>` : ''}`}${syncRow()}<button class="goal" data-do="college-import">Paste attendance from iCloudEMS</button></section>
      <div class="grid two"><div class="stack"><section class="card"><h2><span>Classes you can skip</span><small><button class="goal" data-do="goal" data-key="attendance" title="Change this goal">Stay at ${S.goals.attendance}%</button></small></h2>
        ${termPlan(rows)}${rows.map(x => `<div class="leave ${(x.held && !x.ok) || x.leave < 0 ? 'low' : ''}"><b class="num">${String(canSkip(x) ?? '–').replace('-', '−')}</b><div><p>${esc(x.name)}</p><small>${leaveText(x)}</small></div><div class="gauge" style="--g:${S.goals.attendance}%"><i style="width:${x.pct ?? 0}%"></i></div><span>${x.held ? `${x.pct}%<small>${x.went} of ${x.held}</small>` : ''}</span></div>`).join('') || '<p class="empty">Your subjects appear here.</p>'}
        ${termDone() ? '' : c.term ? '' : rows.length ? '<p class="empty">Add the last day of term, and I count all classes that are still to come.</p>' : ''}</section>${collegeCard()}</div>
      <section class="card"><h2><span>Holidays</span><small>${runs.length ? (n => n < 1 ? 'today' : n === 1 ? 'tomorrow' : `next in ${n} days`)(Math.round((day(runs[0].from) - day(S.today)) / 864e5)) : ''}</small></h2>
        ${runs.slice(0, 8).map(r => `<div class="pickrow"><p>${esc(r.name)}<small>${short(r.from)}${r.to === r.from ? '' : ` to ${short(r.to)}`}</small></p><button class="plain" data-do="holiday" data-d="${r.from}" data-e="${r.to}" data-t="on">Remove</button></div>`).join('') || '<p class="empty">No holidays marked yet.</p>'}
        ${maybeHolidays().length ? `<h3 class="ask-h">Is college closed on these?</h3>${maybeHolidays().slice(0, 5).map(([d, n]) => `<div class="pickrow"><p>${esc(n)}<small>${short(d)}</small></p><button class="pill" data-do="holiday" data-d="${d}" data-t="off" data-n="${esc(n)}">Closed</button></div>`).join('')}` : ''}
        <form data-do="holiday"><label>From<input name="from" type="date" required></label><label>To<input name="to" type="date"></label><label style="flex-basis:100%">What<input name="name" maxlength="80" autocomplete="off" placeholder="Winter break"></label><button class="go">Add</button></form></section></div></div>`;
  },
  Training() {
    const pts = Object.fromEntries(Object.keys(STATS).map(k => [k, S.habits.filter(h => h.stat === k).reduce((n, h) => n + h.days.length, 0)]));
    pts.guts += S.gym.filter(g => g.type !== 'rest').length;
    const gym = [...S.gym].sort((a, b) => b.date.localeCompare(a.date)), on = gymDay || S.today, today = gym.find(g => g.date === on);
    const last = gym.find(g => ['push', 'pull', 'legs'].includes(g.type) && g.date < on), up = { push: 'pull', pull: 'legs', legs: 'push' }[last?.type] || 'push';
    const week = gym.filter(g => g.type !== 'rest' && g.date >= ymd(plus(day(S.today), -((day(S.today).getDay() + 6) % 7))) && g.date <= S.today).length;
    return `<div class="grid even"><div class="stack"><section class="card"><h2><span>Your stats</span></h2>${statStar(pts)}</section>
      <section class="card"><h2><span>Chains</span></h2>${S.habits.map(h => chain(h, 10, true)).join('') || '<p class="empty">Add one small thing you want to do every day.</p>'}<form data-do="habit-add"><label>New habit<input name="name" required maxlength="80" autocomplete="off"></label><label>Raises<select name="stat">${Object.keys(STATS).map(k => `<option value="${k}">${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></label><button class="go">Add</button></form></section></div>
      <div class="stack"><section class="card"><h2><span>Gym</span><small>${week} this week</small></h2><p class="gymnext">${today ? `${today.type[0].toUpperCase() + today.type.slice(1)} done` : `${up[0].toUpperCase() + up.slice(1)} ${on === S.today ? 'is next' : 'was next'}`}${on === S.today ? '' : ` <small>on ${fmt(day(on), { weekday: 'long', day: 'numeric', month: 'long' })}</small>`}</p>
      <form data-do="gym"><label>Day<input name="date" type="date" required value="${on}" max="${S.today}"></label><label>Type<select name="type">${['push', 'pull', 'legs', 'cardio', 'rest'].map(t => `<option ${t === (today?.type || up) ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Weight, kg<input name="weight" type="number" step="0.1" min="30" max="250" value="${S.log[on]?.weight || today?.weight || ''}"></label><label style="flex-basis:100%">Lifts<input name="note" maxlength="300" placeholder="bench 50x8, dips 3x10" value="${esc(today?.note || '')}" autocomplete="off"></label><button class="go">Log it</button></form></section>
      <section class="card"><h2><span>Body weight</span></h2>${spark(allWeights())}</section>
      <section class="card"><h2><span>Problems</span><small>${S.problems.filter(p => !p.due).length} learned</small></h2><div class="problems">${[...S.problems].sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).map(p => `<div class="pickrow"><p>${esc(p.name)}<small>${!p.due ? 'Learned' : p.due <= S.today ? 'Revise today' : `Again on ${fmt(day(p.due), { weekday: 'short', day: 'numeric', month: 'short' })}`}</small></p><button class="plain" data-do="problem-remove" data-id="${esc(p.id)}">Remove</button></div>`).join('') || '<p class="empty">Name a problem you solved in the DSA box on Today. It comes back after 1, 3, 7 and 21 days.</p>'}</div></section>
      <section class="card"><h2><span>Last sessions</span></h2>${gym.slice(0, 8).map(g => `<div class="gymrow"><span>${fmt(day(g.date), { day: 'numeric', month: 'short' })}</span><b>${esc(g.type)}</b><span>${g.weight ? `${g.weight} kg` : ''}</span><span>${esc(g.note)}</span></div>`).join('') || '<p class="empty">No sessions logged yet.</p>'}</section></div></div>`;
  },
  Confidants() {
    const map = JSON.parse(localStorage.arcana || '{}');          // each project keeps its Arcana for good
    for (const p of S.projects) if (!(p.name in map)) map[p.name] = Object.keys(map).length % ARCANA.length;
    localStorage.arcana = JSON.stringify(map);
    const act = S.agents.activity.slice(-30), max = Math.max(1, ...act.map(a => a.messages));
    return `<div class="grid three"><section class="card"><h2><span>Claude, right now</span><small>${S.agents.live.length} open</small></h2><div class="scroll">${S.agents.live.map(member).join('') || '<p class="empty">No sessions are open.</p>'}</div></section><section class="card"><h2><span>Recent Astra chats</span></h2><div class="scroll">${S.agents.recent.slice(0, 8).map(a => `<div class="member"><div><h3>${esc(a.name)}</h3><small>${ago(a.updatedAt)}</small></div></div>`).join('') || '<p class="empty">No chats yet.</p>'}</div></section><section class="card"><h2><span>Your messages to Claude</span></h2>${act.length ? `<div class="bars" role="img" aria-label="Messages to Claude per day, highest ${max}">${act.map(a => `<i style="height:${a.messages / max * 100}%" title="${esc(a.date)}: ${a.messages}"></i>`).join('')}</div><p class="empty">${fmt(day(act[0].date), { day: 'numeric', month: 'short' })} to ${fmt(day(act.at(-1).date), { day: 'numeric', month: 'short' })}. Busiest day: ${max}.</p>` : '<p class="empty">No activity recorded.</p>'}</section></div><div class="cards">${S.projects.map((p, i) => {
      const a = map[p.name], rank = RANKS.filter(n => p.days >= n).length, need = RANKS[rank], hot = p.active && i < 3;
      return `<article class="card conf ${hot ? 'hot' : ''}"><div class="arc"><span>${ARCANA[a]}</span><span>${a}</span></div><svg class="sig" viewBox="-60 -60 120 120" aria-hidden="true"><path d="${starPath(58, 20 + a % 4 * 8, 4 + a % 9)}"/><path d="${starPath(30, 12 + a % 3 * 5, 3 + a % 6)}"/></svg><h3>${esc(p.name)}</h3><div class="bar" aria-hidden="true"><i style="width:${rank * 10}%"></i></div><p>${rank === 10 ? 'Max rank' : `Rank ${rank}`}</p><p>${p.days} day${p.days === 1 ? '' : 's'} together${need ? `, ${need - p.days} to next rank` : ''}</p><p>Worked on ${p.lastActivity ? ago(p.lastActivity) : 'a while ago'}${p.dirty ? `, ${p.dirty} uncommitted change${p.dirty === 1 ? '' : 's'}` : ''}</p><button class="plain" data-do="open" data-path="${esc(p.path)}">Open folder</button></article>`;
    }).join('')}</div>`;
  },
  Notes() {
    const list = found || S.notes;
    return `<div class="grid two" style="grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)"><div class="stack"><section class="card"><h2><span>Quick note</span></h2><form data-do="capture" style="margin:0"><label style="flex-basis:100%">Goes into today's note<textarea name="text" required maxlength="4000"></textarea></label><button class="go">Save</button></form></section><section class="card"><h2><span>Your vault</span></h2><form data-do="search" style="margin:0 0 12px"><label>Search<input name="q" type="search" value="${esc(found?.q || '')}" autocomplete="off"></label><button class="go alt">Find</button></form><div class="notelist">${list.map(n => `<button data-do="note" data-path="${esc(n.path)}" ${note?.path === n.path ? 'aria-current="true"' : ''}>${esc(n.title)}<small>${esc(n.line || (n.mtime ? ago(n.mtime) : ''))}</small></button>`).join('') || '<p class="empty">Nothing matches that.</p>'}</div></section></div>
      <section class="card">${note ? `<h2><span>${esc(note.title)}</span></h2><button class="plain" data-do="open" data-path="${esc(note.path)}">Open in Obsidian</button><div class="reader" tabindex="0">${read(note.text)}</div>` : '<h2><span>Pick a note</span></h2><p class="empty">It opens here to read. You edit it in Obsidian.</p>'}</section></div>`;
  },
};
// Gym log weights and the ones set on the board, newest first, one per day.
const allWeights = () => Object.entries({ ...Object.fromEntries(S.gym.filter(g => g.weight).map(g => [g.date, g.weight])), ...Object.fromEntries(Object.entries(S.log).filter(([, l]) => l.weight).map(([d, l]) => [d, l.weight])) }).map(([date, weight]) => ({ date, weight })).sort((a, b) => b.date.localeCompare(a.date));
const MEDALS = () => {                                        // one for each Persona 5 stat, earned again every week
  const sum = k => week(d => val(k, d)).reduce((a, b) => a + b, 0), slept = week(d => val('sleep', d)).filter(h => h >= 7).length, trained = S.gym.filter(g => g.type !== 'rest' && g.date >= ymd(monday()) && g.date <= S.today).length;
  const full = S.habits.length ? week(d => S.habits.every(h => h.days.includes(d))).filter(Boolean).length : 0;
  return [['Knowledge', sum('dsa'), 7, 'DSA problems'], ['Guts', trained, 4, 'gym days'], ['Proficiency', Math.floor(sum('focus') / 60), 7, 'focus hours'], ['Kindness', slept, 5, 'nights of 7 h sleep'], ['Charm', full, 4, 'days with every habit']];
};
// One answer at the top: how long you are free, one thing that fits, and what to watch out for.
let other = 0;
function nowBox(at, t) {
  const n = whatNow(S, at), x = n.todo[other % (n.todo.length || 1)], next = n.next;
  const todo = t ? `<b class="do">${esc(t.what || 'Focus')}</b><p class="why">${num(mmss(leftNow(t)))} left. Phone away.</p><div class="steps"><button class="pill solid" data-do="timer-stop">Stop and save</button></div>`
    : x ? `<b class="do">${esc(x.text)}</b><p class="why">${esc(x.why)}</p><div class="steps"><button class="pill solid" data-do="begin" data-n="${x.min}" data-t="${esc(x.text)}">Start ${span(x.min)}</button>${n.todo.length > 1 ? '<button class="pill" data-do="other">Something else</button>' : ''}</div>`
    : `<b class="do">${n.state === 'busy' ? 'You are in it now' : n.state === 'ready' ? `Get ready for ${esc(next.title)}` : 'Nothing is waiting'}</b><p class="why">${n.state ? '' : S.tasks.today.length ? 'Your targets are done.' : 'Type a target on the board and it shows up here.'}</p>`;
  return ['now', `<section class="card w-now" data-w="now" aria-label="Right now"><div><p class="free">${esc(n.free)}</p>${todo}</div><div class="ahead">${next ? `<p><small>Next${next.where ? `, ${esc(next.where)}` : ''}</small><b>${esc(next.at)} ${esc(next.title)}</b>${safe(next.url) ? `<a class="pill" href="${esc(next.url)}" target="_blank" rel="noreferrer">Join</a>` : ''}</p>` : S.calendar.status === 'ok' ? '' : '<p><small>Next</small><button class="pill" data-do="calendar">Connect calendar</button></p>'}${n.watch.slice(0, 3).map(w => `<p class="${w.hot ? 'hot' : ''}" title="${esc(w.text)}">${esc(w.text)}</p>`).join('') || '<p class="empty">Nothing to watch out for.</p>'}</div></section>`];
}
function board() {
  const now = new Date(), today = picked === S.today, past = fixing(), at = onDay(), yesterday = ymd(plus(day(S.today), -1)), all = planOn(picked), rem = remindersOn(picked), strip = today && tiles().some(t => t.id === 'now');
  const mine = goalButton => past ? `<b class="for">${dayName(at)}</b>` : goalButton;   // every tile says which day it will change
  const next = [...S.events, ...days(0, 6).flatMap(classesOn)].filter(e => !e.allDay && new Date(e.start) > now).sort((a, b) => new Date(a.start) - new Date(b.start))[0], mins = next && Math.round((new Date(next.start) - now) / 6e4);
  const evs = past || strip ? all : all.filter(e => e.id !== next?.id || e.start !== next.start), over = evs.filter(e => today && !e.allDay && new Date(e.end) < now);
  const [due, ...later] = S.deadlines.filter(d => d.end >= S.today).sort((a, b) => a.start.localeCompare(b.start)), open = due && due.start <= S.today, left = due && gap(S.today, open ? due.end : due.start);
  const doneT = S.tasks.today.filter(t => t.done).length, doneH = S.habits.filter(h => h.days.includes(S.today)).length, doneAt = S.habits.filter(h => h.days.includes(at)).length;
  const rings = [['Targets', doneT, S.tasks.today.length || 3, ''], ['Habits', doneH, S.habits.length || 1, ''], ['Water', val('water', S.today), S.goals.water, '']];
  const ring = (i, r) => `<g class="k${i}"><circle class="t" r="${r}"/><circle class="v" r="${r}" pathLength="100" data-v="ring${i}=${Math.min(1, rings[i][1] / rings[i][2])}"/></g>`;
  const gymToday = S.gym.find(g => g.date === at), lastGym = [...S.gym].sort((a, b) => b.date.localeCompare(a.date)).find(g => ['push', 'pull', 'legs'].includes(g.type) && g.date < at), up = { push: 'pull', pull: 'legs', legs: 'push' }[lastGym?.type] || 'push';
  const weights = allWeights(), kg = val('weight') || weights.find(w => w.date <= at)?.weight || 70;
  const revise = S.problems.filter(p => p.due && p.due <= S.today).sort((a, b) => a.due.localeCompare(b.due)), soon = S.problems.filter(p => p.due > S.today).sort((a, b) => a.due.localeCompare(b.due))[0], named = new Set(S.problems.map(p => p.name.toLowerCase()));
  const energy = Array.from({ length: 14 }, (_, i) => ymd(plus(day(S.today), i - 13))), t = timer(), y = now.getFullYear(), total = gap(`${y}-01-01`, `${y + 1}-01-01`), nth = gap(`${y}-01-01`, S.today) + 1;
  const inNote = new Set(S.tasks.today.map(x => x.text)), open3 = group => S.tasks[group].map((x, i) => [x, i]).filter(([x]) => !x.done && !inNote.has(x.text)).slice(0, 5), left3 = open3('week'), undone = open3('last');
  const take = (group, rows) => rows.map(([x, i]) => `<div class="pickrow take"><p>${esc(x.text)}</p><button class="round" data-do="today" data-g="${group}" data-i="${i}" aria-label="Add to today: ${esc(x.text)}" title="Add to today">+</button></div>`).join('');
  const slot = e => `<div class="slot ${over.includes(e) ? 'past' : ''}"><time>${e.allDay ? 'All day' : hm(e.start)}</time><p>${esc(e.title)}<small>${e.allDay ? '' : `until ${hm(e.end)}`}${e.location ? ` ${esc(e.location)}` : ''}</small></p>${e.mine ? `<button class="x" data-do="event-remove" data-id="${esc(e.id)}" aria-label="Remove ${esc(e.title)}">×</button>` : ''}</div>`;
  const planned = dueOn(picked).map(x => `<div class="slot"><time>Due</time><p>${esc(x)}</p></div>`).join('') + evs.filter(e => !over.includes(e)).map(slot).join('');
  const banner = past ? `<div><small>You are changing</small><b>${fmt(day(picked), { weekday: 'long', day: 'numeric', month: 'long' })}</b></div><button class="pill" data-do="pick" data-d="${S.today}">Back to today</button>`
    : `<div><small>${next ? (mins < 60 ? `In ${mins} min` : mins < 1440 ? `In ${Math.round(mins / 60)} ${Math.round(mins / 60) === 1 ? 'hour' : 'hours'}` : `Next, ${fmt(next.start, { weekday: 'long' })}`) : 'Next'}</small><b>${next ? `${hm(next.start)} ${esc(next.title)}` : S.calendar.status === 'ok' ? 'Nothing planned. Take your time.' : 'Your Mac calendar is not connected'}</b></div>${next && safe(next.url) ? `<a class="pill" href="${esc(next.url)}" target="_blank" rel="noreferrer">Join</a>` : S.calendar.status !== 'ok' ? '<button class="pill" data-do="calendar">Connect</button>' : ''}`;
  const remind = rem.length ? `<h3>Reminders</h3>${rem.slice(0, 6).map(reminder).join('')}${rem.length > 6 && !onWindows() ? `<button class="goal" data-do="launch" data-n="Reminders">${rem.length - 6} more in Reminders</button>` : ''}` : '';
  const plan = today ? `<h3>Targets</h3>${S.tasks.today.length ? tasks('today', '') : `<p class="empty">${undone.length || left3.length ? 'Nothing picked yet. Tap + to take one.' : 'Nothing picked yet. Type one on the right.'}</p>`}
      ${undone.length ? `<h3>Left from ${S.tasks.lastDate === yesterday ? 'yesterday' : dayName(S.tasks.lastDate)}</h3>${take('last', undone)}` : ''}${remind}${!S.tasks.today.length && left3.length ? `<h3>From this week</h3>${take('week', left3)}` : ''}${over.length ? `<h3>Earlier today</h3>${over.map(slot).join('')}` : ''}`
    : past && picked === S.tasks.lastDate ? `<h3>Targets</h3>${tasks('last', '')}` : remind || (planned || all.length ? '' : '<p class="empty">A free day.</p>');
  return [
    ...daily.cards(S,t,new Set(tiles().map(t=>t.id))),
    nowBox(now, t),
    box('day', today ? 'Your day' : past ? 'An earlier day' : fmt(day(picked), { weekday: 'long', day: 'numeric', month: 'long' }), `
      <div class="strip">${days(-3, 3).map(d => `<button data-do="pick" data-d="${d}" aria-pressed="${d === picked}" class="${d === S.today ? 'now' : ''}" aria-label="${fmt(day(d), { weekday: 'long', day: 'numeric', month: 'long' })}">${fmt(day(d), { weekday: 'short' })}<b>${day(d).getDate()}</b><i class="${eventsOn(d).length || dueOn(d).length || (d >= S.today && remindersOn(d).some(x => x.due && !x.done)) ? 'has' : ''}"></i></button>`).join('')}</div>
      ${strip ? '' : `<div class="upnext">${banner}</div>`}
      <div class="scroll line">${planned}${plan}</div>`, today ? (now.getHours() < 4 ? `<button class="goal" data-do="pick" data-d="${yesterday}">Back to ${dayName(yesterday)}</button>` : S.tasks.today.length ? `${doneT} of ${S.tasks.today.length} done` : 'pick your 3') : past ? '' : `<button class="pill" data-do="pick" data-d="${S.today}">Back to today</button>`),
    box('say', 'Tell me your day', `<form data-do="say"><input name="text" required maxlength="300" autocomplete="off" aria-label="Tell me your day" placeholder="Type anything"><button class="send" aria-label="Add">${icon('up')}</button></form><p class="heard" hidden></p><p class="eg">Try ${['gym tomorrow 6pm', 'solved Two Sum', 'slept 7.5', 'note: an idea'].map(c => `<button data-do="try" data-t="${c}">${c}</button>`).join('')}</p>`),
    box('rings', 'Day rings', `<div class="ringrow"><svg viewBox="-58 -58 116 116" aria-hidden="true">${ring(0, 50)}${ring(1, 35)}${ring(2, 20)}</svg><dl>${rings.map(([n, a, b], i) => `<div class="k${i}"><dt>${n}</dt><dd>${n === 'Targets' && !S.tasks.today.length || n === 'Habits' && !S.habits.length ? 'none yet' : `${a} of ${n === 'Targets' ? S.tasks.today.length : b}`}</dd></div>`).join('')}</dl></div>`, past ? 'today' : ''),
    box('sleep', 'Sleep', `${dial(val('sleep'))}`, mine(goal('sleep', ' h'))),
    box('due', due ? esc(due.title) : 'New year', `<div class="big ${due && left <= 3 ? 'near' : ''}">${num(due ? left : total - nth)}<span>${(due ? left : total - nth) === 1 ? 'day' : 'days'}</span></div><p class="empty">${due ? `${open ? 'Closes' : 'Opens'} ${fmt(day(open ? due.end : due.start), { day: 'numeric', month: 'long', year: 'numeric' })}` : `until ${y + 1}`}</p>${later.length ? `<div class="later"><h3>After that</h3>${later.slice(0, 2).map(d => `<p><b>${gap(S.today, d.start <= S.today ? d.end : d.start)}</b> ${esc(d.title)}</p>`).join('')}</div>` : ''}`),
    box('dsa', 'DSA', `<div class="count">${step('dsa', -1, '−', 'One less')}<div class="big">${num(val('dsa'))}<span>solved</span></div>${step('dsa', 1, '+', 'One more')}</div>${revise.length ? `<div class="scroll">${revise.map(p => `<div class="pickrow"><p>${esc(p.name)}</p><span><button class="pill" data-do="review" data-id="${esc(p.id)}" data-t="got" aria-label="Got it: ${esc(p.name)}">Got it</button><button class="pill" data-do="review" data-id="${esc(p.id)}" data-t="again" aria-label="Again tomorrow: ${esc(p.name)}">Again</button></span></div>`).join('')}</div>` : `<p class="empty">${soon ? `Next revision: ${esc(soon.name)}, ${gap(S.today, soon.due) === 1 ? 'tomorrow' : dayName(soon.due)}` : S.apps.leetcode.total ? `${S.apps.leetcode.total} solved on LeetCode. New ones come here by themselves and return for revision.` : 'Name what you solve. It comes back after 1, 3, 7 and 21 days, so you do not forget it.'}</p>`}
      <form data-do="problem-add"><input name="name" list="roadmap" required maxlength="120" autocomplete="off" aria-label="Problem you solved" placeholder="Which one did you solve?"><button class="round solid" aria-label="Add this problem">+</button><datalist id="roadmap">${S.roadmap.filter(n => !named.has(n.toLowerCase())).map(n => `<option value="${esc(n)}">`).join('')}</datalist></form>`, mine(revise.length ? `${revise.length} to revise` : goal('dsa', ''))),
    box('focus', 'Focus', `<div class="os-sand ${t?'running':''}" aria-hidden="true"><i></i><i></i></div><div class="big clock">${num(t ? mmss(leftNow(t)) : String(val('focus', S.today)))}<span>${t ? 'left' : 'min today'}</span></div>${meter('focus', S.today)}${S.apps.music.on && S.apps.music.status === 'ok' ? `<div class="song"><button data-do="music" data-t="back" aria-label="Song before">${icon('back')}</button><button data-do="music" data-t="toggle" aria-label="${S.apps.music.playing ? 'Pause' : 'Play'}">${icon(S.apps.music.playing ? 'pause' : 'play')}</button><button data-do="music" data-t="next" aria-label="Next song">${icon('skip')}</button><p>${S.apps.music.title ? `${esc(S.apps.music.title)}<small>${esc(S.apps.music.artist)}</small>` : S.apps.music.open ? 'Nothing playing' : 'Music is closed'}</p></div>` : `<p class="empty">${t ? esc(t.what || 'Phone away. Take your time.') : 'Pick a length to start the timer.'}</p>`}<div class="steps">${t ? '<button class="pill solid" data-do="timer-stop">Stop and save</button>' : [25, 50, 90].map((n, i) => `<button class="pill ${i ? '' : 'solid'}" data-do="timer" data-n="${n}">${n} min</button>`).join('')}</div>`, past ? 'today' : goal('focus', ' min')),
    box('gym', 'Gym', `<div class="word">${gymToday ? (gymToday.type === 'rest' ? 'Rest day' : `${gymToday.type} done`) : `${up} next`}</div><div class="week7">${days(-6, 0).map(d => { const g = S.gym.find(x => x.date === d); return `<div class="${d === at ? 'now' : ''}"><i class="${g ? (g.type === 'rest' ? 'rest' : 'on') : ''}"></i>${fmt(day(d), { weekday: 'narrow' })}</div>`; }).join('')}</div><div class="steps">${['push', 'pull', 'legs', 'rest'].map(g => `<button class="pill ${g === gymToday?.type ? 'solid' : ''}" data-do="gym-tap" data-t="${g}" aria-pressed="${gymToday?.type === g}">${g}</button>`).join('')}</div>`, mine('<button class="goal" data-do="go" data-s="Training">Log lifts</button>')),
    box('energy', 'Energy', `<div class="tiles" aria-hidden="true">${energy.map(d => `<div class="${d === at ? 'now' : ''}">${[5, 4, 3, 2, 1].map(n => `<i class="${val('energy', d) >= n ? 'on' : ''}"></i>`).join('')}</div>`).join('')}</div><p class="empty">${val('energy') ? `${past ? dayName(at) : 'Today'}: ${['', 'empty', 'low', 'okay', 'good', 'full'][val('energy')]}` : past ? `How was your energy on ${dayName(at)}?` : 'How is your energy today?'}</p><div class="steps five">${[1, 2, 3, 4, 5].map(n => `<button class="round ${val('energy') === n ? 'solid' : ''}" data-do="set" data-key="energy" data-n="${n}" aria-label="Energy ${n} of 5" aria-pressed="${val('energy') === n}">${n}</button>`).join('')}</div>`, mine('14 days')),
    ['year', `<section class="card w-year" data-w="year" aria-label="Day ${nth} of ${total}"><b>${y}</b><svg viewBox="0 0 ${total * 4} 34" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: total }, (_, i) => { const d = ymd(plus(day(`${y}-01-01`), i)), first = d.endsWith('-01'); return `<path class="${d === S.today ? 'now' : d < S.today && active(d) ? 'on' : ''}" d="M${i * 4 + 2} ${d === S.today ? 0 : first ? 6 : 12}V${d === S.today ? 34 : first ? 28 : 22}"/>`; }).join('')}</svg><span>Day ${nth}, ${total - nth} left</span></section>`],
    box('habits', 'Habits', `${S.habits.length ? `<div class="scroll">${S.habits.map(h => chain(h, 7)).join('')}</div>` : '<p class="empty">Tap one to start its chain. Do it every day and the chain grows. Make your own in Training.</p>'}${S.habits.length < 4 ? `<div class="chips">${[['Read 10 pages', 'knowledge'], ['Skin care', 'charm'], ['No phone in bed', 'guts'], ['Call home', 'kindness'], ['Code with AI off', 'proficiency']].filter(([n]) => !S.habits.some(h => h.name === n)).map(([n, st]) => `<button class="pill" data-do="habit-quick" data-n="${n}" data-stat="${st}">+ ${n}</button>`).join('')}</div>` : ''}`, mine(S.habits.length ? `${doneAt} of ${S.habits.length}` : 'tap to start one')),
    box('mission', 'This week', `<div class="scroll">${S.tasks.week.map((x, i) => `<div class="pickrow">${task(x, 'week', i)}${x.done || inNote.has(x.text) ? '' : `<button class="round" data-do="today" data-g="week" data-i="${i}" aria-label="Add to today: ${esc(x.text)}" title="Add to today">+</button>`}</div>`).join('') || '<p class="empty">Write this week\'s mission in your TODAY note and it shows up here.</p>'}</div>`, `${S.tasks.week.filter(x => !x.done).length} left`),
    box('water', 'Water', `<div class="waterrow"><svg class="cup" viewBox="0 0 80 110" aria-hidden="true"><defs><clipPath id="cup"><path d="M6 5h68l-8 96a6 6 0 0 1-6 5H20a6 6 0 0 1-6-5z"/></clipPath></defs><g clip-path="url(#cup)"><g class="fill" data-v="water=${Math.min(1, val('water') / S.goals.water)}"><path d="M-40 6q10-7 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0V130H-40z"/></g></g><path class="rim" d="M6 5h68l-8 96a6 6 0 0 1-6 5H20a6 6 0 0 1-6-5z"/></svg><div><div class="big">${num(val('water'))}<span>of ${S.goals.water}</span></div><p class="empty">${val('water') * .25} litres</p><div class="steps">${step('water', -1, '−', 'Remove a glass')}<button class="pill solid" data-do="add" data-key="water" data-n="1">+ glass</button></div></div></div>`, mine(goal('water', ''))),
    box('protein', 'Protein', `<div class="big">${num(val('protein'))}<span>g</span></div>${meter('protein')}<div class="steps">${step('protein', -5, '−', 'Remove 5 grams')}<button class="pill" data-do="add" data-key="protein" data-n="10">+10</button><button class="pill solid" data-do="add" data-key="protein" data-n="25">+25 scoop</button></div>`, mine(goal('protein', ' g'))),
    box('weight', 'Weight', `<div class="count">${step('weight', -.1, '−', 'Down 0.1 kilos')}<div class="big">${num(kg.toFixed(1))}<span>kg</span></div>${step('weight', .1, '+', 'Up 0.1 kilos')}</div>${weights.length > 1 ? spark(weights).replace(/<p>.*<\/p>/s, '') + `<p class="empty">Lowest ${Math.min(...weights.map(w => w.weight))}, highest ${Math.max(...weights.map(w => w.weight))}</p>` : '<p class="empty">Set it now and then to see the line.</p>'}`, mine(val('weight') ? 'saved today' : '')),
    collegeBox(at, mine(goal('attendance', '%'))),
    box('medals', 'Medals this week', `<div class="medals">${MEDALS().map(([n, a, b, what]) => `<div class="${a >= b ? 'on' : ''}" title="${n}: ${a} of ${b} ${what}"><svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46"/><path d="${starPath(30, 14)}"/></svg>${n}<small>${Math.min(a, b)}/${b}</small></div>`).join('')}</div>`),
    box('note', 'Quick note', `<form data-do="capture"><textarea name="text" required maxlength="4000" aria-label="Quick note" placeholder="Goes into today's note"></textarea><button class="pill solid">Save</button></form>`),
    box('party', 'Agents', `<div class="scroll">${S.agents.live.map(member).join('')}${S.agents.recent.slice(0, Math.max(0, 4 - S.agents.live.length)).map(a => `<div class="member"><div><h3>${esc(a.name)}</h3><small>Astra, ${ago(a.updatedAt)}</small></div></div>`).join('') || ''}</div>`, `${S.agents.live.length} open`),
    box('projects', 'Projects', `${S.apps.github.days ? `<div class="hub" title="GitHub, last 28 days" role="img" aria-label="${S.apps.github.days.reduce((n, d) => n + d[1], 0)} contributions on GitHub in 28 days">${S.apps.github.days.map(([d, n]) => `<i class="${n > 8 ? 'l3' : n > 3 ? 'l2' : n ? 'l1' : ''}" title="${d}: ${n}"></i>`).join('')}</div>` : ''}<div class="scroll">${S.projects.slice(0, 5).map(p => { const rank = RANKS.filter(n => p.days >= n).length; return `<button class="proj" data-do="open" data-path="${esc(p.path)}" title="Open folder"><b>${esc(p.name)}</b><small>${ago(p.lastActivity)}</small><span class="pips" aria-label="Rank ${rank} of 10">${RANKS.map((_, n) => `<i class="${n < rank ? 'on' : ''}"></i>`).join('')}</span></button>`; }).join('') || '<p class="empty">No projects found.</p>'}</div>`, '<button class="goal" data-do="go" data-s="Confidants">See all</button>'),
    S.tasks.daily.length || !S.tasks.apply.length ? box('daily', 'Every day', S.tasks.daily.length ? `<div class="scroll">${tasks('daily', '')}${S.tasks.apply.length ? `<h3>Where to apply</h3>${tasks('apply', '')}` : ''}</div>` : '<p class="empty">Your daily checklist lives in today\'s Obsidian note. It is not made yet.</p><div class="steps"><button class="pill solid" data-do="make-note">Make today\'s note</button></div>', S.tasks.daily.length ? `${S.tasks.daily.filter(x => x.done).length} of ${S.tasks.daily.length}` : '') : box('daily', 'Where to apply', `<div class="scroll">${tasks('apply', '')}</div>`),
    box('month', fmt(now, { month: 'long' }), monthBox(now)),
    box('reminders', 'Reminders', S.apps.reminders.on ? `<div class="scroll">${(S.apps.reminders.items || []).filter(r => !r.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).map(reminder).join('') || '<p class="empty">Nothing to remember.</p>'}</div>` : '<p class="empty">Connect Apple Reminders in Calendar, Connected apps.</p>'),
    box('napkins', 'Newest napkins', `<div class="scroll">${S.napkins.map(n => `<button class="nap-row" data-do="note" data-path="${esc(n.path)}"><b>${esc(n.title)}</b><small>${ago(n.mtime)}</small></button>`).join('') || '<p class="empty">Your newest napkins will be here.</p>'}</div>`),
    ...(S.board || []).filter(t => t.kind).map(t => [t.id, ownTile(t, d => gap(S.today, d))]),
  ];
}
// Drag the dial, or use the arrow keys. 3 to 11 hours.
function dial(h) {
  const n = 49, at = i => Math.PI * (1 - i / (n - 1)), on = h ? Math.round((Math.max(3, Math.min(11, h)) - 3) / 8 * (n - 1)) : -1;
  const ticks = Array.from({ length: n }, (_, i) => { const a = at(i), c = Math.cos(a), s = -Math.sin(a); return `<path class="${i <= on ? 'on' : ''}" d="M${(84 * c).toFixed(1)} ${(84 * s).toFixed(1)}L${(99 * c).toFixed(1)} ${(99 * s).toFixed(1)}"/>`; }).join('');
  const k = at(Math.max(0, on)), word = !h ? 'Drag to set last night' : h < 5.5 ? 'Poor' : h < 7 ? 'Fair' : h < 8.5 ? 'Good' : 'Great';
  return `<div class="dial" role="slider" tabindex="0" aria-label="Hours slept" aria-valuemin="3" aria-valuemax="11" aria-valuenow="${h || 3}" aria-valuetext="${h ? `${h} hours, ${word}` : 'Not set'}"><svg viewBox="-112 -112 224 122" aria-hidden="true"><g class="ticks">${ticks}</g><circle class="knob" r="9" cx="${(91.500 * Math.cos(k)).toFixed(1)}" cy="${(-91.500 * Math.sin(k)).toFixed(1)}"/></svg><div class="read">${num(h ? `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}` : '0:00')}<small>${word}</small></div></div>`;
}
const member = a => `<div class="member"><div><h3>${esc(a.name)}</h3><small>${esc(a.tool)} in ${esc(a.project)}</small></div><span class="state ${esc(a.status)}">${a.status === 'busy' ? 'Working' : esc(a.status)}</span></div>`;
const read = t => t.split(/\r?\n/).map(l => /^#{1,6} /.test(l) ? `<h4>${esc(l.replace(/^#+ /, ''))}</h4>` : `<p>${esc(l.replace(/^(\s*)- \[x\] /i, '$1★ ').replace(/^(\s*)- \[ \] /, '$1☆ ').replace(/\*\*|\[\[|\]\]/g, ''))}</p>`).join('');
function statStar(pts) {
  const keys = Object.keys(STATS), lv = k => LEVELS.filter(n => pts[k] >= n).length;
  const at = (i, r) => { const a = 2 * Math.PI * i / 5 - Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a)]; };
  const ring = r => keys.map((_, i) => at(i, r).map(n => n.toFixed(1)).join(',')).join(' ');
  return `<svg class="star" viewBox="-232 -172 464 330" role="img" aria-label="${keys.map(k => `${k} level ${lv(k)}`).join(', ')}"><path d="${starPath(150, 62)}" class="bg"/>${[1, 2, 3, 4, 5].map(n => `<polygon points="${ring(n * 21)}" class="grid-line"/>`).join('')}<polygon points="${keys.map((k, i) => at(i, lv(k) * 21).join(',')).join(' ')}" class="me"/>${keys.map((k, i) => { const [x, y] = [[0, -148], [154, -62], [118, 128], [-118, 128], [-154, -62]][i], next = LEVELS[lv(k)]; return `<g transform="translate(${x} ${y})"><text y="0">${k[0].toUpperCase() + k.slice(1)} ${lv(k)}</text><text class="lv" y="15">${STATS[k][lv(k) - 1]}${next ? `, ${next - pts[k]} to go` : ''}</text></g>`; }).join('')}</svg>`;
}
function spark(all) {
  const w = all.slice(0, 30).reverse();
  if (w.length < 2) return '<p class="empty">Log your weight twice to see the line.</p>';
  const v = w.map(g => g.weight), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const p = v.map((n, i) => `${i / (v.length - 1) * 400},${80 - (n - lo) / span * 70}`);
  return `<svg class="spark" viewBox="0 0 400 90" preserveAspectRatio="none" role="img" aria-label="Weight from ${v[0]} to ${v.at(-1)} kg"><polygon points="0,90 ${p.join(' ')} 400,90"/><polyline points="${p.join(' ')}" vector-effect="non-scaling-stroke"/></svg><p><b>${v.at(-1)} kg</b> now. ${fmt(day(w[0].date), { day: 'numeric', month: 'short' })}: ${v[0]} kg. Lowest ${lo}, highest ${hi}.</p>`;
}

/* ---------- drawing ---------- */
// Lists show whole rows only, and say how many more there are.
const ROWS = '.task, .slot, .chain, .take, .proj, .member, .lesson, .subj > div, .hub, h3, .empty, .goal';
function fit() {
  for (const box of document.querySelectorAll('.board .scroll')) {
    const view = box.getBoundingClientRect(), rows = [...box.querySelectorAll(ROWS)].filter(r => !r.parentElement.closest(ROWS)), low = r => r.getBoundingClientRect().bottom - view.top;
    let more = box.nextElementSibling?.matches('.more') ? box.nextElementSibling : null, seen = rows;
    if (box.scrollHeight - box.scrollTop - box.clientHeight > 12) { seen = rows.filter(r => low(r) <= box.clientHeight - 24); while (seen.at(-1)?.matches('h3')) seen.pop(); }
    const left = rows.slice(seen.length).filter(r => !r.matches('h3')).length;
    box.style.setProperty('--cut', left && seen.length ? `${Math.ceil(low(seen.at(-1)))}px` : '100%');
    if (!left || !seen.length) { more?.remove(); continue; }
    if (!more) { more = document.createElement('button'); more.className = 'more goal'; more.onclick = () => box.scrollTo({ top: box.scrollTop + parseFloat(box.style.getPropertyValue('--cut')), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); box.after(more); }
    if (more.textContent !== `${left} more`) more.textContent = `${left} more`;
    more.style.left = `${box.offsetLeft + 8}px`;
  }
}
addEventListener('resize', fit); document.addEventListener('scroll', e => e.target.matches?.('.board .scroll') && fit(), true); document.fonts.ready.then(fit);
function settle() { fit();                                            // glide from the old value to the new one
  for (const el of document.querySelectorAll('[data-v]')) { const [k, v] = el.dataset.v.split('='); if (was[k] === +v) { el.style.setProperty('--v', v); continue; } el.style.setProperty('--v', was[k] ?? 0); el.getBoundingClientRect(); el.style.setProperty('--v', v); was[k] = +v; }
}
// Carries half-typed text, the cursor and keyboard focus over to the new drawing. Returns the function that puts them back.
function keep(root) {
  const f = document.activeElement, touchedField = i => i.tagName === 'SELECT' ? i.selectedIndex !== Math.max(0, [...i.options].findIndex(o => o.defaultSelected)) : i.value !== i.defaultValue;
  const fields = [...root.querySelectorAll('form[data-do] [name]')].filter(i => i === f || touchedField(i)).map(i => ({ at: `form[data-do="${i.form.dataset.do}"] [name="${i.name}"]`, value: touchedField(i) ? i.value : null, focus: i === f, from: i.selectionStart, to: i.selectionEnd }));
  const button = root.contains(f) && (f.dataset.do ? `[data-do="${f.dataset.do}"]${['key', 'n', 'i', 'g', 'd', 't', 'id', 's'].filter(k => f.dataset[k]).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join('')}` : f.classList.contains('dial') && '.dial');
  return fresh => {
    for (const k of fields) { const i = fresh.querySelector(k.at); if (!i) continue; if (k.value !== null) i.value = k.value; if (k.focus) { i.focus({ preventScroll: true }); try { i.setSelectionRange(k.from, k.to); } catch { /* dates and numbers have no cursor to restore */ } } }
    if (button) fresh.querySelector(button)?.focus({ preventScroll: true });
  };
}
const monthBox = now => { const first = new Date(now.getFullYear(), now.getMonth(), 1), start = plus(first, -((first.getDay() + 6) % 7)); return `<div class="mini-month">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<i>${d}</i>`).join('')}${Array.from({ length: Math.ceil((((first.getDay() + 6) % 7) + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7) * 7 }, (_, i) => { const d = plus(start, i), k = ymd(d); return `<button data-do="pick" data-d="${k}" aria-pressed="${k === picked}" class="${d.getMonth() === now.getMonth() ? '' : 'out'} ${k === S.today ? 'now' : ''} ${planOn(k).length || dueOn(k).length ? 'has' : ''}" aria-label="${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}">${d.getDate()}</button>`; }).join('')}</div>`; };

/* ---------- your own layout ---------- */
let arranging = false, undo = [], saving = Promise.resolve();
// Until you change something, College takes the place of Medals as soon as there is a timetable.
const standard = () => DEFAULT.map(t => t.id === 'medals' && (S.college.classes.length || Object.keys(S.college.before).length) ? { ...t, id: 'college' } : t);
const tiles = () => (S.board || standard()).filter(known);
const room = id => least(tiles().find(t => t.id === id));
function place() {
  const boardEl = $('.board'), all = [...tiles()].sort((a, b) => a.y - b.y || a.x - b.x); boardEl.classList.toggle('arranging', arranging); boardEl.classList.toggle('bare', !all.length);
  for (const t of all) {
    const el = boardEl.querySelector(`[data-w="${t.id}"]`); if (!el) continue;
    for (const [k, v] of Object.entries({ '--x': t.x + 1, '--y': t.y + 1, '--w': t.w, '--h': t.h, '--w6': t.w < 3 ? 2 : t.w < 6 ? 3 : 6 })) el.style.setProperty(k, v);
    if (arranging === !!el.querySelector(':scope > .grip')) continue;
    if (!arranging) { el.querySelector(':scope > .grip').remove(); for (const c of el.children) c.inert = false; continue; }
    for (const c of el.children) c.inert = true;
    el.insertAdjacentHTML('beforeend', `<div class="grip" tabindex="0" role="group" aria-label="${esc(nameOf(t))}. Arrow keys move it, Shift and arrow keys change the size, Delete takes it off."><span class="tag">${t.kind === 'picture' ? `<button class="pill" data-do="tile-whole" data-id="${t.id}">${t.whole ? 'Fill the tile' : 'Show all of it'}</button>` : ''}<button class="round" data-do="tile-off" data-id="${t.id}" aria-label="Take ${esc(nameOf(t))} off the board">×</button></span><i class="corner" aria-hidden="true"></i></div>`);
  }
  // Reading order follows the places, for the keyboard and for narrow windows.
  let last = null; for (const t of all) { const el = boardEl.querySelector(`[data-w="${t.id}"]`); if (!el) continue; if (!moving && (last ? last.nextElementSibling !== el : boardEl.firstElementChild !== el)) { const f = document.activeElement, had = el.contains(f); last ? last.after(el) : boardEl.prepend(el); if (had) f.focus({ preventScroll: true }); } last = el; }
}
// Every step is saved at once, one after the other, and can be undone while you arrange.
function lay(next, { silent } = {}) {
  if (!silent) undo.push(S.board); S.board = next; laying++;
  saving = saving.then(() => post('/api/board', { tiles: next })).catch(e => toast(`Not saved: ${e.message}`)).finally(() => { laying--; });
  draw(); return saving;
}
// The first hole that is big enough, else the end.
function hole(w, h) {
  const all = tiles(), end = Math.max(0, ...all.map(t => t.y + t.h));
  for (let y = 0; y <= end; y++) for (let x = 0; x <= COLS - w; x++) if (!all.some(t => x < t.x + t.w && t.x < x + w && y < t.y + t.h && t.y < y + h)) return { x, y };
}
async function put(tile, at) {
  const [, w, h] = tile.kind ? OWN[tile.kind] : WIDGETS[tile.id], t = { w, h, ...tile }; Object.assign(t, at ? { x: Math.min(at.x, COLS - t.w), y: at.y } : hole(t.w, t.h));
  const done = lay(slide([...tiles(), t], t.id)), el = $(`.board [data-w="${t.id}"]`);
  el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el?.classList.add('fresh'); setTimeout(() => el?.classList.remove('fresh'), 1400); await done;
}
const newId = kind => `${kind}-${crypto.randomUUID().slice(0, 8)}`;
async function upload(f) {
  const url = await new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result); r.onerror = () => no(new Error('The picture could not be read.')); r.readAsDataURL(f); });
  return (await post('/api/picture', { data: url.slice(url.indexOf(',') + 1) })).file;
}
document.querySelector('[data-wall]').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  run(async () => {
    const url = URL.createObjectURL(f);
    try {
      if (f.size > 25 << 20) throw new Error('Choose a picture under 25 MB.');
      const img = new Image(); img.src = url;
      await img.decode().catch(() => { throw new Error('Cannot open this picture. Try a JPEG or PNG.'); });
      await post('/api/setup', { wall: await upload(f) });
      localStorage.wallSource = 'photo'; pick = localStorage.scene = 'glass';
      await refresh(true);
    } catch (error) { $('#look-status').textContent = error.message; }
    finally { URL.revokeObjectURL(url); }
  }, 'wall');
});
async function addPictures(files, at) {
  const good = [...files].filter(f => f.type.startsWith('image/') || /\.(heic|avif)$/i.test(f.name)); if (!good.length) throw new Error('That is not a picture.');
  for (const f of good) {
    if (f.size > 25 << 20) throw new Error(`${f.name || 'The picture'} is bigger than 25 MB.`);
    const file = await upload(f);
    const img = new Image(); img.src = `/pictures/${file}`; await img.decode().catch(() => {});
    const w = 3, wide = ($('.board').clientWidth + 18) / COLS * w - 18, h = img.naturalWidth ? Math.min(14, Math.max(2, Math.round((wide * img.naturalHeight / img.naturalWidth + 18) / 42))) : 6;
    await put({ id: newId('picture'), kind: 'picture', file, w, h, title: (f.name || '').replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 60).trim() || 'Picture' }, at);
  }
}
const shelf = () => `<div class="palette" role="toolbar" aria-label="Arrange the board"><p>Drag a tile to move it, or pull its corner to resize it. You can also drop a picture on the board.</p><div class="pieces"><button class="pill solid" data-os="panel" data-arg="Gallery">Gallery</button><span>Your own</span>${Object.entries(OWN).map(([k, [n]]) => `<button class="pill mine" data-do="tile-own" data-t="${k}">+ ${n}</button>`).join('')}${tiles().filter(t => !t.kind).length < Object.keys(WIDGETS).length ? '<span>Widgets</span>' : ''}${Object.entries(WIDGETS).filter(([id]) => !tiles().some(t => t.id === id)).map(([id, [n]]) => `<button class="pill" data-do="tile-on" data-id="${id}">+ ${n}</button>`).join('')}</div><div class="ends"><button class="goal" data-do="tile-undo" ${undo.length ? '' : 'disabled'}>Undo</button><button class="goal" data-do="tile-reset">Original layout</button><button class="go" data-do="arrange">Done</button></div></div>`;
// Sticky notes save themselves a moment after you stop writing.
let inkTimer;
async function saveSticky(el) { clearTimeout(inkTimer); if (el.dataset.dirty === undefined) return; const text = el.value; delete el.dataset.dirty; const t = S.board?.find(x => x.id === el.dataset.tile); try { await post('/api/tile', { id: el.dataset.tile, text }); if (t) t.text = text; } catch (e) { el.dataset.dirty = ''; toast(`The sticky note is not saved: ${e.message}`); } }

function swap(id, html) {                                      // only redraw a widget that changed
  if (cache[id] === html) return;
  const el = $(`[data-w="${id}"]`); if (el.querySelector('.goalbox, [data-tile]:focus, [data-dirty], [data-open]')) return;   // something is being typed here
  const t = document.createElement('template'), top = el.querySelector('.scroll')?.scrollTop, back = keep(el);
  t.innerHTML = html; const fresh = t.content.firstElementChild; el.replaceWith(fresh); cache[id] = html;
  if (top && fresh.querySelector('.scroll')) fresh.querySelector('.scroll').scrollTop = top;
  back(fresh);
}
const head = (n, h) => `<h1>${n.getMonth() + 1}/${n.getDate()}</h1><em>${fmt(n, { weekday: 'short' })}</em><p>${h === 0 ? 'dark hour' : h < 5 ? 'late night' : h < 8 ? 'early morning' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 20 ? 'evening' : 'night'}</p>${signs()}<time>${hm(n)}</time>`;
function draw() {
  const n = new Date(), h = n.getHours();
  document.documentElement.toggleAttribute('data-pixel', pick === 'pixel');
  looks.sync(pick, S.setup.wall, !onWindows());
  document.documentElement.toggleAttribute('data-glass', pick === 'glass');   // glass wears the night inks
  document.documentElement.dataset.scene = pick === 'night' || pick === 'pixel' || pick === 'glass' || (pick === 'auto' && (h < 6 || h > 18)) ? 'night' : 'paper';
  const bar = SCREENS.map((s, i) => `<button data-do="go" data-s="${s}" ${s === screen ? 'aria-current="page"' : ''}>${icon(['day', 'ring', 'cap', 'gym', 'folder', 'note', 'pen', 'terminal'][i])}${s}<kbd>${i + 1}</kbd></button>`).join('') + `<button data-os="panel" data-arg="Gallery">${icon('ring')}Widgets</button><button class="push" data-do="appearance" aria-haspopup="dialog" aria-label="Appearance">${icon('party')}Appearance</button><button data-do="sound" aria-pressed="${!quiet}">${icon('say')}Sound ${quiet ? 'off' : 'on'}</button>`, menu = $('#menu'), at = [...menu.children].indexOf(document.activeElement);
  if (cache.menu !== bar) { menu.innerHTML = bar; menu.children[at]?.focus(); cache.menu = bar; }
  if (screen === 'Today') {
    if (moving) return;                                        // nothing changes under your hand
    const on = new Set(tiles().map(t => t.id)), parts = board().filter(p => on.has(p[0])), top = arranging ? `<h1>Your board</h1>${shelf()}` : head(n, h);
    if (shown === 'Today') {
      const el = $('#stage > header'); if (cache.head !== top) { const back = keep(el); el.innerHTML = cache.head = top; back(el); }
      for (const old of $('.board').querySelectorAll(':scope > [data-w]')) if (!on.has(old.dataset.w)) { delete cache[old.dataset.w]; old.remove(); }
      for (const [id, html] of parts) if ($(`[data-w="${id}"]`)) swap(id, html); else { $('.board').insertAdjacentHTML('beforeend', html); cache[id] = html; }
    } else {
      $('#stage').innerHTML = `<header>${top}</header><div class="board">${parts.map(p => p[1]).join('')}</div>`; cache = Object.fromEntries(parts); cache.menu = bar; cache.head = top;
      handles($('.board'), { get: () => tiles().map(t => ({ ...t })), set: next => { S.board = next; place(); }, done: before => { const now = S.board; S.board = before; lay(now); }, least: room, remove: id => ACT['tile-off']({ id }) });
    }
    $('#stage > header').classList.toggle('arrange', arranging); place();
    daily.prepareSketch(); daily.tick(); hear();
  } else if (screen === 'Work') {
    mountWork($('#stage'), S);
  } else if (screen === 'Napkin') {
    const night = document.documentElement.dataset.scene === 'night';
    if (shown !== 'Napkin') napkin.mount($('#stage'), { post, toast, ago, dark: () => night, projects: () => S.projects.map(p => p.name), explainers: () => S.explainers, done: (seen) => { if (!seen) hud('Napkin ready'); chime([196, 247, 294]); } });
    napkin.theme(night);
  } else {
    const back = shown === screen && keep($('#stage'));
    $('#stage').innerHTML = `<header><h1>${screen}</h1></header>${VIEWS[screen]()}`;
    if (back) back($('#stage'));
  }
  $('#stage').classList.toggle('wide', screen === 'Napkin'); shown = screen; settle(); document.title = screen; seen = JSON.stringify(S);
  (window.webkit?.messageHandlers?.hideout ?? window.chrome?.webview)?.postMessage({ pick, night: document.documentElement.dataset.scene === 'night', ...(S && timer() && { until: timer().until, what: timer().what || 'Focus' }) });
}
function go(s) {
  if (s === screen) return;
  if (screen === 'Napkin') napkin.leave();
  arranging = false; undo = []; const ink = $('[data-dirty]'); if (ink) saveSticky(ink);
  screen = s; history.replaceState(null, '', `#${s.toLowerCase()}`);
  gymDay = null; if (s === 'Today') picked = S.today;
  draw(); scrollTo(0, 0); const st = $('#stage'); st.focus({ preventScroll: true });
  st.classList.remove('enter'); void st.offsetWidth; st.classList.add('enter'); setTimeout(() => st.classList.remove('enter'), 600);
}
const typing = () => [...document.querySelectorAll('#stage input:not([type=radio]), #stage textarea, #stage select')].some(i => i === document.activeElement || (i.value !== i.defaultValue && i.tagName !== 'SELECT'));
let soon;
async function refresh(force) {
  try { await load(); clearTimeout(soon); if (Object.values(S.apps).some(a => a?.status === 'waiting') || (byPhone() && S.apps.icloudems.busy)) soon = setTimeout(refresh, S.apps.icloudems.busy ? 4000 : 1500);   // an app is still answering
    if (force || screen === 'Today' || (!typing() && JSON.stringify(S) !== seen)) draw(); }
  catch (e) { toast(S ? 'Lost the dashboard server. Start it again, then reload.' : e.message); if (!S) $('#stage').innerHTML = '<p class="loading">The server is not running.</p>'; }
}

/* ---------- actions ---------- */
const ACT = {
  arrange() { arranging = !arranging; undo = []; draw(); if (!arranging) scrollTo(0, 0); $(arranging ? '.palette .go' : '[data-do=arrange]')?.focus({ preventScroll: true }); },
  async 'tile-on'(d) { if (!tiles().some(t=>t.id===d.id)) { await put({id:d.id,...d.size}); daily.poll(); } },
  'tile-own'(d) { if (d.t !== 'picture') return put({ id: newId(d.t), kind: d.t, ...(d.t === 'sticky' && { text: '' }) }); const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'image/png,image/jpeg,image/gif,image/webp,image/heic,image/avif'; i.hidden = true; document.body.append(i);   // Safari's engine forgets a loose one while you are still choosing
    i.onchange = () => { i.remove(); run(() => addPictures(i.files), 'pictures'); }; i.oncancel = () => i.remove(); i.click(); },
  'tile-off': d => { const t = tiles().find(x => x.id === d.id); toast(`${nameOf(t)} is off the board. Undo brings it back.`); return lay(slide(tiles().filter(x => x.id !== d.id))); },
  'tile-whole': d => lay(tiles().map(t => t.id === d.id ? { ...t, whole: !t.whole } : t)),
  'tile-undo'() { if (undo.length) return lay(undo.pop(), { silent: true }); },
  // Your pictures, notes and countdowns stay. They go below the original tiles.
  'tile-reset'() { const own = tiles().filter(t => t.kind), start = standard(), end = Math.max(...start.map(t => t.y + t.h)); return lay(own.length ? slide([...start, ...own.map(t => ({ ...t, y: t.y + end }))]) : null); },
  'countdown-edit'(d, b) { const t = S.board.find(x => x.id === d.id), el = b.closest('.card'); el.querySelectorAll(':scope > :not(h2, .grip)').forEach(x => x.remove()); b.remove(); el.insertAdjacentHTML('beforeend', countdownForm(t)); el.querySelector('form').dataset.open = ''; el.querySelector('[name=title]').focus(); },
  go: d => go(d.s),
  'college-import'() {
    const fold=$('[data-fold="college"]');fold.open=true;
    const input=fold.querySelector('form[data-do="attendance"] textarea');input.focus();input.scrollIntoView({block:'center'});
  },
  appearance() { looks.show(); },
  background(d) { localStorage.wallSource = d.source; ACT.scene({ to: 'glass' }); },
  motion() { looks.toggle(); },
  scene(d) { const all = scenes(); pick = all.includes(d?.to) ? d.to : all[(all.indexOf(pick) + 1) % all.length]; localStorage.scene = pick; draw(); },
  add: d => setLog(d.key, (d.key === 'weight' ? +$('.w-weight .num').textContent : val(d.key)) + +d.n),
  set: d => setLog(d.key, +d.n),
  async launch(d) { await post('/api/launch', { app: d.n }); },
  async app(d) { await post('/api/app', { name: d.n, on: d.t === 'on' }); if (d.t === 'on' && !onWindows() && !(d.n === 'icloudems' && byPhone())) toast('Click Allow if macOS asks.'); await refresh(true); },
  async music(d) { if (d.t === 'toggle') { S.apps.music.playing = !S.apps.music.playing; draw(); } try { await post('/api/music', { action: d.t }); } finally { await refresh(true); } },
  async reminder(d, el) { const on = el.getAttribute('aria-checked') !== 'true'; await mark(el, on, () => post('/api/reminder', { id: d.id, done: on })); },
  async 'link-remove'(d) { await post('/api/calendar-link-remove', { id: d.id }); toast(`${d.name} is removed.`); await refresh(true); },
  async 'wall-off'() { await post('/api/setup', { wall: '' }); if (localStorage.wallSource === 'photo') localStorage.wallSource = 'alpine'; await refresh(true); },
  async 'college-sync'() { gotTool = false; if (!S.apps.icloudems.on) await post('/api/app', { name: 'icloudems', on: true }); await post('/api/college-sync', {}); toast(byPhone() ? 'Looking for your phone.' : 'Reading iCloudEMS. This takes a few minutes.'); await refresh(true); },
  'phone-steps'(d) { localStorage.phoneSteps = d.on === 'on' ? '1' : ''; if (screen === 'College') draw(); else go('College'); },
  async 'phone-tool'() { toolBusy = true; toolError = ''; draw(); try { await post('/api/phone-tool', {}); gotTool = true; toast('Google\'s phone tool is ready.'); } catch (e) { toolError = e.message; } finally { toolBusy = false; await refresh(true); $('[data-do=college-sync]')?.focus({ preventScroll: true }); } },
  week(d) { const now = monday(); weekAt = d.d ? Math.floor((day(d.d) - now) / 6048e5 + .02) : +d.n ? weekAt + +d.n : 0; draw(); },
  async lesson(d) { const m = S.college.marks[d.d]?.[d.id]; await post('/api/attend', { date: d.d, id: d.id, went: !m ? true : m.went ? false : null }); if (!m) chime([196]); await refresh(true); },
  async holiday(d) { await post('/api/holiday', { from: d.d, to: d.e || d.d, name: d.n || 'No college', off: d.t === 'off' }); await refresh(true); },
  async attend(d) { const date = onDay(), went = d.t === 'yes'; await post('/api/attend', { date, id: d.id, went: S.college.marks[date]?.[d.id]?.went === went ? null : went }); if (went) chime([196]); await refresh(true); },
  goal(d, el) {
    const i = document.createElement('input'); i.type = 'number'; i.min = 1; i.value = S.goals[d.key]; i.className = 'goalbox'; i.setAttribute('aria-label', 'New goal');
    let over = false; const end = save => { if (over) return; over = true; const v = +i.value; i.replaceWith(el); if (save && v > 0 && v !== S.goals[d.key]) run(async () => { await post('/api/goal', { key: d.key, value: v }); await refresh(true); }); };
    i.onkeydown = e => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; i.onblur = () => end(true);
    el.replaceWith(i); i.focus(); i.select();
  },
  other() { other++; draw(); },
  begin(d) { return ACT.timer(d); },
  timer(d) { other = 0; localStorage.timer = JSON.stringify({ minutes: +d.n, until: Date.now() + d.n * 6e4, date: S.today, ...(d.t && { what: d.t }) }); chime([196]); draw(); playFocus(true); },
  'timer-stop': () => stopTimer(),
  async 'gym-tap'(d) { const date = onDay(), old = S.gym.find(g => g.date === date); await post('/api/gym', { date, type: d.t, weight: val('weight') || old?.weight, note: old?.note }); chime(); await refresh(true); },
  async 'habit-quick'(d) { await post('/api/habit-add', { name: d.n, stat: d.stat }); await refresh(true); },
  async today(d) { await post('/api/task', { text: S.tasks[d.g][d.i].raw.replace(/^.*?\[.\]\s+/, '') }); chime([196]); await refresh(true); },
  async 'make-note'() { await post('/api/make-note', {}); await refresh(true); },
  try(d) { const i = $('form[data-do=say] input'); i.value = d.t; i.focus(); i.select(); hear(); },
  sound() { quiet = !quiet; localStorage.quiet = quiet ? '1' : ''; chime(); draw(); },
  async tick(d, el) {
    const t = S.tasks[d.group][d.i], on = !t.done;
    await mark(el, on, () => post('/api/tick', { file: t.file, line: t.line, raw: t.raw, done: on }));
    if (on && d.group === 'today' && S.tasks.today.every(x => x.done)) { hud('All targets down'); chime([196, 247, 294, 392]); }
  },
  async habit(d, el) { const on = d.done === 'true', date = onDay(); await mark(el, on, () => post('/api/habit', { id: d.id, date, done: on })); if (on && S.habits.every(h => h.days.includes(date))) { hud('Every habit done'); chime([196, 247, 294, 392]); } },
  async 'habit-remove'(d, el) { if (el.dataset.sure) { await post('/api/habit-remove', { id: d.id }); await refresh(true); } else { el.dataset.sure = 1; el.textContent = 'Remove it and its history?'; } },
  async 'problem-remove'(d, el) { if (el.dataset.sure) { await post('/api/problem-remove', { id: d.id }); await refresh(true); } else { el.dataset.sure = 1; el.textContent = 'Really remove?'; } },
  async review(d) {
    await post('/api/problem-review', { id: d.id, again: d.t === 'again' }); chime([196, 247]); await refresh(true);
    const p = S.problems.find(x => x.id === d.id), n = p?.due && gap(S.today, p.due);
    if (p) toast(p.due ? `${p.name} comes back ${n === 1 ? 'tomorrow' : `in ${n} days`}.` : `${p.name} is learned. Well done.`);
  },
  async 'event-remove'(d) { await post('/api/event-remove', { id: d.id }); await refresh(true); },
  pick(d) { picked = d.d; draw(); $(`.day[data-d="${picked}"]`)?.focus(); },
  month(d) { if (+d.n) month = new Date(month.getFullYear(), month.getMonth() + +d.n, 1); else { month = new Date(); picked = S.today; } draw(); },
  async calendar() { await post('/api/calendar-refresh', {}); toast(onWindows() ? 'Reading your calendars.' : 'Asking your Mac calendar. Click Allow if macOS asks.'); setTimeout(() => refresh(), 6000); },
  async open(d) { await post('/api/open', { path: d.path }); },
  async note(d) { if (d.path.startsWith('🧻 Napkins/')) { napkin.show(d.path); go('Napkin'); return; } const r = await fetch(`/api/note?path=${encodeURIComponent(d.path)}`); if (!r.ok) throw new Error('That note could not be opened.'); note = await r.json(); draw(); },
};
const FORMS = {
  async countdown({ id, title, date }, f) { await post('/api/tile', { id, title, date }); delete f.dataset.open; delete cache[id]; },
  async say({ text }) {
    const w = understand(text, S.today, val);
    if (w.error) throw new Error(w.error);
    if (w.log) await setLog(...w.log); else if (w.gym) await ACT['gym-tap']({ t: w.gym }); else if (w.problem) await FORMS['problem-add']({ name: w.problem });
    else if (w.remind) { await post('/api/reminder-add', w.remind); toast(onWindows() ? 'Added to your reminders.' : 'Added to Apple Reminders.'); }
    else if (w.note) { await post('/api/capture', { text: w.note }); toast("Saved in today's note."); }
    else if (w.event) { await post('/api/event-add', w.event); picked = w.date < S.today ? S.today : w.date; toast(`Added on ${fmt(day(w.date), { weekday: 'long', day: 'numeric', month: 'long' })}.`); }
    else { await post('/api/task', { text: w.task }); chime([196]); }
  },
  async 'problem-add'({ name }) { await post('/api/problem-add', { name, date: onDay() }); chime([196, 247]); toast(`${name.trim()} comes back for revision ${fixing() ? 'soon' : 'tomorrow'}.`); },
  async timetable(f) { await post('/api/timetable', { text: f.text }); toast('Timetable saved.'); },
  async holiday(f) { await post('/api/holiday', { from: f.from, to: f.to || f.from, name: f.name, off: true }); toast('Holiday saved. Those classes do not count.'); },
  async 'calendar-link'(f) { const { found } = await post('/api/calendar-link', { url: f.url, name: f.name }); toast(`${f.name} is connected, with ${found} event${found === 1 ? '' : 's'}.`); },
  async setup(f) { await post('/api/setup', { vault: f.vault, projects: f.projects, leetcode: f.leetcode.trim() }); toast('Saved.'); },
  async 'term-end'(f) { await post('/api/term-end', { date: f.date }); toast(f.date ? 'Now I count every class until that day.' : 'Term end removed.'); },
  async attendance(f) { const { read } = await post('/api/attendance-paste', { text: f.text }); toast(`Read ${Object.entries(read).map(([n, [a, b]]) => `${n} ${a}/${b}`).join(', ')}`); },
  async task(f) { await post('/api/task', { text: f.text }); },
  async 'habit-add'(f) { await post('/api/habit-add', f); },
  async gym(f) { await post('/api/gym', { date: f.date, type: f.type, note: f.note, ...(f.weight && { weight: +f.weight }) }); gymDay = null; if (f.type !== 'rest') { chime(); toast('Logged. Guts went up.'); } },
  async event(f) { const s = new Date(`${picked}T${f.from}`), e = new Date(`${picked}T${f.to}`); if (e <= s) throw new Error('The end time must be after the start.'); await post('/api/event-add', { title: f.title, start: s.toISOString(), end: e.toISOString(), url: f.url }); },
  async capture(f) { await post('/api/capture', { text: f.text }); toast("Saved in today's note."); },
  async search(f) { const q = f.q.trim(); if (!q) { found = null; return; } const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`); if (!r.ok) throw new Error('Search did not work.'); found = Object.assign(await r.json(), { q }); },
};
const busy = new Set();                                        // the same button twice is ignored, a different one is not
async function run(fn, key) { if (busy.has(key)) return; busy.add(key); try { await fn(); } catch (e) { toast(e.message); } finally { busy.delete(key); } }
document.addEventListener('click', e => { const b = e.target.closest('button[data-do]'); if (b) run(() => ACT[b.dataset.do](b.dataset, b), JSON.stringify(b.dataset)); });
document.addEventListener('toggle', e => { if (e.target.dataset?.fold) localStorage[`fold-${e.target.dataset.fold}`] = e.target.open ? '1' : ''; }, true);
document.addEventListener('submit', e => {
  const f = e.target, name = f.dataset.do; if (!name) return;   // the Napkin screen has its own forms
  e.preventDefault();
  run(async () => { await FORMS[name](Object.fromEntries(new FormData(f)), f); $(`form[data-do="${name}"]`)?.reset(); await refresh(true); }, `form ${name}`);
});
document.addEventListener('input', e => { if (e.target.closest('form[data-do=say]')) hear(); if (e.target.dataset.tile) { e.target.dataset.dirty = ''; clearTimeout(inkTimer); inkTimer = setTimeout(saveSticky, 700, e.target); } });
document.addEventListener('focusout', e => { if (e.target.dataset?.tile) saveSticky(e.target); });
// Drop pictures anywhere on the board, or paste one.
const holdsFiles = e => !daily.open() && !$('#appearance').open && screen === 'Today' && [...(e.dataTransfer?.types || [])].includes('Files');
document.addEventListener('dragover', e => { if (holdsFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('drop', e => { if (!holdsFiles(e)) return; e.preventDefault(); const r = $('.board').getBoundingClientRect(), files = [...e.dataTransfer.files], at = innerWidth > 1240 || arranging ? { x: Math.max(0, Math.min(COLS - 1, Math.floor((e.clientX - r.left) / ((r.width + 18) / COLS)))), y: Math.max(0, Math.floor((e.clientY - r.top) / 42)) } : null; run(() => addPictures(files, at), 'pictures'); });
document.addEventListener('paste', e => { const files = [...(e.clipboardData?.files || [])]; if (!daily.open() && !$('#appearance').open && screen === 'Today' && files.length && !e.target.closest('input, textarea')) { e.preventDefault(); run(() => addPictures(files), 'pictures'); } });
document.addEventListener('keydown', e => { if (!daily.open() && !$('#appearance').open && arranging && !e.defaultPrevented && !moving) { if (e.key === 'Escape') ACT.arrange(); else if (e.key === 'z' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(ACT['tile-undo'], 'undo'); } } });
// Another day in the gym form shows what is logged there. Anything already typed is kept.
document.addEventListener('change', e => {
  const i = e.target;
  if (i.name === 'via') { run(async () => { try { await post('/api/college-via', { via: i.value }); localStorage.phoneSteps = i.value === 'phone' ? '1' : ''; } finally { await refresh(true); } }, 'via'); return; }
  if (i.dataset.pick === 'focus-list') { run(async () => { await post('/api/focus-list', { name: i.value }); await refresh(true); }, 'list'); return; }
  if (!i.matches('form[data-do=gym] [name=date]') || !(i.value > '2020' && i.value <= S.today)) return;
  const typed = ['weight', 'note'].some(n => i.form.elements[n].value !== i.form.elements[n].defaultValue);
  gymDay = i.value; draw();
  if (typed && S.gym.some(g => g.date === gymDay)) toast('That day already has a workout. Saving replaces it.');
});
for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, () => { touched = Date.now(); });
document.addEventListener('keydown', e => { if (daily.open() || $('#appearance').open || e.metaKey || e.ctrlKey || e.altKey || screen === 'Napkin' || e.target.closest('input, textarea, select')) return; const s = SCREENS[e.key - 1]; if (s && S) go(s); });
addEventListener('hashchange', () => { const s = SCREENS.find(x => x.toLowerCase() === location.hash.slice(1)); if (s && S) go(s); });

// Sleep dial: redraw while dragging, save once at the end.
const dialHours = e => { const b = $('.dial svg').getBoundingClientRect(), x = e.clientX - b.x - b.width / 2, y = b.y + b.height * 112 / 122 - e.clientY; const a = Math.atan2(Math.max(0, y), x); return Math.round((3 + (1 - a / Math.PI) * 8) * 4) / 4; };
let dragging = null;
const paint = h => { dragging = h; const d = $('.dial'), t = document.createElement('template'); t.innerHTML = dial(h); d.innerHTML = t.content.firstElementChild.innerHTML; };
document.addEventListener('pointerdown', e => { const d = e.target.closest('.dial'); if (!d) return; d.setPointerCapture(e.pointerId); paint(dialHours(e)); });
document.addEventListener('pointermove', e => { if (dragging !== null) { const h = dialHours(e); if (h !== dragging) paint(h); } });
for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, () => { if (dragging === null) return; const h = dragging; dragging = null; cache.sleep = ''; run(() => setLog('sleep', h), 'sleep'); });
document.addEventListener('keydown', e => { if (!e.target.classList?.contains('dial')) return; const by = { ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25 }[e.key]; if (by) { e.preventDefault(); run(() => setLog('sleep', Math.max(3, Math.min(11, (val('sleep') || 7) + by))), 'sleep'); } });

let dayTry = 0;
setInterval(() => {
  const t = timer(), c = $('header time'), now = Date.now(); if (c) c.textContent = hm(now);
  if (!S) return;
  if (ymd(new Date()) !== S.today && now > dayTry) { dayTry = now + 20000; refresh(true); }   // midnight
  if (fixing() && now - touched > 6e5) { picked = S.today; draw(); }                          // never left on an old day by accident
  if (!t) return;
  if (!leftNow(t)) { if (now > againAt) run(stopTimer, 'timer'); } else document.querySelectorAll('.w-focus .clock .num, .w-now .why .num').forEach(b => { b.outerHTML = num(mmss(leftNow(t))); });
}, 1000);
// The menus of the Mac and Windows apps call these.
window.hideout = { go, begin: (n, t) => ACT.timer({ n, t }), stop: () => run(stopTimer, 'timer'), scene: to => ACT.scene({ to }), sound: () => ACT.sound(), calendar: () => run(() => ACT.calendar(), 'calendar'), refresh: () => refresh(true), arrange() { go('Today'); ACT.arrange(); }, napkin, add() { go('Today'); const i = $('form[data-do=say] input'); if (i) i.focus(); else toast('Put Tell me your day back on the board first.'); } };
const mountWork = workPage(post);
const daily = dailyTools({
  state:()=>S, post, go, tiles, widgets: WIDGETS, notify:toast, plan:planOn, timer,
  act:(k,d)=>ACT[k](d), refresh:()=>refresh(true),
  redraw:()=>{
    if(S && screen==='Today' && !moving) draw();
    if(screen==='College' && $('#coursework'))$('#coursework').innerHTML=daily.coursework();
  },
  async apply(next) {
    if (moving || laying) throw Error('Finish editing the board first.');
    const ink=$('[data-dirty]'); if(ink)await saveSticky(ink);
    if ($('[data-dirty]')) throw Error('Save the sticky note first.');
    const own = new Map(tiles().filter(x=>x.kind).map(t=>[t.id,t]));
    const updated = next.map(t=>own.has(t.id)?{...own.get(t.id),x:t.x,y:t.y,w:t.w,h:t.h}:t);
    laying++;
    try { await post('/api/board',{tiles:updated}); S.board=updated; undo=[]; arranging=false; }
    finally { laying--; }
  }
});
await refresh(true);
daily.poll();
setInterval(() => { if (!document.hidden && dragging === null) refresh(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
