// node --test android.test.mjs   (a made-up phone with a made-up app, no real phone is touched)
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readPhone } from './android.mjs';

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hideout-phone-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));

// The real reader of the pages, cut out of the server.
const server = fs.readFileSync(path.join(import.meta.dirname, 'server.mjs'), 'utf8').replaceAll('\r', ''), cut = /\nfunction erpPages\([\s\S]*?\n}\n/.exec(server)?.[0];
assert.ok(cut, 'erpPages is no longer in server.mjs');
const pad = (n) => String(n).padStart(2, '0'), plusDays = (d, n) => new Date(Date.parse(`${d}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
const erpPages = new Function('pad', 'plusDays', 'isDate', 'DAYS', 'monthNumber', `${cut}; return erpPages;`)(pad, plusDays, (s) => /^\d{4}-\d\d-\d\d$/.test(s), ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], (name) => 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(name.slice(0, 3).toLowerCase()) / 3 + 1);

// ---- the fake phone: every call is a new process, so what it knows is in phone.json. Sizes are in dp. ----
function fake() {
  const fs = require('fs'), path = require('path'), file = path.join(__dirname, 'phone.json'), s = JSON.parse(fs.readFileSync(file)), args = process.argv.slice(2), k = s.dpi / 160, W = s.w / k, H = s.h / k;
  const line = args.join(' '); s.calls.push(args); s.n = (s.n ?? 0) + 1;
  const end = (out = '', code = 0) => { fs.writeFileSync(file, JSON.stringify(s)); for (let b = Buffer.from(out); b.length;) try { b = b.subarray(fs.writeSync(code ? 2 : 1, b)); } catch (e) { if (e.code !== 'EAGAIN') throw e; } process.exit(code); };
  const gone = s.unplugAt && s.touches >= s.unplugAt;
  if (line === 'start-server') {
    if (s.hang) { const c = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { detached: true, stdio: 'inherit' }); c.unref(); s.child = c.pid; }
    end();
  }
  if (line === 'devices -l') end(`List of devices attached\n${gone ? '' : s.devices.join('\n')}\n\n`);
  if (args[0] !== '-s' || args[1] !== 'TEST0001') end('error: more than one device/emulator\n', 1);
  if (gone) end("error: device 'TEST0001' not found\n", 1);
  const cmd = args.slice(3).join(' ');

  // ---- dates ----
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], at = (d) => new Date(`${d}T12:00Z`), plus = (d, n) => new Date(+at(d) + n * 864e5).toISOString().slice(0, 10);
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // ---- the app: a tree of boxes with x, y, w, h ----
  const lines = (t, w) => Math.max(1, Math.ceil(t.length * 7 / w));
  const text = (t, x, y, w, more = {}) => ({ t, x, y, w: Math.min(w, t.length * 7 + 2), h: lines(t, w) * 20, cls: 'android.widget.TextView', ...more });
  const box = (x, y, w, h, kids = [], more = {}) => ({ x, y, w, h, kids, cls: 'android.view.ViewGroup', ...more });
  const act = (name, x, y, w, h, kids) => box(x, y, w, h, kids, { act: name });
  const bar = act('tab:home', 0, H - 60, W / 5, 56, [text('', W / 10 - 7, H - 50, 20)]), tabs = [bar, ...['Fees', 'Scan QR', 'Holidays', 'Profile'].map((t, i) => act(`bad:${t}`, W / 5 * (i + 1), H - 60, W / 5, 56, [text(t, W / 5 * (i + 1) + 8, H - 30, 64)]))];
  if (s.raisedQR) {
    const homeTab = act('tab:home', 23, H - 90, 144, 59, [text('Home', 82, H - 51, 45)]);
    homeTab.t = ', Home';
    tabs.splice(0, tabs.length, homeTab, act('bad:notifications', 225, H - 90, 144, 59, [text('Notifications', 245, H - 51, 120)]),
      act('bad:qr', 171, H - 110, 52, 52, [text('Scan QR', 172, H - 100, 50)]));
  }
  const list = (name, top, bottom, kids, high) => {
    const max = Math.max(0, high - (bottom - top)), off = Math.min(s.scroll[name] ?? 0, max); s.scroll[name] = off; s.max = max;
    return box(0, top, W, bottom - top, kids.map((n) => move(n, top - (n.stays ? 0 : off))), { cls: 'android.widget.ScrollView', scroll: max > 0, clip: true, name });
  };
  const move = (n, dy) => ({ ...n, y: n.y + dy, kids: n.kids?.map((c) => move(c, dy)) });
  const cells = { home: () => s.shortHome ? [act('go:attendance', 20, 120, 140, 60, [text('Attendance', 30, 130, 120)]), act('go:timetable', 190, 120, 140, 60, [text('Timetable', 200, 130, 120)])] : [
      box(16, 60, W - 32, 44, [{ ...text('Search modules here', 30, 72, W - 60), cls: 'android.widget.EditText', focus: true }]),
      ...[['Pay Fees', 'bad:fees'], ['Attendance', 'go:attendance'], ['Timetable', 'go:timetable'], ['Leave Form', 'bad:form'], ['Holidays', 'go:holidays'], ['Profile', 'bad:profile']].map(([t, a], i) => act(a, 16 + (i % 2) * (W / 2 - 8), 140 + (i >> 1) * 90, W / 2 - 24, 80, [text('', 40 + (i % 2) * (W / 2 - 8), 150 + (i >> 1) * 90, 20), text(t, 40 + (i % 2) * (W / 2 - 8), 190 + (i >> 1) * 90, 120)]))],
    unknown: () => [text('Welcome', 30, 200, 200)],
    login: () => [text('Welcome', 30, 200, 200), { ...box(30, 260, W - 60, 44), cls: 'android.widget.EditText', t: 'secret words', password: true, focus: true }, act('bad:login', 30, 330, W - 60, 44, [text('Log In', 40, 340, 100)])],
    attendance: () => [text('Attendance', 60, 40, 200), act('bad:form', 16, 100, W - 32, 50, [text('Leave Form', 30, 110, 200)]), act('go:subject', 16, 170, W - 32, 50, [text('Subject Wise', 30, 180, 200)])],
    subject: () => [text('Subject Wise Attendance', 60, 40, 250), list('subject', 90, H - 70, [text('Course_Q I 2024-2025 Sem V ▼', 30, 20, W - 60), ...Array.from({ length: 40 }, (_, i) => text(`Choice ${i + 1}`, 30, 60 + i * 30, 200)), act('go:result', 30, 1300, W - 60, 44, [text('Search', 60, 1310, 100)])], 1400)],
    result: () => {
      // A long list: names, three columns that are narrow on a phone, and other lines in between.
      const kids = [{ ...text('All subjects', 28, 6, 200), stays: true }], col = (W - 56) / 3; let y = 30;
      for (const [name, code, n] of [['Pottery', 'POT1001A', '30/40'], ['Map Making', 'MAP2002C', '17/25'], ['Bird Songs', 'BRD3003E', '9/12']]) {
        const [a, b] = n.split('/').map(Number), title = text(`${name}  -  (PP)`, 28, y + 24, s.narrow ? 90 : W - 56), l = y + 24 + title.h + 15, v = l + 8 + lines('Attended/Delivered', col) * 20;
        kids.push(text(`${name}  (${code})`, 28, y, W - 56), title, text('Course Code', 28, l, col), text('Attended/Delivered', 28 + col, l, col), text('Percent', 28 + 2 * col, l, col), text(code, 28, v, col), text(n, 28 + col, v, col), text(`${Math.round(a * 1e4 / b) / 100} %`, 28 + 2 * col, v, col));
        y = v + 40; for (let i = 0; i < 30; i++, y += 25) kids.push(text(`Week ${i + 1} of ${code}`, 28, y, 250), text('A Teacher', W - 90, y, 80));
      }
      const foot = H - 130 - (lines('Attended/Delivered', col) - 1) * 20;
      return [text('Subject Wise Attendance', 60, 40, 250), text('01/09/2026', 35, 80, 100), text('20/11/2026', W / 2, 80, 100), list('result', 110, foot - 10, kids, y), text('Attended/Delivered', 28 + col, foot, col), text('Total Percentage', 28, H - 105, col), text('56/77', 28 + col, H - 105, col), text('72.73 %', 28 + 2 * col, H - 105, col)];
    },
    timetable: () => {
      const last = at(plus(s.monday, s.lateLabel ? 6 : 0)), head = [text('Timetable', 60, 40, 200), text(M[last.getUTCMonth()].slice(0, 3), W / 2 - 12, 100, 60), text(String(last.getUTCFullYear()), W / 2 - 14, 120, 60), act('week:-7', 21, 100, 40, 40, s.plainArrows ? [] : [text('', 31, 110, 20)]), act('week:7', W - 61, 100, 40, 40, [text('', W - 51, 110, 20)]),
        ...Array.from({ length: 7 }, (_, i) => act(`day:${i}`, W / 7 * i, 160, W / 7, 70, [text(DAY[(i + 1) % 7].slice(0, 3), W / 7 * i + 10, 165, 40), text(String(Number(plus(s.monday, i).slice(8))), W / 7 * i + 15, 195, 30)]))];
      if (s.plainArrows) for (const n of head) if (/^week/.test(n.act)) { n.cls = 'android.widget.ImageView'; n.plain = true; }
      const today = s.classes[plus(s.monday, s.day)] ?? [], kids = []; let y = 10;
      for (const [time, title] of today) {
        const t = text(`Course_Q I 2024-2025 Sem V - ${title}`, 130, y, W - 150), extra = t.h - 20;
        kids.push(box(8, y - 6, W - 16, 150 + extra, [t, text(time, 16, y + 63 + extra / 2, 110), text('A Teacher', 140, y + 120 + extra, 200)])); y += 170 + extra;
      }
      return [...head, ...(today.length ? [list('timetable', 240, H - 70, kids, y)] : [text('No timetable available', W / 2 - 70, 480, 200)])];
    },
    holidays: () => {
      const [y, m] = s.month.split('-').map(Number), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, name = `${M[m - 1]} ${y}`;
      const arrows = s.noArrows ? [] : [act('month:-1', 20, 88, 44, 44, []), act('month:1', W - 64, 88, 44, 44, [])].map((n, i) => ({ ...n, id: s.ids ? ['undefined.header.leftArrow', 'undefined.header.rightArrow'][i] : '' }));
      const found = s.holidays.filter(([d]) => d.startsWith(s.month)), tab = (t, i) => act(`look:${t}`, W / 2 * i, 440, W / 2, 40, [text(t, W / 2 * i + 40, 450, 120)]);
      return [text('Holidays', 60, 40, 200), box(0, 84, W, 50, [...arrows, text(name, W / 2 - 60, 100, 200)], { cls: 'android.widget.SeekBar', focus: true }),
        ...Array.from({ length: days }, (_, i) => { const c = first + i; return act('bad:calendar', W / 7 * (c % 7), 150 + (c / 7 | 0) * 44, W / 7, 44, [text(String(i + 1), W / 7 * (c % 7) + 15, 160 + (c / 7 | 0) * 44, 30)]); }).map((n, i) => ({ ...n, t: `${i === 14 ? ' selected ' : ''}${DAY[new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay()]} ${i + 1} ${name} ` })),
        tab('Today Events', 0), tab('Holidays', 1), ...(s.look === 'Holidays' ? [list('holidays', 490, H - 70, found.flatMap(([d, what], i) => [text(DAY[at(d).getUTCDay()].slice(0, 3), 60, 20 + i * 60, 60), text(String(Number(d.slice(8))), 60, 39 + i * 60, 60), text(what, 130, 29 + i * 60, W - 150)]), found.length * 60 + 20)] : [text('Nothing today', 60, 500, 200)])];
    } };
  const side = s.drawer ? 0 : -300, menu = box(side, 0, 300, H, [text('A Private Name', side + 20, 60, 200), act('bad:out', side + 10, 600, 200, 40, [text('Sign Out', side + 20, 610, 100)])]);
  const tree = () => box(0, 0, W, H, [...(s.wait > 0 ? [text('Please wait...', 100, 300, 200)] : cells[s.page]()), ...(['login'].includes(s.page) ? [] : tabs), menu]);

  if (/uiautomator dump/.test(cmd)) {
    if (args[2] !== 'exec-out') end('use exec-out', 1);
    if (s.idle-- > 0) end('ERROR: could not get idle state.\ncat: /data/local/tmp/hideout.xml: No such file or directory\n');
    if (s.noFile && !cmd.includes('/dev/tty')) end('UI hierchary dumped to: /data/local/tmp/hideout.xml\ncat: Permission denied\n');
    const esc = (t) => (s.unstable && s.page === 'result' ? t + s.n : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '>').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/▼/g, '&#x25BC;').replace(/[-]/g, (c) => `&#${c.charCodeAt(0)};`);
    const node = (n, clip, pkg = 'com.icloudems.v2') => {
      const l = Math.max(n.x, clip[0]), t = Math.max(n.y, clip[1]), r = Math.min(n.x + n.w, clip[2]), b = Math.min(n.y + n.h, clip[3]); if (r <= l || b <= t) return '';
      const plain = /TextView|EditText/.test(n.cls), a = [`bounds="[${[l, t].map((v) => Math.round(v * k))}][${[r, b].map((v) => Math.round(v * k))}]"`, `class='${n.cls}'`, `clickable="${!!n.act && !n.plain}"`, `focusable="${!!n.focus}"`, `package="${pkg}"`, `password="${!!n.password}"`, `resource-id="${n.id ?? ''}"`, `scrollable="${!!n.scroll}"`, `selected="${n.act === `day:${s.marked ?? s.day}`}"`, `text="${plain ? esc(n.t) : ''}"`, `content-desc="${plain ? '' : esc(n.t ?? '')}"`];
      if (s.n % 2) a.reverse();   // the order of the attributes means nothing
      const kids = (n.kids ?? []).map((c) => node(c, n.clip ? [l, t, r, b] : clip, pkg)).join(''); return `<node ${a.join(' ')}${kids ? `>${kids}</node>` : ' />'}`;
    };
    const front = s.front === 'app', screen = front ? node(tree(), [n0(), 0, W, H]) : node(box(0, 0, W, H, [text('Some other app', 20, 20, 200)]), [0, 0, W, H], 'com.example.other');
    if (s.wait > 0) s.wait--;
    if (s.leaveOnDump && s.touches >= s.leaveOnDump) s.front = 'other';
    end(`UI hierchary dumped to: /data/local/tmp/hideout.xml\n<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">${screen}${node(box(0, 0, W, 60, [text('Bank: your code is 1234', 20, 10, 300)]), [0, 0, W, H], 'com.android.systemui')}</hierarchy>\n`);
  }
  function n0() { return s.menuLeaks ? -400 : 0; }   // some phones list the side menu although it is outside the screen
  if (cmd === 'dumpsys window') {
    const main = 'u0 com.icloudems.v2/com.icloudems.v2.MainActivity', lock = s.locked ?? false, win = lock ? (s.android < 11 ? 'u0 StatusBar' : 'u0 NotificationShade') : { app: main, launcher: 'u0 com.example.launcher/com.example.launcher.Home', shade: 'u0 NotificationShade', popup: 'u0 PopupWindow:1a2b', other: 'u0 com.icloudems.v2x/com.icloudems.v2.MainActivity', crash: 'u0 Application Not Responding: com.icloudems.v2', odd: '' }[s.front];
    const focus = !win ? 'mFocus: something new' : `  mCurrentFocus=Window{1a2b3c ${win}}\n  mFocusedApp=${s.android < 12 ? 'AppWindowToken{4d5e token=Token{6f ' : ''}ActivityRecord{7a ${main} t12}`;
    const extra = s.android >= 12 ? '  Display: mDisplayId=1\n  mCurrentFocus=null\n' : '';
    const keys = s.noMarks ? '' : s.android < 11 ? `    mShowingLockscreen=${lock} mShowingDream=false mDreamingLockscreen=${lock}\n` : `    KeyguardServiceDelegate\n      showing=${lock}\n      inputRestricted=${lock}\n`;
    if (s.late && s.late-- > 0) end('  mCurrentFocus=null\n');
    end(`WINDOW MANAGER POLICY STATE (dumpsys window policy)\r\n${keys}${extra}${focus}\r\n`);
  }
  if (cmd === 'wm density') end(`Physical density: ${s.override ? 160 : s.dpi}\n${s.override ? `Override density: ${s.dpi}\n` : ''}`);
  if (cmd.startsWith('cmd package resolve-activity')) end(s.missing ? 'No activity found\n' : 'priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=false\ncom.icloudems.v2/.MainActivity\n');
  if (cmd.startsWith('am start')) { s.started = true; if (!s.locked && s.front === 'launcher') s.front = 'app'; end('Starting: Intent\n'); }
  if (cmd.startsWith('rm -f')) end();
  if (args[3] === 'input') {
    if (s.noTouch) end("java.lang.SecurityException: Injecting input events requires the caller to have the INJECT_EVENTS permission.\n", 255);
    if (args[4] === 'keyevent') { if (args[5] === 'KEYCODE_HOME') s.front = 'launcher'; end(); }
    s.touches++; const [x, y, x2, y2] = args.slice(5).map((v) => Number(v) / k);
    if (s.front !== 'app' || s.locked) { s.wrong.push(`touched ${s.front}`); end(); }
    const hit = (n, test) => { if (x < n.x || y < n.y || x >= n.x + n.w || y >= n.y + n.h) return null; for (const c of [...(n.kids ?? [])].reverse()) { const h = hit(c, test); if (h) return h; } return test(n) ? n : null; };
    if (args[4] === 'tap') {
      const a = hit(tree(), (n) => n.act)?.act ?? ''; s.taps.push(a); const [what, to] = a.split(':');
      if (what === 'tab') s.page = s.ignoreHome ? s.page : 'home'; else if (what === 'go') { s.page = to; if (to === 'holidays') s.look = 'Today Events'; if (to === 'result') s.wait = 1; }
      else if (what === 'week') { if (!s.stuck) { s.monday = plus(s.monday, Number(to)); s.day = 0; } } else if (what === 'day') s.day = Number(to);
      else if (what === 'month') { const d = at(`${s.month}-01`); d.setUTCMonth(d.getUTCMonth() + Number(to)); s.month = d.toISOString().slice(0, 7); } else if (what === 'look') s.look = to;
      else s.wrong.push(a || `nothing at ${Math.round(x)},${Math.round(y)}`);
    } else if (args[4] === 'swipe') {
      if (Math.abs(x2 - x) > 50) { if (s.page === 'holidays' && y > 150 && y < 440) { const d = at(`${s.month}-01`); d.setUTCMonth(d.getUTCMonth() + (x2 < x ? 1 : -1)); s.month = d.toISOString().slice(0, 7); } else s.wrong.push('swiped sideways'); end(); }
      const to = hit(tree(), (n) => n.scroll); if (!to) { s.wrong.push('swiped nothing'); end(); }
      // Android ignores the first 8 dp, and now and then the list runs on.
      const way = y - y2, run = s.run?.[s.touches % s.run.length] ?? 0, old = s.scroll[to.name]; s.scroll[to.name] = Math.min(s.max, Math.max(0, old + (way > 0 ? Math.max(0, way - 8) + run : Math.min(0, way + 8))));
      if (way < 0 && -way - old > 128) s.wrong.push('pulled to refresh');
    } else s.wrong.push(cmd);
    if (s.then && s.touches === s.then[0]) Object.assign(s, s.then[1]);
    end();
  }
  s.wrong.push(line); end(`unknown: ${cmd}`, 1);
}

const CLASSES = {
  '2026-12-14': [['07:00 to 07:45', 'Pottery (PP) POT1001A Section-9 (R-1)'], ['07:45 to 08:30', 'Map Making (PR) MAP2002C Section-9 (LAB-1)'], ['09:05 to 09:55', 'Bird Songs (PP) BRD3003E Section-9 (R-3)'], ['12:00 to 12:50', 'Pottery (PP) POT1001A Section-9 (R-4)']],
  '2026-12-16': [['09:05 to 09:55', 'Map Making (PP) MAP2002C Section-9 (R-3)']],
  '2026-12-28': [['12:00 to 12:50', ' (PP) BRD3003E Section-9 (R-4)']],
};
const BIG = { w: 1080, h: 2400, dpi: 420, android: 14 }, SMALL = { w: 720, h: 1600, dpi: 320, android: 9, narrow: true };
let count = 0;
async function run(steps, more = {}) {
  const dir = path.join(home, String(++count)), file = path.join(dir, 'phone.json'), log = path.join(dir, 'log.json'), script = path.join(dir, 'adb.cjs'); fs.mkdirSync(dir);
  fs.writeFileSync(script, `(${fake})()`);
  fs.writeFileSync(file, JSON.stringify({ ...BIG, devices: ['TEST0001               device usb:1-1 product:x model:Testphone device:x transport_id:1'], front: 'launcher', page: 'home', scroll: {}, monday: '2026-12-14', day: 3, month: '2026-12', look: '', classes: CLASSES, holidays: [['2026-12-25', 'Kite & "Lamp" Day'], ['2027-01-15', 'Boat Day'], ['2027-01-26', 'Tree Day']], touches: 0, calls: [], taps: [], wrong: [], ...more }));
  const r = await readPhone(steps, { adb: [process.execPath, script], log }), s = JSON.parse(fs.readFileSync(file));
  // True for every run, whatever it was asked and however it ended.
  assert.deepEqual(s.wrong, []);
  assert.deepEqual(s.calls[0], ['start-server']); assert.deepEqual(s.calls[1], ['devices', '-l']);
  s.calls.forEach((c, i) => {
    const l = c.join(' ');
    if (c[0] !== 'start-server' && c[0] !== 'devices') assert.deepEqual(c.slice(0, 2), ['-s', 'TEST0001']);
    if (/ input (tap|swipe)| KEYCODE_HOME/.test(l)) assert.equal(s.calls[i - 1].join(' '), '-s TEST0001 shell dumpsys window');
    assert.doesNotMatch(l, /input (text|roll|press)|KEYCODE_(?!WAKEUP|HOME)|settings|install|pm |force-stop|monkey|sdcard|svc|wm (?!density$)|Pottery|Map|Bird|POT|Course|Teacher|Name|Holidays|Timetable/);
    for (const m of l.matchAll(/rm \S+ (\S+?);?(?=\s|$)/g)) assert.equal(m[1], '/data/local/tmp/hideout.xml');
  });
  for (const x of [JSON.stringify(r.pages), fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '']) assert.doesNotMatch(x, /Private|Sign Out|Bank|1234|other app|secret words/);
  assert.ok(Date.parse(r.updatedAt)); if (r.status === 'ok') { assert.equal(r.step, '', r.why); assert.ok(!fs.existsSync(log)); }
  return { ...r, s, log, page: (name) => r.pages.find((p) => p.name === name)?.view, shells: s.calls.filter((c) => c[2] === 'shell').map((c) => c.slice(3).join(' ')) };
}
const week = (monday) => [`week:${monday}`, ...[0, 1, 2, 3, 4, 5].flatMap((i) => [`day:${i}`, `read:${plusDays(monday, i)}`])];
const ATTENDANCE = ['home', 'press:Attendance', 'press:Subject Wise', 'read:form', 'press:Search', 'read:attendance'];
const short = (list) => list.map((c) => [c.from, c.to, c.name, c.room]);

describe('the fake phone', { concurrency: 6 }, () => {
for (const [name, size] of [['1080x2400 at 420 dpi', { ...BIG, run: [0, 60, 0] }], ['720x1600 at 320 dpi', { ...SMALL, lateLabel: true, menuLeaks: true }]]) {
  test(`attendance on ${name}: one long page from many pieces`, async () => {
    const r = await run(ATTENDANCE, size); assert.equal(r.status, 'ok', `${r.step} ${r.why}`); assert.equal(r.phone, 'Testphone');
    const read = erpPages(r.pages), view = r.page('attendance');
    assert.equal(read.form, 'Course Q I 2024-2025 Sem V'); assert.equal(read.problem, ''); assert.deepEqual([read.from, read.to], ['2026-09-01', '2026-11-20']);
    assert.deepEqual(read.subjects, { Pottery: [30, 40], 'Map Making': [17, 25], 'Bird Songs': [9, 12] });
    for (const t of ['All subjects', 'Subject Wise Attendance', '01/09/2026', 'Total Percentage', '56/77', 'Pottery  -  (PP)']) assert.equal(view.filter((l) => l.t === t).length, 1, t);
    const weeks = view.filter((l) => l.t.startsWith('Week ')); assert.equal(weeks.length, 90);
    assert.deepEqual(weeks.map((l) => l.t), ['POT1001A', 'MAP2002C', 'BRD3003E'].flatMap((c) => Array.from({ length: 30 }, (_, i) => `Week ${i + 1} of ${c}`)));
    weeks.forEach((l, i) => { if (i % 30) assert.ok(Math.abs(l.y - weeks[i - 1].y - 25) <= 1, `${l.t} at ${l.y}`); });
    assert.ok(view.find((l) => l.t === 'Total Percentage').y > weeks.at(-1).y); assert.ok(!view.some((l) => l.t === 'Fees' && l.y < weeks.at(-1).y));
  });
  test(`weeks and days on ${name}`, async () => {
    // The list is still scrolled from the last time, and the first two dumps come while the app loads.
    const r = await run(['ask', 'home', 'press:Timetable', 'only:0', ...week('2026-12-14'), 'week:2026-12-28', 'day:0', 'read:2026-12-28', 'week:2026-12-07', 'day:5', 'read:2026-12-12'], { ...size, scroll: { timetable: 90 }, day: 0, wait: 2 });
    assert.equal(r.status, 'ok', `${r.step} ${r.why}`); const { days, taps } = erpPages(r.pages, { BRD3003E: 'Bird Songs' });
    assert.deepEqual(short(days['2026-12-14']), [['07:00', '07:45', 'Pottery', 'R-1'], ['07:45', '08:30', 'Map Making lab', 'LAB-1'], ['09:05', '09:55', 'Bird Songs', 'R-3'], ['12:00', '12:50', 'Pottery', 'R-4']]);
    assert.deepEqual(short(days['2026-12-16']), [['09:05', '09:55', 'Map Making', 'R-3']]); assert.deepEqual(short(days['2026-12-28']), [['12:00', '12:50', 'Bird Songs', 'R-4']]);
    for (const d of ['2026-12-15', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-12']) assert.deepEqual(days[d], []);
    assert.ok(taps); assert.deepEqual(r.s.taps.filter((t) => t.startsWith('week')), ['week:7', 'week:7', 'week:-7', 'week:-7', 'week:-7']);
    assert.equal(r.page('2026-12-14').filter((l) => / to /.test(l.t)).length, 4);
  });
  test(`holidays on ${name}`, async () => {
    const r = await run(['home', 'press:Holidays', 'press:Holidays', 'month:2026-12', 'read:holidays', 'month:2027-01', 'read:holidays', 'month:2026-11', 'read:holidays'], { ...size, ids: size.dpi === 420 });
    assert.equal(r.status, 'ok', `${r.step} ${r.why}`); const read = erpPages(r.pages);
    assert.deepEqual(read.months, ['2026-12', '2027-01', '2026-11']); assert.deepEqual(read.holidays, { '2026-12-25': 'Kite & "Lamp" Day', '2027-01-15': 'Boat Day', '2027-01-26': 'Tree Day' });
  });
}

test('arrows that are only drawn, a calendar without arrows, a new density, an old list, a dump that fails at first', async () => {
  let r = await run(['home', 'press:Timetable', 'week:2026-12-07', 'day:0', 'read:2026-12-07'], { plainArrows: true, override: true, idle: 2, late: 2, drawer: true });
  assert.equal(r.status, 'ok', `${r.step} ${r.why}`); assert.ok(r.page('2026-12-07').some((l) => l.t === 'No timetable available'));
  r = await run(['home', 'press:Holidays', 'press:Holidays', 'month:2027-01', 'read:holidays'], { noArrows: true, noFile: true });
  assert.equal(r.status, 'ok', `${r.step} ${r.why}`); assert.equal(erpPages(r.pages).holidays['2027-01-15'], 'Boat Day'); assert.ok(r.s.calls.some((c) => c.at(-1) === 'uiautomator dump /dev/tty'));
});

test('a list that runs on too far is found again', async () => {
  const r = await run(['home', 'press:Attendance', 'press:Subject Wise', 'press:Search', 'read:attendance'], { run: [0, 0, 0, 0, 420, 0] });
  assert.equal(r.status, 'ok', `${r.step} ${r.why}`); assert.equal(erpPages(r.pages).problem, ''); assert.equal(r.page('attendance').filter((l) => l.t.startsWith('Week ')).length, 90);
});

test('a raised QR button between Home and Notifications and a compact module grid', async () => {
  const r = await run(['home', 'press:Attendance', 'home', 'press:Timetable'], { page: 'result', raisedQR: true, shortHome: true });
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.s.taps, ['tab:home', 'go:attendance', 'tab:home', 'go:timetable']);
});

test('an unfamiliar page is not a login prompt and Home is only tried once', async () => {
  const r = await run(['home'], { page: 'unknown', ignoreHome: true });
  assert.equal(r.status, 'home'); assert.deepEqual(r.s.taps, ['tab:home']);
});

test('an unreadable attendance list does not block the timetable', async () => {
  const r = await run([...ATTENDANCE, 'home', 'press:Timetable', 'day:0', 'read:2026-12-14'], { unstable: true });
  assert.deepEqual([r.status, r.step, r.why], ['failed', 'read:attendance', 'scroll']);
  assert.deepEqual(r.pages.map(p => p.name), ['form', '2026-12-14']);
  assert.equal(erpPages(r.pages).days['2026-12-14'].length, 4);
});

test('no phone, no permission, asleep, two phones, a strange serial', async () => {
  const one = (...devices) => run(['home'], { devices }), only = (r, status) => { assert.equal(r.status, status); assert.equal(r.step, 'start'); assert.deepEqual(r.pages, []); assert.deepEqual(r.shells, []); };
  only(await one(), 'none'); only(await one('TEST0001 unauthorized usb:1-1 transport_id:1'), 'unauthorized'); only(await one('TEST0001 offline usb:1-1'), 'offline');
  only(await one('TEST0001 device model:Testphone', 'TEST0002 device model:Testphone'), 'several'); only(await one('TEST0001;reboot device model:Testphone'), 'failed');
  const none = await readPhone(['home'], { adb: [path.join(home, 'no-adb-here')] }); assert.equal(none.status, 'none');
});

test('a locked phone is woken and left alone', async () => {
  for (const more of [{ android: 9 }, { android: 14 }, { android: 16, noMarks: true }]) {
    const r = await run(['home'], { ...more, locked: true }); assert.equal(r.status, 'locked');
    assert.deepEqual(r.shells, ['input keyevent KEYCODE_WAKEUP', 'dumpsys window']);
  }
  const later = await run(['home', 'press:Timetable', ...week('2026-12-14')], { then: [4, { locked: true }] });
  assert.equal(later.status, 'locked'); assert.equal(later.s.touches, 4);
});

test('not installed, not logged in, taps not allowed, a step that does not exist', async () => {
  let r = await run(['home'], { missing: true }); assert.equal(r.status, 'missing'); assert.ok(!r.s.started);
  r = await run(['home'], { page: 'login' }); assert.deepEqual([r.status, r.step, r.s.touches], ['login', 'home', 0]); assert.ok(fs.existsSync(r.log));
  r = await run(['home'], { noTouch: true }); assert.deepEqual([r.status, r.why], ['failed', 'input']);
  for (const step of ['press:Pay Fees', 'press:Profile', 'fly', 'constructor', 'week:2026;reboot', 'month:x', 'day:9']) { r = await run(['home', step]); assert.deepEqual([r.status, r.step], ['failed', step]); assert.deepEqual(r.s.taps, ['tab:home']); }
});

test('nothing is touched when something else is in front', async () => {
  for (const front of ['shade', 'popup', 'other', 'crash', 'odd']) {
    const r = await run(['home', 'press:Timetable', ...week('2026-12-14')], { then: [2, { front }], android: front === 'popup' ? 9 : 16 });
    assert.equal(r.status, 'left', front); assert.equal(r.s.touches, 2); assert.ok(!r.shells.includes('input keyevent KEYCODE_HOME'));
  }
  // It left between the dump and the next tap.
  const r = await run(['home', 'press:Timetable', ...week('2026-12-14')], { leaveOnDump: 3 }); assert.equal(r.status, 'left'); assert.equal(r.s.touches, 3);
});

test('pages that were read stay, also when the cable comes out', async () => {
  const r = await run(['home', 'press:Timetable', 'week:2026-12-14', 'day:1', 'read:2026-12-15', 'day:2', 'read:2026-12-16', 'day:4', 'read:2026-12-18'], { unplugAt: 5, day: 1 });
  assert.equal(r.status, 'unplugged'); assert.equal(r.step, 'day:4'); assert.deepEqual(r.pages.map((p) => p.name), ['2026-12-15', '2026-12-16']);
});

test('a wrong week, or another day than asked, is a failure with a log', async () => {
  let r = await run(['home', 'press:Timetable', 'week:2026-12-21'], { stuck: true }); assert.deepEqual([r.status, r.step], ['failed', 'week:2026-12-21']);
  const { screens, step } = JSON.parse(fs.readFileSync(r.log)); assert.equal(step, r.step); assert.ok(screens.length <= 4); assert.ok(screens.at(-1).some((n) => n.t === 'Dec' && n.cls === 'TextView' && n.w > 0)); assert.ok(screens.at(-1).some((n) => n.click));
  r = await run(['home', 'press:Timetable', 'day:2', 'read:x'], { marked: 5 }); assert.deepEqual([r.status, r.step, r.pages], ['failed', 'day:2', []]);
});

test('the phone goes back to its own home screen only when this run opened the app', async () => {
  let r = await run(['home']); assert.equal(r.s.front, 'launcher'); assert.ok(r.s.started);
  r = await run(['home'], { front: 'app' }); assert.equal(r.s.front, 'app'); assert.ok(!r.s.started);
});

test('a background process of adb that keeps running does not hold anything up', async () => {
  const from = Date.now(), r = await run(['home'], { hang: true }); try { process.kill(r.s.child); } catch {}
  assert.equal(r.status, 'ok'); assert.ok(Date.now() - from < 15_000);
});
});
