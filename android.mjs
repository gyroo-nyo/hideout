// Reads the timetable, attendance and holidays pages of the iCloudEMS app on your own Android phone, over USB. The Mac does the same in college/main.swift.
// It can tap only the buttons below, the home tab, the arrows and the days. It never types, never unlocks the phone, changes no settings and installs nothing.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const APP = 'com.icloudems.v2', BUTTONS = ['Attendance', 'Timetable', 'Holidays', 'Subject Wise', 'Search'], LIMIT = 40;
const NEVER = /\b(fees?|pay|payments?|forms?|apply|submit|profile|scan|scanner|qr|(sign|log) ?(in|out|off))\b/i;
// The phone joins all arguments into one line for its shell, so only these words, whole numbers and the app's own start page may go there.
const WORDS = new Set(`cmd package resolve-activity --brief am start -a -c -f -n 0x10200000 android.intent.action.MAIN android.intent.category.LAUNCHER ${APP} dumpsys window wm density input tap swipe keyevent KEYCODE_WAKEUP KEYCODE_HOME`.split(' '));
const START = /^com\.icloudems\.v2\/[\w.]+$/m;
const FILE = '/data/local/tmp/hideout.xml', DUMP = `rm -f ${FILE}; uiautomator dump ${FILE}; cat ${FILE}; rm -f ${FILE}`, TTY = 'uiautomator dump /dev/tty';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONTH = `(${MONTHS.join('|')})[a-z]*`;

// ---- what is on the screen: x, y, r and b are the edges of a node, in pixels ----
const midX = (n) => (n.x + n.r) / 2, midY = (n) => (n.y + n.b) / 2, wide = (n) => n.r - n.x, tall = (n) => n.b - n.y, area = (n) => wide(n) * tall(n);
const holds = (n, x, y) => x >= n.x && x < n.r && y >= n.y && y < n.b;
const under = (n, top) => { for (let o = n; o; o = o.up) if (o === top) return true; return false; };
const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const clean = (s) => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, dec, name) => { const n = hex ? parseInt(hex, 16) : Number(dec); return name ? CODES[name] ?? all : n <= 0x10ffff ? String.fromCodePoint(n) : ''; });
function parse(xml) {
  const out = [], open = [];
  for (const [, inside, closed, end] of xml.matchAll(/<node\b((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>|(<\/node>)/g)) {
    if (end) { open.pop(); continue; }
    const a = Object.fromEntries([...inside.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1], clean(m[2] ?? m[3])])), yes = (name) => a[name] === 'true';
    const [x, y, r, b] = (/^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(a.bounds) ?? [0, 0, 0, 0, 0]).slice(1).map(Number), secret = yes('password');
    // The calendar adds words like "selected" around the date of a day.
    const t = secret ? '' : (a.text?.trim() || a['content-desc'] || '').trim(), date = t.length < 80 && /\b[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+ \d{4}\b/.exec(t);
    const n = { t: date ? date[0] : t, x, y, r, b, cls: a.class ?? '', id: a['resource-id'] ?? '', secret, scroll: yes('scrollable'), on: yes('selected'), click: (yes('clickable') || yes('focusable')) && !yes('scrollable'), up: open.at(-1) };
    if (a.package === APP) out.push(n);
    if (!closed) open.push(n);
  }
  return out;
}
// The nodes inside the app's window, without the side menu that holds your name.
function screen(all, k) {
  const root = all.reduce((a, n) => (area(a) >= area(n) ? a : n)), menus = [];
  for (const out of all.filter((n) => /\b(sign|log) ?out\b/i.test(n.t))) { let top = out; while (top.up && wide(top.up) < wide(root) * 0.9) top = top.up; menus.push(top); }
  return { root, nodes: all.filter((n) => wide(n) > 0 && tall(n) > 0 && n.x >= root.x && n.r <= root.r + k && !menus.some((m) => under(n, m))) };
}
// How far the page moved between two dumps: the distance at which the lines of both agree. Null when nothing tells.
function moved(a, b, box) {
  const key = (n) => `${n.t}|${n.x}`, A = Map.groupBy(a, key), B = Map.groupBy(b, key), has = (map, n, y) => map.get(key(n))?.some((o) => Math.abs(o.y - y) < 3);
  // Identical rows can fill the entire viewport. No unique label is needed to confirm a stationary list.
  if (a.length === b.length && a.every((n, i) => key(n) === key(b[i]) && Math.abs(n.y - b[i].y) < 3)) return 0;
  let best = null;
  for (const dy of new Set(b.flatMap((n) => (A.get(key(n)) ?? []).map((o) => o.y - n.y)))) {
    if (Math.abs(dy) > tall(box) * 0.9) continue;
    let good = 0, bad = 0, sure = false;
    for (const [list, other, d] of [[b, A, dy], [a, B, -dy]]) for (const n of list) {
      if (n.y + d < box.y + 3 || n.b + d > box.b - 3) continue;
      // "Course Code" is there for every subject, so a line that is there only once must agree too. A heading that stands still says nothing.
      if (has(other, n, n.y + d)) { good++; sure ||= A.get(key(n)).length === 1 && B.get(key(n)).length === 1; } else if (!has(other, n, n.y)) bad++;
    }
    if (sure && bad * 4 <= good && good - bad * 4 > (best?.score ?? 0)) best = { dy, score: good - bad * 4 };
  }
  return best && (Math.abs(best.dy) < 3 ? 0 : best.dy);
}
// On a narrow phone a long text takes more lines. What is below it moves up again, because the server knows the distances of a wide window.
function unwrap(lines) {
  const wraps = [];
  for (const l of lines.filter((n) => n.cls.endsWith('TextView') && n.t.length > 7 && tall(n) >= 30)) {
    const extra = (Math.round(tall(l) / 20) - 1) * 20, last = wraps.at(-1);
    if (last && l.y < last.b - 2) { last.b = Math.max(last.b, l.b); last.extra = Math.max(last.extra, extra); } else wraps.push({ b: l.b, extra });
  }
  return lines.map((l) => ({ ...l, y: l.y - wraps.reduce((n, w) => n + (w.b <= l.y + 2 ? w.extra : 0), 0) }));
}
// The week on the timetable page: its Monday, the month above it and the days.
function weekOf({ nodes }, k) {
  const numbers = nodes.map((n) => ({ n, d: Number(/^(?:[A-Z][a-z]{0,2}\s+)?(\d{1,2})$/.exec(n.t)?.[1]) })).filter((c) => c.d).sort((a, b) => a.n.y - b.n.y);
  for (const label of nodes) {
    const m = new RegExp(`^${MONTH}\\.?(?:,? (\\d{4}))?$`).exec(label.t); if (!m) continue;
    const far = (n) => Math.hypot(midX(n) - midX(label), midY(n) - midY(label)), year = Number(m[2] ?? nodes.filter((n) => /^20\d\d$/.test(n.t)).sort((a, b) => far(a) - far(b))[0]?.t);
    for (const first of numbers.filter((c) => c.n.y >= midY(label) && c.n.y < label.b + 200 * k)) {
      const row = numbers.filter((c) => Math.abs(midY(c.n) - midY(first.n)) < 8 * k).sort((a, b) => a.n.x - b.n.x).filter((c, i, all) => c.d !== all[i - 1]?.d);
      if (row.length < 5 || !year) continue;
      // The label may name the month in which the week ends.
      for (const back of [0, 1]) {
        const day = (i) => new Date(Date.UTC(year, MONTHS.indexOf(m[1]) - back, row[0].d + i));
        if (day(0).getUTCDay() === 1 && row.every((c, i) => c.d === day(i).getUTCDate())) return { monday: day(0).toISOString().slice(0, 10), label, days: row.map((c) => c.n) };
      }
    }
  }
  return null;
}

export async function readPhone(steps, { adb, log }) {
  const pages = [], screens = [];
  let step = 'start', phone = '', serial = '', k = 1, opened = false, tty = false;   // k: pixels in one dp
  let last = null, before = '', again = 0;   // the last dump, until something is touched
  let down = 0, sure = true;   // how far the page is scrolled, and whether that is known
  const stop = (status, why) => { throw Object.assign(new Error(status), { status, why }); };

  // ---- adb ----
  const call = (args, ms = 15_000) => new Promise((done) => execFile(adb[0], [...adb.slice(1), ...args], { timeout: ms, maxBuffer: 32e6, windowsHide: true }, (e, out = '', err = '') => done({ bad: !!e, text: `${out}\n${err}`.replaceAll('\r', '') })));
  const devices = async () => (await call(['devices', '-l'])).text.split('\n').map((l) => /^(\S+)\s+(device|unauthorized|offline|authorizing|connecting|no|recovery|sideload|bootloader|rescue)\b(.*)$/.exec(l)).filter(Boolean).map(([, id, state, more]) => ({ id, state, model: /\bmodel:(\S+)/.exec(more)?.[1].replaceAll('_', ' ').slice(0, 60) ?? '' }));
  const there = async () => (await devices()).some((d) => d.id === serial && d.state === 'device');
  const shell = async (...args) => {
    if (!args.every((a) => (typeof a === 'number' ? Number.isSafeInteger(a) && a >= 0 : WORDS.has(a) || (args[0] === 'am' && START.test(a) && !/\s/.test(a))))) stop('failed', 'words');
    const r = await call(['-s', serial, 'shell', ...args.map(String)]);
    if (r.text.includes('INJECT_EVENTS')) stop('failed', 'input');   // Xiaomi and some others have an extra switch for taps over USB
    if (r.bad && !(await there())) stop('unplugged');
    if (r.bad && args[0] === 'input') stop('failed');
    return r.text;
  };
  // Only a window of this app counts. A dialog of Android, the notification shade or a format nobody knows does not.
  const inFront = async () => {
    for (let i = 0; i < 4; i++) {
      const text = await shell('dumpsys', 'window'), titles = (name) => [...text.matchAll(new RegExp(`\\b${name}=Window\\{\\S+ (?:u\\d+ )?([^}\\n]*)\\}`, 'g'))].map((m) => m[1]);
      const now = titles(text.includes('mCurrentFocus=') ? 'mCurrentFocus' : 'mFocusedWindow');
      const marks = [...text.matchAll(/\b(?:mShowingLockscreen|mDreamingLockscreen|isStatusBarKeyguard|(?:m|is)?KeyguardShowing)=(true|false)|^\s*showing=(true|false)\s*$/gm)].map((m) => m[1] ?? m[2]);
      if (marks.includes('true') || (!marks.length && now.some((t) => /^(NotificationShade|StatusBar|Keyguard|Bouncer)/.test(t)))) stop('locked');
      if (now.length) return now.every((t) => t === APP || t.startsWith(`${APP}/`));
      await wait(300);   // between two windows nothing has the focus
    }
    return false;
  };
  const touch = async (points, ...args) => {
    if (!points.every(([x, y]) => holds(last.root, x, y))) stop('failed');
    if (!(await inFront())) stop('left');
    last = null;
    await shell('input', ...args);
    await wait(250);
  };

  // ---- pages ----
  const dump = async () => {
    for (let i = 0; i < 5; i++) {
      const { text } = await call(['-s', serial, 'exec-out', tty ? TTY : DUMP], 30_000), xml = /<hierarchy\b[\s\S]*<\/hierarchy>/.exec(text)?.[0];
      if (xml) return parse(xml);
      if (!(await there())) stop('unplugged');
      if (!text.includes('idle state')) tty = !tty;
    }
    return stop('failed', 'dump');
  };
  // The page as it is now, once it no longer says "Please wait". uiautomator itself waits until nothing has changed for a second.
  const page = async () => {
    for (let i = 0; !last; i++) {
      if (i === LIMIT) stop('failed');
      const all = await dump();
      if (!all.length) { if (!(await inFront())) stop('left'); await wait(300); continue; }
      const p = screen(all, k), size = (n) => Math.round(n / k);
      screens.push(p.nodes.filter((n) => n.t || n.click || n.scroll).map((n) => ({ t: n.t, x: size(n.x - p.root.x), y: size(n.y - p.root.y), w: size(wide(n)), h: size(tall(n)), cls: n.cls.split('.').at(-1), id: n.id, click: n.click, scroll: n.scroll })));
      if (screens.length > 4) screens.shift();
      if (p.nodes.some((n) => n.t.startsWith('Please wait'))) { await wait(300); continue; }
      if (again && JSON.stringify(screens.at(-1)) === before) { again--; await wait(300); continue; }   // the answer to the tap may still be on its way
      again = 0; last = p;
    }
    return last;
  };
  const words = (p, n) => p.nodes.filter((o) => o.t && under(o, n)).map((o) => o.t).join(' ');
  const button = (p, n) => { for (let o = n; o; o = o.up) if (o.click) return area(o) < area(p.root) * 0.3 ? o : null; return null; };
  const small = (n) => wide(n) < 100 * k && tall(n) < 100 * k;
  const tap = async (p, n, retry = 0) => {
    if (!n || NEVER.test(words(p, n))) stop('failed');
    before = JSON.stringify(screens.at(-1)); again = retry;
    const x = Math.floor(midX(n)), y = Math.floor(midY(n));
    await touch([[x, y]], 'tap', x, y);
  };
  const drag = async (x1, y1, x2, y2, ms) => { const at = [x1, y1, x2, y2].map(Math.round); await touch([at.slice(0, 2), at.slice(2)], 'swipe', ...at, ms); return page(); };
  // The list that moves when a finger moves in the middle of the page.
  const scroller = (p) => {
    const all = p.nodes.filter((n) => n.scroll && tall(n) > 80 * k && !/Horizontal|ViewPager|SeekBar|Spinner/.test(n.cls)).sort((a, b) => area(b) - area(a)), big = all[0];
    return big && all.filter((n) => holds(n, midX(big), midY(big))).at(-1);
  };
  const scroll = (box, by) => drag(midX(box), midY(box) + by / 2, midX(box), midY(box) - by / 2, 800);
  const texts = (p) => p.nodes.filter((n) => n.t && n.t.length < 200), inside = (p, box = scroller(p)) => (box ? texts(p).filter((n) => n !== box && under(n, box)) : []);
  const whole = (p, box = scroller(p)) => inside(p, box).filter((n) => n.y > box.y + 1 && n.b < box.b - 1);   // a text that is cut off has a wrong place
  // Back to the top, in steps that fit: pulling further would load the page again. A page that was just opened may still be scrolled, so that is tried once.
  const top = async () => {
    let p = await page();
    for (let i = 0; down > 0 || !sure; i++) {
      const box = scroller(p), old = whole(p);
      if (!old.length) { down = 0; sure = true; break; }
      if (i === LIMIT) stop('failed', 'scroll');
      const next = await scroll(box, -(down > 0 ? Math.min(down, tall(box) / 2) + 16 * k : 48 * k)), by = moved(old, whole(next), box);
      p = next;
      if (by === null) { down = 0; sure = false; } else if (by === 0) { down = 0; sure = true; } else down = Math.max(0, down + by);
    }
    return p;
  };
  const read = async (name) => {
    let p = await page();
    const empty = p.nodes.some((n) => n.t.startsWith('No timetable available'));
    if (!empty) p = await top();
    const { root } = p, box = empty ? null : scroller(p), lines = [];
    const add = (list, off) => { for (const n of list) if (!lines.some((l) => l.t === n.t && l.x === n.x && Math.abs(l.y - n.y - off) < 4)) lines.push({ ...n, y: n.y + off, b: n.b + off }); };
    // The tabs at the bottom are no part of the page: the server looks for the lowest "Holidays".
    const fixed = texts(p).filter((n) => !(box && under(n, box)) && !(n.y > root.b - 110 * k && ['Home', ...BUTTONS].includes(n.t)));
    let off = 0;
    if (box) {
      add(inside(p).filter((n) => n.b < box.b - 1), 0);
      let now = whole(p), end = p, lost = 0, part = 0.5;
      for (let i = 0; now.length; i++) {
        if (i === LIMIT) stop('failed', 'scroll');
        const next = await scroll(box, lost ? -tall(box) / 4 : tall(box) * part), seen = whole(next), by = moved(now, seen, box);
        if (by === null) { if (++lost > 3) stop('failed', 'scroll'); part = 0.3; continue; }   // it ran too far, so back a little until both dumps share some lines
        end = next;
        if (by === 0 && !lost) break;
        off += by; down = Math.max(0, off); lost = 0;
        // A heading that stays at the top while the list moves is there already.
        const same = (n, y) => now.some((o) => o.t === n.t && o.x === n.x && Math.abs(o.y - y) < 3);
        add(seen.filter((n) => !(by && same(n, n.y) && !same(n, n.y + by) && n.y + by > box.y + 3 && n.b + by < box.b - 3)), off);
        now = seen;
        if (/^\d/.test(name) && by > 0 && by < tall(box) * part * 0.7) break;   // a day is short, so a small move is its end. A long list may only be loading more
      }
      add(inside(end).filter((n) => n.y > box.y + 1 && n.b >= box.b - 1), off);   // at the end even a line at the edge is whole
    }
    // What stands below the list goes below all of it.
    for (const n of fixed) add([n], box && midY(n) >= midY(box) ? off : 0);
    const view = lines.map((l) => ({ t: l.t, cls: l.cls, x: Math.round((l.x - root.x) / k), y: Math.round((l.y - root.y) / k), b: Math.round((l.b - root.y) / k) })).sort((a, b) => a.y - b.y || a.x - b.x);
    pages.push({ name, view: (name === 'holidays' ? view : unwrap(view)).map(({ t, x, y }) => ({ t, x, y })) });
  };

  // ---- the steps ----
  const low = (p, n) => midY(n) > p.root.b - 130 * k;
  const isLabel = (n, label) => n.t.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').replace(/\s+/g, ' ').toLowerCase() === label.toLowerCase();   // an icon can be a letter of its own in front of the word
  // Home and Notifications can flank a raised QR button. They need not form a single row.
  const homeTab = (p) => {
    const row = p.nodes.filter((n) => n.click && low(p, n) && wide(n) < wide(p.root) * 0.45 && tall(n) > 16 * k && tall(n) < 110 * k).sort((a, b) => midX(a) - midX(b));
    const named = row.find((n) => p.nodes.some((o) => under(o, n) && isLabel(o, 'Home')));
    if (named) return named;
    // Older versions expose just an icon. Never guess a different named tab is Home.
    const first = row[0];
    if (!first || /[a-z]/i.test(words(p, first)) || midX(first) >= p.root.x + wide(p.root) * 0.3) return null;
    return new Set(row.filter((n) => Math.abs(midY(n) - midY(first)) < 12 * k).map((n) => Math.round(midX(n) / k / 12))).size > 2 ? first : null;
  };
  const labelled = (p, label) => p.nodes.filter((n) => isLabel(n, label)).map((n) => ({ n, rank: (button(p, n) ? 0 : 4) + (low(p, n) ? 2 : 0) + (n.t === label ? 0 : 1) })).sort((a, b) => a.rank - b.rank)[0]?.n;
  const isHome = (p) => p.nodes.some((n) => /^search\s+modules?\b/i.test(n.t))
    || ['Attendance', 'Timetable', 'Holidays'].filter((l) => p.nodes.some((n) => isLabel(n, l) && !low(p, n))).length >= 2;
  // The arrow left or right of the month. If none says that it can be tapped: whatever small thing is drawn there.
  const arrow = (p, at, right, lower) => {
    const x = right ? p.root.r - 41 * k : p.root.x + 41 * k, y = midY(at) + lower * k, far = (n) => Math.abs(midX(n) - x) + 2 * Math.abs(midY(n) - y);
    const all = p.nodes.filter((n) => small(n) && (right ? n.x >= at.r - 2 : n.r <= at.x + 2) && Math.abs(midY(n) - y) < 30 * k && !/\d|\b(back|menu)\b/i.test(words(p, n)));
    return all.filter((n) => n.click).sort((a, b) => far(a) - far(b))[0] ?? all.filter((n) => holds(n, x, y)).sort((a, b) => area(a) - area(b))[0];
  };
  const does = {
    read, only() {}, ask() {},
    async home() {
      down = 0; sure = false;
      for (let i = 0, asks = 0, tapped = false; i < 15; i++) {
        const p = await page(), login = p.nodes.some((n) => n.secret), tab = !login && homeTab(p);
        if (login) { if (++asks > 3) stop('login'); last = null; await wait(700); continue; }
        if (isHome(p) && (tapped || !tab)) return;
        if (tab && !tapped) { await tap(p, tab); tapped = true; } else { last = null; await wait(700); }   // a first start may still be loading
      }
      stop('home');
    },
    async press(label) {
      if (!BUTTONS.includes(label)) stop('failed');
      let p = await page(), n = labelled(p, label);
      for (let i = 0; !n && i < 2; i++) { last = null; await wait(500); p = await page(); n = labelled(p, label); }
      if (!n) { p = await top(); n = labelled(p, label); }
      for (let i = 0; !n && i < 10; i++) {
        const box = scroller(p), next = box && await scroll(box, tall(box) / 2);
        if (!box || moved(whole(p), whole(next), box) === 0) break;
        p = next; n = labelled(p, label);
      }
      await tap(p, n, 2); down = 0; sure = false;
    },
    async week(target) {
      if (!/^\d{4}-\d\d-\d\d$/.test(target)) stop('failed');
      for (let i = 0, stuck = 0, was = ''; i < 60; i++) {
        const p = await top(), w = weekOf(p, k); if (!w) stop('failed');
        if (w.monday === target) return;
        if (w.monday === was && ++stuck > 2) stop('failed');
        was = w.monday; await tap(p, arrow(p, w.label, was < target, 10), 2);
      }
      stop('failed');
    },
    async day(i) {
      const p = await top(), w = weekOf(p, k), n = /^[0-6]$/.test(i) && w?.days[i]; if (!n) stop('failed');
      const cell = button(p, n), full = p.nodes.some((o) => /^\d\d:\d\d to \d\d:\d\d$/.test(o.t));
      await tap(p, cell && wide(cell) < wide(p.root) / 4 ? cell : n, full ? 1 : 0);
      const now = weekOf(await page(), k), on = now?.days.map((d) => { for (let o = d; o && wide(o) < wide(p.root) / 4; o = o.up) if (o.on) return true; return false; });
      if (now?.monday !== w.monday || (on.includes(true) && !on[i])) stop('failed');   // another day than the one that was asked for
    },
    async month(target) {
      if (!/^\d{4}-\d\d$/.test(target)) stop('failed');
      for (let i = 0, stuck = 0, was = ''; i < LIMIT; i++) {
        const p = await top(), mid = p.nodes.find((n) => new RegExp(`day 15 ${MONTH} \\d{4}$`).test(n.t)), m = mid && new RegExp(`15 ${MONTH} (\\d{4})$`).exec(mid.t); if (!m) stop('failed');
        const now = `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}`, right = now < target;
        if (now === target) return;
        if (now === was && ++stuck > 3) stop('failed');
        was = now;
        const title = p.nodes.find((n) => new RegExp(`^${MONTH} ${m[2]}$`).test(n.t)), to = p.nodes.find((n) => small(n) && n.id.endsWith(right ? 'rightArrow' : 'leftArrow')) ?? (title && arrow(p, title, right, 0));
        if (to && stuck < 2) { await tap(p, to, 2); continue; }
        const x = midX(p.root), by = wide(p.root) * (right ? 0.28 : -0.28);
        await drag(x + by, midY(mid), x - by, midY(mid), 400);
      }
      stop('failed');
    },
  };

  let status = 'ok', why, ready = false, missedAttendance;
  try {
    // On Windows adb's own background process keeps the pipes open, so it gets none.
    await new Promise((done) => { const s = spawn(adb[0], [...adb.slice(1), 'start-server'], { stdio: 'ignore', windowsHide: true }), late = setTimeout(() => s.kill(), 15_000); for (const e of ['exit', 'error']) s.on(e, () => { clearTimeout(late); done(); }); });
    let all = [], ok = [];
    for (let i = 0; !ok.length && i < 4; i++) { if (i) await wait(500); all = await devices(); ok = all.filter((d) => d.state === 'device'); }   // a server that just started needs a moment to see the phone
    if (ok.length > 1) stop('several');
    if (!ok.length) stop(!all.length ? 'none' : all.some((d) => /^(un)?authoriz/.test(d.state)) ? 'unauthorized' : 'offline');
    if (!/^[A-Za-z0-9][\w.:-]{0,79}$/.test(ok[0].id)) stop('failed', 'serial');
    ({ id: serial, model: phone } = ok[0]); ready = true;
    await shell('input', 'keyevent', 'KEYCODE_WAKEUP'); await wait(500);
    const front = await inFront();
    const main = START.exec(await shell('cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', APP))?.[0];
    if (!main) stop((await there()) ? 'missing' : 'unplugged');
    const density = await shell('wm', 'density'); k = Number((/Override density: (\d+)/.exec(density) ?? /Physical density: (\d+)/.exec(density))?.[1]) / 160;
    if (!(k > 0.5 && k < 8)) stop('failed', 'density');
    if (!front) {
      step = 'open'; opened = true;   // like a tap on its icon. The monkey tool would be shorter, but it switches auto-rotate on
      await shell('am', 'start', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-f', '0x10200000', '-n', main);
      for (let i = 0; !(await inFront()); i++) { if (i === 15) stop('left'); await wait(500); }
    }
    for (const [index, s] of steps.entries()) {
      const [what, ...arg] = s.split(':'); step = s;
      if (!Object.hasOwn(does, what)) stop('failed');
      try { await does[what](arg.join(':')); }
      catch (e) {
        // Only a lost list position is recoverable. The next step must verify Home before doing anything else.
        if (s !== 'read:attendance' || e.why !== 'scroll' || steps[index + 1] !== 'home') throw e;
        missedAttendance = screens.slice();
        last = null;
      }
    }
    if (missedAttendance) {
      screens.splice(0, screens.length, ...missedAttendance);
      step = 'read:attendance';
      stop('failed', 'scroll');
    }
    step = '';
  } catch (e) { status = e.status ?? 'failed'; why = e.status ? e.why : e.message; }
  if (ready && status !== 'unplugged') {
    if (status === 'failed') await call(['-s', serial, 'shell', `rm -f ${FILE}`]);   // a dump that was stopped halfway may have left it
    if (opened) try { if (await inFront()) await shell('input', 'keyevent', 'KEYCODE_HOME'); } catch {}
  }
  if (log && status !== 'ok' && screens.length) try { fs.writeFileSync(log, JSON.stringify({ status, step, why, phone, screens }, null, 1)); } catch {}
  return { status, step, updatedAt: new Date().toISOString(), pages, phone, ...(why && { why }) };
}
