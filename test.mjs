// node --test test.mjs   (uses only temporary fake folders)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { understand } from './public/understand.js';
import { aboutCircuit, check, full, parts, tell, tidy } from './public/figure.js';
import { zine, napkinsIn, fence, plain } from './public/zine.js';
import { settle, change } from './public/layout.js';
import { DEFAULT } from './public/board.js';
import { events } from './ics.mjs';
import { whatNow, minutesOf, subjects } from './public/now.js';

const servers = [], folders = [], WIN = process.platform === 'win32';

async function start(setup = () => {}, more = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hideout-test-')));
  folders.push(root);
  const dirs = { VAULT: 'vault', DATA: 'data', CLAUDE_HOME: 'claude', CODEX_HOME: 'codex', PROJECTS: 'projects' };
  const env = Object.fromEntries(Object.entries(dirs).map(([k, v]) => [k, path.join(root, v)]));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  setup(put, root);
  const child = spawn(process.execPath, [path.join(import.meta.dirname, 'server.mjs')], {
    env: { ...process.env, FAKE_BIN: '', LEETCODE_URL: '', ...env, ...(typeof more === 'function' ? more(root) : more), PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  servers.push(child);
  const port = await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => resolve(Number(/:(\d+)/.exec(d)[1])));
    child.on('exit', () => reject(new Error('the server stopped')));
  });
  // Raw http, because fetch does not allow a fake Host header.
  const request = (method, url, { body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (c) => { text += c; }).on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject).end(body);
  });
  const ok = { 'X-Dark-Hour': '1', 'Content-Type': 'application/json' };
  return {
    root, port, put, request,
    get: (url) => request('GET', url),
    state: async () => (await request('GET', '/api/state')).json,
    post: (url, body, headers = {}) => request('POST', url, { body: JSON.stringify(body), headers: { ...ok, ...headers } }),
    read: (rel) => fs.readFileSync(path.join(root, rel)),
  };
}
after(() => {
  servers.forEach((s) => s.kill());
  folders.forEach((f) => fs.rmSync(f, { recursive: true, force: true }));
});

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const daily = `vault/📓 Daily/${today}.md`;
const TEMPLATE = "# 📅 {{date:dddd, D MMM YYYY}}\n\n## 🎯 Today's 3 (pick)\n- [ ] \n- [ ] \n\n## 🔁 Every day\n- [ ] Focus **block**\n\n## 📝 Log\n- **Did:** \n";

test('tick changes one checkbox and no other byte', async () => {
  // Emoji, CRLF, a byte that is not valid UTF-8, duplicate lines and no final newline.
  const before = Buffer.concat([
    Buffer.from('# 🏠\r\n\r\n## ⚡ THIS WEEK’S MISSION\r\n- [ ] Same 🎯\r\n- [ ] Same 🎯\r\n- [ ] Read [Doc](https://a.example/x) and [[Note|alias]] \r\n'),
    Buffer.from([0xff, 0x0a]), Buffer.from('\t- [x] नमस्ते done'),
  ]);
  const s = await start((put) => put('vault/🏠 TODAY.md', before));
  const { week } = (await s.state()).tasks;
  assert.equal(week.length, 4);
  assert.equal(week[2].text, 'Read Doc and alias');
  assert.deepEqual(week[2].links, [{ text: 'Doc', url: 'https://a.example/x' }]);
  assert.equal(week[3].done, true);

  const expectOneByte = async (task, done, at) => {
    const old = s.read('vault/🏠 TODAY.md');
    const r = await s.post('/api/tick', { file: task.file, line: task.line, raw: task.raw, done });
    assert.deepEqual([r.status, r.json], [200, { ok: true }]);
    old[at] = done ? 0x78 : 0x20;
    assert.deepEqual(s.read('vault/🏠 TODAY.md'), old);
  };
  const second = before.indexOf('- [ ] Same', before.indexOf('- [ ] Same') + 1) + 3;
  await expectOneByte(week[1], true, second);
  await expectOneByte(week[2], true, before.indexOf('- [ ] Read') + 3);
  await expectOneByte(week[3], false, before.indexOf('- [x]') + 3);

  // The old copy of a changed line is refused, and nothing is written.
  const frozen = s.read('vault/🏠 TODAY.md');
  assert.equal((await s.post('/api/tick', { ...week[2], done: true })).status, 409);
  assert.deepEqual(s.read('vault/🏠 TODAY.md'), frozen);
});

test('tick hits the right byte after multi-byte spaces', async () => {
  const text = "## This week's mission\n\u00a0- [ ] Indented\n";
  const s = await start((put) => put('vault/🏠 TODAY.md', text));
  const [task] = (await s.state()).tasks.week;
  await s.post('/api/tick', { ...task, done: true });
  assert.equal(String(s.read('vault/🏠 TODAY.md')), text.replace('[ ]', '[x]'));
});

test('tick follows a moved line, and refuses when it is ambiguous', async () => {
  const s = await start((put) => put('vault/🏠 TODAY.md', "## This week's mission\n- [ ] Alpha\n- [ ] Twin\n"));
  const [alpha, twin] = (await s.state()).tasks.week;
  s.put('vault/🏠 TODAY.md', "new line\nnew line\n## This week's mission\n- [ ] Twin\n- [ ] Twin\n- [ ] Alpha\n");
  assert.equal((await s.post('/api/tick', { ...alpha, done: true })).status, 200);
  assert.equal((await s.post('/api/tick', { ...twin, done: true })).status, 409);
  assert.equal(String(s.read('vault/🏠 TODAY.md')), "new line\nnew line\n## This week's mission\n- [ ] Twin\n- [ ] Twin\n- [x] Alpha\n");
});

test('task: creates today from the template, fills the empty boxes, then appends', async () => {
  const s = await start((put) => put('vault/Templates/Daily.md', TEMPLATE));
  assert.equal((await s.state()).tasks.note, null);
  for (const text of ['One 🍜', 'Two\n- [ ] sneaky', 'Three']) assert.equal((await s.post('/api/task', { text })).status, 200);
  const date = `${now.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.getDate()} ${now.toLocaleDateString('en-US', { month: 'short' })} ${now.getFullYear()}`;
  assert.equal(String(s.read(daily)), TEMPLATE
    .replace('{{date:dddd, D MMM YYYY}}', date)
    .replace('- [ ] \n- [ ] \n', '- [ ] One 🍜\n- [ ] Two - [ ] sneaky\n- [ ] Three\n'));
  const { tasks } = await s.state();
  assert.equal(tasks.note, `📓 Daily/${today}.md`);
  assert.deepEqual([tasks.today.length, tasks.daily[0].text], [3, 'Focus block']);
  assert.equal((await s.post('/api/task', { text: '  ' })).status, 400);
});

test('task and capture: existing CRLF note keeps its endings', async () => {
  const s = await start((put) => put(daily, "## 🎯 Today's 3\r\n- [x] Old\r\n\r\n---\r\n## 📝 Log\r\nend"));
  await s.post('/api/task', { text: 'New' });
  await s.post('/api/capture', { text: 'idea 💡' });
  await s.post('/api/capture', { text: 'second' });
  assert.match(String(s.read(daily)),
    /^## 🎯 Today's 3\r\n- \[x\] Old\r\n- \[ \] New\r\n\r\n---\r\n## 📝 Log\r\nend\r\n\r\n## 💭 Captures\r\n- \d\d:\d\d idea 💡\r\n- \d\d:\d\d second\r\n$/u);
});

test('capture without a note or a template', async () => {
  const s = await start((put) => put('vault/x.md', 'x'));
  assert.equal((await s.post('/api/capture', { text: 'hello' })).status, 200);
  assert.match(String(s.read(daily)), /## 💭 Captures\n- \d\d:\d\d hello\n$/u);
});

test('habits, gym and events are saved', async () => {
  const s = await start((put, root) => {
    put('data/state.json', '{"habits":[],"gym":[],"events":[]}');
    fs.utimesSync(path.join(root, 'data/state.json'), new Date(0), new Date(0));
    put('data/calendar.json', JSON.stringify({ status: 'ok', updatedAt: '2027-01-01T00:00:00Z', events: ['c', 'same'].map((id) => ({ id, title: 'Cal', start: '2027-01-01T10:00:00+05:30', end: '2027-01-01T11:00:00+05:30' })) }));
  });
  for (const stat of ['knowledge', 'guts', 'proficiency', 'kindness', 'charm']) {
    assert.equal((await s.post('/api/habit-add', { name: `Habit ${stat}`, stat })).status, 200);
  }
  assert.equal((await s.post('/api/habit-add', { name: 'x', stat: 'courage' })).status, 400);
  assert.equal(String(s.read('data/state.backup.json')), '{"habits":[],"gym":[],"events":[]}');
  const [h, gone] = (await s.state()).habits;
  await s.post('/api/habit', { id: h.id, date: '2027-01-02', done: true });
  await s.post('/api/habit', { id: h.id, date: '2027-01-01', done: true });
  await s.post('/api/habit', { id: h.id, date: '2027-01-02', done: false });
  await s.post('/api/habit-remove', { id: gone.id });
  assert.equal((await s.post('/api/habit', { id: h.id, date: '2027-02-30', done: true })).status, 400);
  assert.equal((await s.post('/api/habit', { id: 'nope', date: today, done: true })).status, 404);

  await s.post('/api/gym', { date: today, type: 'push', weight: 70 });
  await s.post('/api/gym', { date: today, type: 'legs', weight: 70.2, note: 'squat 80x5' });
  assert.equal((await s.post('/api/gym', { date: today, type: 'yoga' })).status, 400);

  await s.post('/api/event-add', { title: 'Mine', start: '2027-01-01T09:00', end: '2027-01-01T09:30', url: 'https://a.example' });
  await s.post('/api/event-add', { title: 'All day', start: '2027-01-03', end: '2027-01-03' });
  assert.equal((await s.post('/api/event-add', { title: 'Bad', start: '2027-01-01T09:00', end: '2027-01-01T08:00' })).status, 400);
  assert.equal((await s.post('/api/event-add', { title: 'Bad', start: today, end: today, url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await s.post('/api/event-remove', { id: 'c' })).status, 404);

  const state = await s.state();
  assert.equal(state.habits.length, 4);
  assert.deepEqual(state.habits[0].days, ['2027-01-01']);
  assert.equal(state.gym.length, 1);
  assert.deepEqual([state.gym[0].type, state.gym[0].weight, state.gym[0].note], ['legs', 70.2, 'squat 80x5']);
  const own = state.events.find((e) => e.title === 'Mine');
  assert.equal(new Date(own.start).getTime(), new Date('2027-01-01T09:00').getTime());
  assert.match(own.start, /^2027-01-01T09:00:00[+-]\d\d:\d\d$/);
  assert.deepEqual(state.events.map((e) => [e.title, e.mine, !!e.allDay]).sort(), [['All day', true, true], ['Cal', false, false], ['Mine', true, false]]);
  await s.post('/api/event-remove', { id: own.id });
  assert.equal((await s.state()).events.length, 2);
  assert.deepEqual(JSON.parse(s.read('data/state.json')).habits[0].days, ['2027-01-01']);
});

test('daily numbers and goals are saved, and bad ones refused', async () => {
  const s = await start((put) => { put('data/state.json', '{"habits":[],"gym":[],"events":[]}'); put('vault/Templates/Daily.md', TEMPLATE); });
  await s.post('/api/log', { date: today, key: 'water', value: 3 });
  await s.post('/api/log', { date: today, key: 'sleep', value: 7.25 });
  await s.post('/api/goal', { key: 'water', value: 10 });
  for (const bad of [{ date: today, key: 'water', value: -1 }, { date: today, key: 'water', value: '3' }, { date: today, key: '__proto__', value: 1 }, { date: 'today', key: 'water', value: 1 }, { date: today, key: 'energy', value: 6 }])
    assert.equal((await s.post('/api/log', bad)).status, 400);
  assert.equal((await s.post('/api/goal', { key: 'water', value: 0 })).status, 400);
  const state = await s.state();
  assert.deepEqual(state.log, { [today]: { water: 3, sleep: 7.25 } });
  assert.deepEqual([state.goals.water, state.goals.dsa], [10, 2]);
  assert.equal((await s.post('/api/make-note', {})).status, 200);
  const made = String(s.read(daily));
  await s.post('/api/make-note', {});
  assert.equal(String(s.read(daily)), made);
});

test('capture keeps line breaks inside one bullet, with the line endings of the note', async () => {
  const s = await start((put) => put(daily, "## 💭 Captures\r\n- 08:00 old\r\n\r\n## After\r\nend\r\n"));
  assert.equal((await s.post('/api/capture', { text: 'plan:\n# not a heading\n\n- [ ] not a task\n' })).status, 200);
  assert.match(String(s.read(daily)), /^## 💭 Captures\r\n- 08:00 old\r\n- \d\d:\d\d plan:\r\n    # not a heading\r\n    - \[ \] not a task\r\n\r\n## After\r\nend\r\n$/u);
  assert.equal((await s.post('/api/capture', { text: ' \n ' })).status, 400);
});

test('targets left from the last note are shown and nothing is created', async () => {
  const day = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const s = await start((put) => { put(`vault/📓 Daily/${day(2)}.md`, "## 🎯 Today's 3\n- [x] Done\n- [ ] Left [x](https://a.example)\n"); put(`vault/📓 Daily/${day(1)}.md`, "## 🎯 Today's 3\n- [ ] \n"); });
  const { tasks } = await s.state();
  assert.deepEqual([tasks.lastDate, tasks.last.map((t) => [t.text, t.done]), tasks.today], [day(2), [['Done', true], ['Left x', false]], []]);
  assert.equal(fs.existsSync(path.join(s.root, daily)), false);
});

test('solved problems come back for revision', async () => {
  const s = await start((put) => {
    put('data/state.json', '{"habits":[],"gym":[],"events":[]}');
    put('vault/⚔️ Training/⚔️ DSA Training Log.md', '| # | Problem | Difficulty | Status |\n|---|---|---|---|\n| 1 | Two Sum | Easy | ⬜ |\n| 2 | Min Stack | Medium | ✅ |\n');
  });
  assert.deepEqual((await s.state()).roadmap, ['Two Sum']);
  assert.equal((await s.post('/api/problem-add', { name: 'Two Sum', date: '2027-02-28' })).status, 200);
  assert.equal((await s.post('/api/problem-add', { name: 'two sum ', date: '2027-02-28' })).status, 409);
  let state = await s.state(), [p] = state.problems;
  assert.deepEqual([state.problems.length, p.step, p.due, state.log['2027-02-28']], [1, 0, '2027-03-01', { dsa: 1 }]);
  const inDays = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  for (const [again, step, due] of [[false, 1, inDays(3)], [false, 2, inDays(7)], [true, 0, inDays(1)], [false, 1, inDays(3)], [false, 2, inDays(7)], [false, 3, inDays(21)], [false, 4, null]]) {
    await s.post('/api/problem-review', { id: p.id, again });
    [p] = (await s.state()).problems;
    assert.deepEqual([p.step, p.due], [step, due]);
  }
  assert.equal((await s.post('/api/problem-review', { id: 'no', again: false })).status, 404);
  await s.post('/api/log', { date: today, key: 'dsa', value: 2 });
  for (const [name, count] of [['A', 2], ['B', 2], ['C', 3]]) {
    await s.post('/api/problem-add', { name, date: today });
    assert.equal((await s.state()).log[today].dsa, count, name);
  }
  for (const x of (await s.state()).problems.slice(1)) await s.post('/api/problem-remove', { id: x.id });
  await s.post('/api/problem-remove', { id: p.id });
  assert.deepEqual((await s.state()).problems, []);
});

test('the weight saved last wins, from the gym log or the board', async () => {
  const s = await start();
  await s.post('/api/log', { date: today, key: 'weight', value: 70 });
  await s.post('/api/gym', { date: today, type: 'push', weight: 71.5 });
  assert.equal((await s.state()).log[today].weight, 71.5);
  await s.post('/api/gym', { date: today, type: 'push' });
  assert.equal((await s.state()).log[today].weight, 71.5);
});

test('a damaged state.json is never overwritten', async () => {
  const s = await start((put) => put('data/state.json', '{oops'));
  assert.deepEqual((await s.state()).habits, []);
  assert.equal((await s.post('/api/habit-add', { name: 'x', stat: 'guts' })).status, 409);
  assert.equal(String(s.read('data/state.json')), '{oops');
});

test('missing folders give empty lists and create nothing', async () => {
  const s = await start();
  const r = await s.get('/api/state');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    today, tasks: { note: null, today: [], last: [], lastDate: null, daily: [], week: [], apply: [] }, deadlines: [], habits: [], gym: [], events: [], problems: [], roadmap: [],
    log: {}, goals: { water: 8, sleep: 8, protein: 120, dsa: 2, focus: 90, attendance: 75 },
    apps: { ...Object.fromEntries(['leetcode', 'github', 'mail', 'music', 'reminders', 'icloudems'].map((n) => [n, { on: false }])), focusList: '', leetUser: null }, college: { via: process.platform === 'win32' ? 'phone' : 'mac', classes: [], marks: {}, before: {}, holidays: {}, end: '', days: {}, erp: null, term: null }, board: null, napkins: [],
    system: WIN ? 'windows' : 'mac', setup: { vault: path.join(s.root, 'vault'), projects: path.join(s.root, 'projects'), leetcode: '', wall: '', done: false }, explainers: r.json.explainers,
    calendar: { status: 'never', updatedAt: null, links: [] }, projects: [], agents: { live: [], recent: [], activity: [] }, notes: [],
  });
  assert.deepEqual(fs.readdirSync(s.root), []);
  assert.equal((await s.post('/api/calendar-refresh', {})).status, 409);
});

test('deadlines, agents, projects and search', async () => {
  const s = await start((put, root) => {
    put('vault/🧭 Plan/🎯 Where to Apply.md', '## ⏭️ Next up\n- [x] Old\n- [ ] Open one\n## 📅 Programs with dates\n| When | What | Link |\n|---|---|---|\n' +
      '| **8–28 Feb 2027** | **Big Challenge**: go | |\n| 30 Jan – 2 Feb 2027 | Camp | |\n| 10 Dec 2026 | Talk | |\n| Jan 2027 | Vague | |\n');
    put('claude/sessions/1.json', JSON.stringify({ name: 'Live', cwd: '/x/alpha', status: 'busy', updatedAt: 1797443435345 }));
    put('claude/sessions/2.json', JSON.stringify({ name: 'Crashed', pid: 99999999, cwd: '/x/alpha', updatedAt: 1 }));
    put('claude/sessions/3.json', '{bad');
    put('claude/history.jsonl', `${JSON.stringify({ timestamp: Date.now() })}\n`.repeat(5));
    put('codex/session_index.jsonl', '{"id":"a","thread_name":"Old name","updated_at":"2026-12-01T00:00:00Z"}\nbad\n{"id":"a","thread_name":"New name","updated_at":"2026-12-02T00:00:00Z"}\n');
    put('projects/alpha/a.txt', 'a');
    const git = (...a) => execFileSync('git', ['-C', path.join(root, 'projects/alpha'), '-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a]);
    git('init', '-q'); git('add', '.'); git('commit', '-qm', 'First commit');
    put('projects/alpha/b.txt', 'b');
    for (const skip of ['x-backup-1', 'x-review-ab', '.hidden']) put(`projects/${skip}/f`, '');
    put('projects/plain/f', '');
  });
  const state = await s.state();
  assert.deepEqual(state.tasks.apply.map((t) => t.text), ['Open one']);
  assert.deepEqual(state.deadlines, [
    { title: 'Talk', start: '2026-12-10', end: '2026-12-10' },
    { title: 'Camp', start: '2027-01-30', end: '2027-02-02' },
    { title: 'Big Challenge', start: '2027-02-08', end: '2027-02-28' },
  ]);
  assert.deepEqual(state.agents.live, [{ tool: 'Claude', name: 'Live', project: 'alpha', status: 'busy', updatedAt: new Date(1797443435345).toISOString() }]);
  assert.deepEqual(state.agents.recent.map((t) => t.name), ['New name']);
  assert.deepEqual(state.agents.activity, [{ date: today, messages: 5 }]);
  assert.deepEqual(state.projects.map((p) => p.name).sort(), ['alpha', 'plain']);
  const alpha = state.projects.find((p) => p.name === 'alpha');
  assert.deepEqual([alpha.commits, alpha.commits30, alpha.lastCommit, alpha.dirty, alpha.days, alpha.active], [1, 1, 'First commit', 1, 1, true]);
  assert.deepEqual((await s.get('/api/search?q=OPEN%20one')).json.map((r) => [r.title, r.line]), [['🎯 Where to Apply', '- [ ] Open one']]);
});

test('paths cannot leave the vault, projects or public folders', async () => {
  const s = await start((put, root) => {
    put('secret.md', '- [ ] secret');
    put('vault/ok.md', 'fine');
    put('vault/plain.txt', '- [ ] text');
    put('projects/alpha/run.sh', '');
    fs.symlinkSync(path.join(root, 'secret.md'), path.join(root, 'vault/link.md'));
    fs.symlinkSync(root, path.join(root, 'vault/out'));
    fs.symlinkSync(root, path.join(root, 'projects/out'));
  });
  assert.equal((await s.get('/api/note?path=ok.md')).json.text, 'fine');
  for (const p of ['../secret.md', 'link.md', 'out/secret.md', 'plain.txt', path.join(s.root, 'secret.md'), 'no.md', '', 'a\0.md']) {
    const r = await s.get(`/api/note?path=${encodeURIComponent(p)}`);
    assert.ok(r.status >= 400 && r.status < 500 && r.json.error, `note ${p}: ${r.status}`);
    const t = await s.post('/api/tick', { file: p, line: 1, raw: '- [ ] secret', done: true });
    assert.ok(t.status >= 400 && t.status < 500, `tick ${p}: ${t.status}`);
  }
  for (const p of ['../secret.md', 'link.md', 'plain.txt', '/etc', '~', s.root, `${s.root}/projects`, `${s.root}/projects/out`, `${s.root}/projects/alpha/run.sh`, `${s.root}/projects/../secret.md`]) {
    const r = await s.post('/api/open', { path: p });
    assert.ok(r.status >= 400 && r.status < 500, `open ${p}: ${r.status}`);
  }
  for (const p of ['/../server.mjs', '/%2e%2e/server.mjs', '/..%2fserver.mjs', '/%00', '/%']) {
    const r = await s.get(p);
    assert.ok(r.status >= 400 && r.status < 500, `static ${p}: ${r.status}`);
  }
  assert.equal(String(s.read('secret.md')), '- [ ] secret');
});

test('a symlinked daily folder cannot be used to write outside the vault', async () => {
  const s = await start((put, root) => {
    put('vault/x.md', ''); put('elsewhere/x', '');
    fs.symlinkSync(path.join(root, 'elsewhere'), path.join(root, 'vault/📓 Daily'));
  });
  assert.equal((await s.post('/api/capture', { text: 'x' })).status, 403);
  assert.deepEqual(fs.readdirSync(path.join(s.root, 'elsewhere')), ['x']);
});

test('only this page on this Mac may talk to the server', async () => {
  const s = await start((put) => put('vault/x.md', ''));
  const good = { 'X-Dark-Hour': '1', 'Content-Type': 'application/json' };
  const send = (headers, body = '{"text":"x"}') => s.request('POST', '/api/capture', { headers, body }).then((r) => r.status);
  for (const Host of ['evil.example', `evil.example:${s.port}`, '127.0.0.1', '127.0.0.1:1']) {
    assert.equal((await s.request('GET', '/api/state', { headers: { Host } })).status, 403);
    assert.equal(await send({ ...good, Host }), 403);
  }
  assert.equal(await send({ 'Content-Type': 'application/json' }), 403);
  assert.equal(await send({ ...good, Origin: 'https://evil.example' }), 403);
  assert.equal(await send({ ...good, Origin: 'null' }), 403);
  assert.equal(await send({ ...good, 'Content-Type': 'text/plain' }), 415);
  assert.equal(await send(good, '{bad'), 400);
  assert.equal(await send(good, JSON.stringify({ text: 'x'.repeat(70_000) })), 413);
  assert.equal(fs.existsSync(path.join(s.root, daily)), false);
  assert.equal(await send({ ...good, Origin: `http://127.0.0.1:${s.port}` }), 200);
  assert.equal(await send({ ...good, Host: `localhost:${s.port}`, Origin: `http://localhost:${s.port}` }), 200);
  assert.equal((await s.request('PUT', '/api/state')).status, 405);
  assert.equal((await s.get('/api/constructor')).status, 404);
});

test('"Tell me your day" puts each sentence in the right place', () => {
  const say = (text) => {                                     // 2027-01-06 is a Wednesday
    const r = understand(text, '2027-01-06', () => 10);
    if (!r.event) return r;
    const at = (x) => { const d = new Date(x); return `${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    return /T/.test(r.event.start) ? `${r.event.title} | ${at(r.event.start)} > ${at(r.event.end)}` : `${r.event.title} | ${r.event.start}`;
  };
  for (const [text, want] of Object.entries({
    'dentist tue 4pm': 'dentist | 12 16:00 > 12 17:00', 'call Robin tomorrow 10:30-11:15': 'call Robin | 7 10:30 > 7 11:15',
    'gym at 6pm for 90 min': 'gym | 6 18:00 > 6 19:30', 'exam friday': 'exam | 2027-01-08', 'QA 11pm-2am': 'QA | 6 23:00 > 7 02:00',
    'class 11-1pm': 'class | 6 11:00 > 6 13:00', 'work 10am-2': 'work | 6 10:00 > 6 14:00', 'trip 10pm-2': 'trip | 6 22:00 > 7 02:00', 'office 9:30-5:30': 'office | 6 09:30 > 6 17:30',
    'talk 6-7pm': 'talk | 6 18:00 > 6 19:00', 'lunch 11-12pm': 'lunch | 6 11:00 > 6 12:00', 'night bus 23:00-2:00': 'night bus | 6 23:00 > 7 02:00', 'meet 12am': 'meet | 6 00:00 > 6 01:00',
  })) assert.equal(say(text), want, text);
  for (const text of ['party 25:00', 'party 13pm', 'party 9:75', 'party 10-13pm']) assert.match(say(text).error, /is not a time/, text);
  assert.deepEqual(['read chapters 3-5', 'buy 2 notebooks', 'essay today', 'solve two graph problems'].map(say), [{ task: 'read chapters 3-5' }, { task: 'buy 2 notebooks' }, { task: 'essay' }, { task: 'solve two graph problems' }]);
  assert.deepEqual(['slept 7.5', '25g protein', 'water', '70.4 kg', 'solved 3', 'solved Two Sum', 'push day', 'note: an Idea'].map(say),
    [{ log: ['sleep', 7.5] }, { log: ['protein', 35] }, { log: ['water', 11] }, { log: ['weight', 70.4] }, { log: ['dsa', 13] }, { problem: 'Two Sum' }, { gym: 'push' }, { note: 'an Idea' }]);
});


// ---------- connected apps, always with fake programs ----------
const bin = (put, root, name, code) => put(`bin/${name}.js`, code);   // the server runs these with Node
const fakes = (root) => ({ FAKE_BIN: path.join(root, 'bin') });
const until = async (get) => { for (let i = 0; i < 60; i++) { const v = await get(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } assert.fail('it never happened'); };
const LOG_NOTE = 'vault/⚔️ Training/⚔️ DSA Training Log.md';

test('without fake programs, apps and models are refused for other data folders', async () => {
  const s = await start((put) => put('vault/a.md', 'x'));
  for (const [url, body] of [['/api/launch', { app: 'Mail' }], ['/api/explain', { who: 'claude', ask: 'heaps' }]]) assert.equal((await s.post(url, body)).status, 409, url);
  await s.post('/api/app', { name: 'mail', on: true });
  assert.notEqual((await s.state()).apps.mail.status, 'ok');
});

test('LeetCode: only solves after connecting come in, once, and one cell of the note changes', async () => {
  const sec = Math.floor(Date.now() / 1000);
  const answer = { data: { matchedUser: { submitStatsGlobal: { acSubmissionNum: [{ difficulty: 'All', count: 9 }] } }, recentAcSubmissionList: [{ title: 'LRU Cache', timestamp: String(sec) }, { title: 'LRU Cache', timestamp: String(sec - 1) }, { title: 'Two Sum', timestamp: '1700000000' }] } };
  const note = '| LeetCode Username | someone | |\r\n| 1 | Two Sum | Easy | ⬜ |\r\n| 2 | LRU Cache | Medium | ⬜ |\r\n| 3 | LRU Cache II | Hard | ⬜ |\r\n';
  const s = await start((put) => put(LOG_NOTE, note), { LEETCODE_URL: `data:application/json,${encodeURIComponent(JSON.stringify(answer))}` });
  assert.equal((await s.post('/api/app', { name: 'leetcode', on: true })).status, 200);
  const state = await until(async () => { const x = await s.state(); return x.apps.leetcode.status === 'ok' && x; });
  assert.deepEqual(state.problems.map((p) => p.name), ['LRU Cache']);
  const day = `${now.getDate()} ${now.toLocaleDateString('en-US', { month: 'short' })}`;
  assert.equal(s.read(LOG_NOTE).toString(), note.replace('| LRU Cache | Medium | ⬜ |', `| LRU Cache | Medium | ✅ ${day} |`));
});

test('a problem that is in the note twice, or only partly, is not ticked', async () => {
  const note = '| 1 | Course Schedule | Medium | ⬜ |\n| 2 | Course Schedule | Medium | ⬜ |\n| 3 | Word Search II | Hard | ⬜ |\n';
  const s = await start((put) => put(LOG_NOTE, note));
  await s.post('/api/problem-add', { name: 'Course Schedule', date: today }); await s.post('/api/problem-add', { name: 'Word Search', date: today });
  assert.equal(s.read(LOG_NOTE).toString(), note);
});

test('only apps on the list can be opened', async () => {
  const s = await start((put, root) => bin(put, root, 'open', `require('fs').appendFileSync(${JSON.stringify(path.join(root, 'log'))}, process.argv.slice(2).join(' ') + '\\n')`), fakes);
  for (const app of ['Terminal', '../x', 'constructor', undefined]) assert.equal((await s.post('/api/launch', { app })).status, 400);
  assert.equal((await s.post('/api/launch', { app: 'WhatsApp' })).status, 200);
  await until(() => fs.existsSync(path.join(s.root, 'log')) && s.read('log').toString() === (WIN ? 'whatsapp:\n' : '-a WhatsApp\n'));
});

test('timetable, holidays and attendance', async () => {
  const s = await start();
  assert.equal((await s.post('/api/timetable', { text: 'Mon 9-9:50 DBMS, room 2\nTuesday 1:30-3:10 OS Lab\nDBMS: 20/25' })).status, 200);
  let c = (await s.state()).college;
  assert.deepEqual(c.classes.map((x) => [x.day, x.from, x.to, x.name, x.room]), [[1, '09:00', '09:50', 'DBMS', 'room 2'], [2, '13:30', '15:10', 'OS Lab', '']]);
  assert.deepEqual(c.before, { DBMS: [20, 25, today] });
  const bad = await s.post('/api/timetable', { text: 'Mon 9-9:50 DBMS\nlunch' });
  assert.equal(bad.status, 400); assert.match(bad.json.error, /lunch/); assert.equal((await s.state()).college.classes.length, 2);
  // copied from an ERP: a table, then one cell per line, then text without attendance
  assert.deepEqual((await s.post('/api/attendance-paste', { text: 'Sr\tCode\tSubject\tHeld\tAttended\t%\n1\tCS301\tComputer Networks\t30\t21\t70.00\n2\tCS302\tMaths 3\t40\t36\t90\nTotal\t\t\t70\t57\t81.43' })).json.read, { 'Computer Networks': [21, 30, today], 'Maths 3': [36, 40, today] });
  assert.deepEqual((await s.post('/api/attendance-paste', { text: 'Operating Systems\n21\n28\n75%\nPhysics Lab\n5/6' })).json.read, { 'Operating Systems': [21, 28, today], 'Physics Lab': [5, 6, today] });
  assert.equal((await s.post('/api/attendance-paste', { text: 'Notice: fees of 500 are due on 12 January 2027' })).status, 400);
  assert.equal((await s.post('/api/holiday', { from: '2027-03-01', to: '2027-03-03', name: 'Holi', off: true })).status, 200);
  await s.post('/api/holiday', { from: '2027-03-02', to: '2027-03-02', off: false });
  assert.deepEqual((await s.state()).college.holidays, { '2027-03-01': 'Holi', '2027-03-03': 'Holi' });
  for (const body of [{ from: '2027-03-05', to: '2027-03-01', off: true }, { from: '2027-01-01', to: '2028-01-01', off: true }]) assert.equal((await s.post('/api/holiday', body)).status, 400);
  c = (await s.state()).college; const id = c.classes[0].id;
  await s.post('/api/attend', { date: today, id, went: true }); assert.deepEqual((await s.state()).college.marks, { [today]: { [id]: { name: 'DBMS', went: true } } });
  await s.post('/api/attend', { date: today, id, went: null }); assert.deepEqual((await s.state()).college.marks, {});
});

// ---------- iCloudEMS, with a fake helper that writes pages laid out like the real ones ----------
const line = (t, x, y) => ({ t, x, y });
const part = (name, code, y, n) => [line(`${name}`, 28, y), line('Course Code', 28, y + 35), line('Attended/Delivered', 350, y + 35), line('Percent', 673, y + 35), line(code, 28, y + 63), line(n, 350, y + 63), line(`${Math.round(n.split('/')[0] * 1e4 / n.split('/')[1]) / 100} %`, 673, y + 63)];
const sum = (n) => [line('Total Percentage', 28, 656), line('Attended/Delivered', 350, 631), line(n, 350, 656), line('70 %', 673, 656)];
const card = (time, y, title) => [line(`Course_Q I 2024-2025 Sem V - ${title}`, 358, y), line(time, 114, y + 63), line('A Teacher', 380, y + 120)];
const erpFile = (days, over = {}) => ({ status: 'ok', step: '', updatedAt: new Date().toISOString(), pages: [
  { name: 'form', view: [line('Subject Wise Attendance', 30, 394), line('Course_Q I 2024-2025 Sem V ▼', 69, 510)] },
  { name: 'attendance', view: [line('01/09/2026', 35, 248), line('20/11/2026', 512, 248), line('Pottery  (POT1001A)', 28, 314), ...part('Pottery  -  (PP)', 'POT1001A', 338, '30/40'), ...part('Pottery  -  (PR)', 'POT1001A', 427, '17/25'), ...part('Map Making  -  (PP)', 'MAP2002C', 1186, '9/12'), ...sum('56/77')] },
  ...Object.entries(days).map(([name, cards]) => ({ name, view: [line('Dec', 498, 165), line('2026', 490, 184), ...(cards.length ? cards : [line('No timetable available', 418, 521)])] })),
...['Tuesday 15 December 2026', 'Friday 15 January 2027'].map((m) => ({ name: 'holidays', view: [line(m, 358, 339), line('Today Events', 65, 520), line('Holidays', 900, 520), line('Fri', 74, 583), line('25', 74, 602), line('Christmas', 141, 592)] })),   // the app sometimes leaves the old list under a new month
  ...(over.pages ?? [])], ...over.top });
const plusDay = (d, n) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const attemptRead = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const monday = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test('iCloudEMS: attendance, dated classes and holidays come in, and your own marks stay', async () => {
  const s = await start((put, root) => bin(put, root, 'open', `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(path.join(root, 'args'))}, process.argv.slice(2).join(' ') + '\\n'); fs.copyFileSync(${JSON.stringify(path.join(root, 'erp.json'))}, ${JSON.stringify(path.join(root, 'data/college.json'))})`), fakes);
  const asked = () => { const all = s.read('args').toString().trim().split('\n'); fs.rmSync(path.join(s.root, 'args')); return all; };
  const put = (x) => fs.writeFileSync(path.join(s.root, 'erp.json'), JSON.stringify(x)), settled = () => until(async () => { const x = await s.state(), a = x.apps.icloudems; return a.on && !a.busy && a.status !== 'waiting' && x; });
  fs.mkdirSync(path.join(s.root, 'data'), { recursive: true });
  assert.equal((await s.post('/api/college-sync', {})).status, 409);
  await s.post('/api/timetable', { text: 'Mon 9-9:50 Typed by hand' });
  // First only the old term: last week has classes, this week and the next have none.
  put(erpFile({ [monday(-7)]: [], [monday(-6)]: [...card('07:00 to 07:45', 462, 'Pottery (PR) POT1001A Section-9 (LAB-1)'), ...card('07:00 to 07:45', 600, ' (PR) POT1001A Section-9 (LAB-1)')], [monday()]: [], [monday(1)]: [], [monday(7)]: [] }));
  await s.post('/api/app', { name: 'icloudems', on: true });
  let c = (await settled()).college;
  assert.match(asked()[0], new RegExp(`--args ask home .*only:0 week:${monday(-21)} day:0 read:${monday(-21)}.*week:${monday(7)}`));
  assert.deepEqual(c.before, { Pottery: [30, 40, '2026-11-21'], 'Pottery lab': [17, 25, '2026-11-21'], 'Map Making': [9, 12, '2026-11-21'] });
  assert.deepEqual(c.holidays, { '2026-12-25': 'Christmas' });
  assert.equal(c.erp.form, 'Course Q I 2024-2025 Sem V');
  assert.deepEqual(c.classes.map((x) => x.name), ['Typed by hand']); assert.deepEqual(c.days, {});   // an empty one never removes yours
  // Then the new term: a class without a name, next week fuller than this one.
  const sync = async (x) => { put(x); await new Promise((r) => setTimeout(r, 5)); assert.equal((await s.post('/api/college-sync', {})).status, 200); return settled(); };
  await s.post('/api/holiday', { from: '2026-12-25', to: '2026-12-25', off: false }); await s.post('/api/term-end', { date: monday(-1) });
  c = (await sync(erpFile({ [monday()]: card('09:05 to 09:55', 462, ' (PP) MAP2002C Section-9 (R-3)'), [monday(1)]: [], [monday(7)]: card('09:05 to 09:55', 462, 'Map Making (PP) MAP2002C Section-9 (R-3)'), [monday(8)]: card('12:00 to 12:50', 462, 'Pottery (PP) POT1001A Section-9 (R-4)') }))).college;
  assert.ok(!asked()[0].includes(monday(-7)));
  assert.deepEqual(c.classes.map((x) => [x.day, x.from, x.to, x.name, x.room]), [[1, '09:05', '09:55', 'Map Making', 'R-3'], [2, '12:00', '12:50', 'Pottery', 'R-4']]);
  assert.deepEqual([c.days[monday()].length, c.days[monday(1)].length, c.end, c.holidays], [1, 0, '', {}]);   // the holiday you removed stays removed
  assert.equal((await s.post('/api/attend', { date: monday(1), id: c.classes[1].id, went: true })).status, 404);   // that Tuesday has no class
  assert.equal((await s.post('/api/attend', { date: monday(), id: c.classes[0].id, went: true })).status, 200);
  // A list that was not read to its end changes nothing, and says so.
  const short = erpFile({}); short.pages[1].view.splice(3, 7); const bad = await sync(short);
  assert.match(bad.apps.icloudems.error, /attendance/); assert.deepEqual(bad.college.before['Pottery lab'], [17, 25, '2026-11-21']); assert.equal(Object.keys(bad.college.marks).length, 1);
  for (const [status, words] of [['denied', /Accessibility/], ['login', /log in/], ['busy', /left it alone/]]) assert.match((await sync({ status, step: 'home', updatedAt: new Date().toISOString(), pages: [] })).apps.icloudems.error, words);
});

test('the phone way: it says what is missing, reads only after a click, and the Mac way comes back', async () => {
  const s = await start((put, root) => { put('devices', ''); bin(put, root, 'adb', `const fs = require('fs'), a = process.argv.slice(2).join(' '); fs.appendFileSync(${JSON.stringify(path.join(root, 'calls'))}, a + '\\n'); if (a.includes('devices')) console.log('List of devices attached\\n' + fs.readFileSync(${JSON.stringify(path.join(root, 'devices'))}, 'utf8'));`); bin(put, root, 'open', ''); }, fakes);
  const done = () => until(async () => { const x = await s.state(), a = x.apps.icloudems; return a.on && !a.busy && a.status !== 'waiting' && x; }), calls = () => attemptRead(path.join(s.root, 'calls'));
  const sync = async (devices) => { fs.writeFileSync(path.join(s.root, 'devices'), devices); assert.equal((await s.post('/api/college-sync', {})).status, 200); return (await done()).apps.icloudems; };
  assert.equal((await s.state()).college.via, 'mac'); assert.equal((await s.post('/api/college-via', { via: 'fax' })).status, 400);
  assert.equal((await s.post('/api/college-via', { via: 'phone' })).status, 200); assert.equal((await s.state()).college.via, 'phone');
  await s.post('/api/app', { name: 'icloudems', on: true }); assert.deepEqual([(await done()).apps.icloudems.need], ['phone']);
  assert.equal((await sync('ABC123 unauthorized usb:1\n')).need, 'allow'); assert.equal((await sync('ABC123 device usb:1\nDEF456 device usb:2\n')).need, 'one');
  assert.equal((await s.state()).college.erp, null);   // a failed connection is not a new sync
  const before = calls(); await s.state(); await s.state(); assert.equal(calls(), before);   // looking at the page never touches the phone
  assert.ok(!/ input /.test(before)); assert.equal((await s.post('/api/college-via', { via: 'mac' })).status, 200); assert.equal((await s.state()).college.via, 'mac');
});

test('between two semesters: every old week is read once, and the next semester is found', async () => {
  const s = await start((put, root) => bin(put, root, 'open', `const fs = require('fs'), a = process.argv.slice(2), from = ${JSON.stringify(monday(-70))}, next = ${JSON.stringify(monday(35))}; fs.appendFileSync(${JSON.stringify(path.join(root, 'args'))}, a.join(' ') + '\\n');
const x = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(root, 'erp.json'))})); x.updatedAt = new Date().toISOString();
x.pages = [...x.pages, ...a.filter((s) => /^read:\\d/.test(s)).map((s) => s.slice(5)).map((d) => ({ name: d, view: [{ t: 'Dec', x: 498, y: 165 }, { t: '2026', x: 490, y: 184 }, ...(new Date(d + 'T12:00').getDay() % 2 && ((d >= from && d < ${JSON.stringify(monday(-14))}) || (${JSON.stringify(path.join(root, 'later'))} && fs.existsSync(${JSON.stringify(path.join(root, 'later'))}) && d >= next)) ? x.card : [{ t: 'No timetable available', x: 418, y: 521 }])] }))]; fs.writeFileSync(${JSON.stringify(path.join(root, 'data/college.json'))}, JSON.stringify(x));`), fakes);
  const erp = erpFile({}), slash = (d) => d.split('-').reverse().join('/'); erp.pages[1].view[0].t = slash(monday(-70)); erp.pages[1].view[1].t = slash(monday(-10)); erp.card = card('09:05 to 09:55', 462, 'Pottery (PP) POT1001A Section-9 (R-4)');
  fs.mkdirSync(path.join(s.root, 'data'), { recursive: true }); fs.writeFileSync(path.join(s.root, 'erp.json'), JSON.stringify(erp));
  const done = () => until(async () => { const x = await s.state(), a = x.apps.icloudems; return a.on && !a.busy && a.status !== 'waiting' && x; });
  await s.post('/api/app', { name: 'icloudems', on: true }); let x = await done(); assert.equal(x.apps.icloudems.status, 'ok', x.apps.icloudems.error);
  for (const n of [-70, -56, -35, -15]) assert.ok(x.college.days[monday(n)] || n === -15, `week ${n}`);
  assert.equal(x.college.days[monday(-70)].length, 1); assert.equal(x.college.term, null); assert.deepEqual(x.college.classes, []);
  // The second sync does not read the old weeks again.
  fs.rmSync(path.join(s.root, 'args')); await s.post('/api/college-sync', {}); x = await done(); assert.ok(!s.read('args').toString().includes(`week:${monday(-70)}`));
  // A week later the next semester is posted, far ahead. Its classes count, and the old totals do not.
  fs.writeFileSync(path.join(s.root, 'later'), '1'); const file = path.join(s.root, 'data/state.json'), own = JSON.parse(fs.readFileSync(file)); own.college.erp.scan = '2020-01-01'; fs.writeFileSync(file, JSON.stringify(own));
  await s.post('/api/college-sync', {}); x = await done(); assert.equal(x.college.term?.start, monday(35)); assert.equal(x.college.classes.length, 3);
});

test('the whole semester: its end, and how many classes you can skip', async () => {
  // This fake reads the days it is asked for from plan.json, one line in "runs" for each time it is opened.
  const s = await start((put, root) => { put('plan.json', '{}'); bin(put, root, 'open', `const fs = require('fs'), at = (f) => ${JSON.stringify(root + path.sep)} + f, plan = JSON.parse(fs.readFileSync(at('plan.json'))), base = JSON.parse(fs.readFileSync(at('base.json')));
    fs.appendFileSync(at('runs'), process.argv.slice(2).join(' ') + '\\n'); const asked = process.argv.filter((a) => a.startsWith('read:')).map((a) => a.slice(5));
    fs.writeFileSync(at('data/college.json'), JSON.stringify({ ...base, updatedAt: new Date().toISOString(), pages: [...base.pages.filter((p) => asked.includes(p.name)), ...asked.filter((n) => /^\\d/.test(n)).map((name) => ({ name, view: plan[name] ?? [] }))] }));`); }, fakes);
  const write = (f, x) => fs.writeFileSync(path.join(s.root, f), JSON.stringify(x)), runs = () => s.read('runs').toString().trim().split('\n').length;
  const sync = async (plan) => { write('plan.json', plan); await new Promise((r) => setTimeout(r, 5)); assert.equal((await s.post('/api/college-sync', {})).status, 200); return until(async () => { const x = await s.state(), a = x.apps.icloudems; return !a.busy && a.status !== 'waiting' && x; }); };
  fs.mkdirSync(path.join(s.root, 'data'), { recursive: true }); write('base.json', erpFile({}));
  // Two classes a week: a class of two hours on Tuesday, a lecture on Wednesday.
  const weeks = (from, to) => Object.fromEntries(Array.from({ length: to - from }, (_, i) => (from + i) * 7).flatMap((d) => [[monday(d + 1), [...card('07:00 to 07:45', 462, 'Pottery (PP) POT1001A Section-9 (R-1)'), ...card('07:45 to 08:30', 680, 'Pottery (PP) POT1001A Section-9 (R-1)')]], [monday(d + 2), card('09:05 to 09:55', 462, ' (PP) MAP2099D Section-9 (R-3)')]]));
  await s.post('/api/app', { name: 'icloudems', on: true }); await sync({});
  assert.equal((await s.state()).college.term, null);
  // Only two weeks are posted: the end is a guess, as long as the last semester. The totals of the last term do not count.
  let x = await sync(weeks(1, 2)); const far = runs();
  assert.deepEqual(x.college.term, { start: monday(8), end: monday(128), by: 'guess' });
  const rows = () => Object.fromEntries(subjects(x).map((r) => [r.name, [r.held, r.rest ?? 0, r.need, r.leave]]));
  const count = (wd) => { let n = 0; for (let d = monday(7 + wd); d <= monday(128); d = plusDay(d, 7)) if (!x.college.holidays[d]) n++; return n; }, share = (n) => [0, n, Math.ceil(n * .75), n - Math.ceil(n * .75)];
  assert.deepEqual(rows(), { Pottery: share(2 * count(1)), MAP2099D: share(count(2)) });
  // The far weeks are read once a week, not with every sync.
  x = await sync(weeks(1, 2)); assert.equal(runs(), far + 1);
  // The whole term is posted: its last class is the end.
  const state = JSON.parse(s.read('data/state.json')); state.college.erp.scan = monday(-7); write('data/state.json', state);
  x = await sync(weeks(1, 17)); assert.deepEqual(x.college.term, { start: monday(8), end: monday(16 * 7 + 2), by: 'college' });
  assert.equal(rows().Pottery[1], 32 - 2 * Object.keys(x.college.holidays).filter((d) => weeks(1, 17)[d]?.length > 3).length);
  // Your own date goes first.
  await s.post('/api/term-end', { date: monday(16) }); x = await s.state(); assert.deepEqual([x.college.term.by, rows().MAP2099D[1]], ['you', 2]);
  // A class gets its name when the attendance page knows it.
  const named = erpFile({}); named.pages[1].view = JSON.parse(JSON.stringify(named.pages[1].view).replaceAll('MAP2002C', 'MAP2099D')); write('base.json', named);
  x = await sync(weeks(1, 17)); assert.ok(Object.values(x.college.days).flat().every((c) => c.name !== 'MAP2099D'));
});

// ---------- napkins ----------
const GOOD = { title: 'Heap', idea: 'Smallest on top', steps: [{ say: 'Look', figure: { kind: 'array', cells: ['1', '2'], marks: [0], heap: true } }], question: '', answer: '' };
test('napkins are saved in the vault and never over a newer version', async () => {
  const s = await start((put) => put('vault/Other.md', 'x'));
  const made = (await s.post('/api/napkin-new', { title: '../a/b: c?' })).json, open = () => s.get(`/api/napkin?path=${encodeURIComponent(made.path)}`);
  assert.equal(path.dirname(made.path), '🧻 Napkins'); assert.equal((await open()).json.text, '# a b c\n\n');
  const saved = await s.post('/api/napkin-save', { path: made.path, text: 'one\ntwo', hash: made.hash }); assert.equal(saved.status, 200);
  assert.match(s.read(`vault/${made.path}`).toString(), /^---\nnapkin: [\w-]+\n---\none\ntwo$/);
  assert.equal((await s.post('/api/napkin-save', { path: made.path, text: 'old', hash: made.hash })).status, 409);
  assert.equal((await open()).json.text, 'one\ntwo');
  for (const p of ['Other.md', '../x.md', '🧻 Napkins/../Other.md']) assert.notEqual((await s.post('/api/napkin-save', { path: p, text: 'x', hash: '' })).status, 200, p);
  assert.equal((await s.post('/api/drawing-save', { path: made.path, scene: '{"type":"excalidraw","elements":[]}' })).status, 200);
  assert.equal((await s.post('/api/drawing-save', { path: made.path, scene: '{"type":"other"}' })).status, 400);
  assert.equal((await open()).json.scene.type, 'excalidraw'); assert.equal((await s.get('/api/napkins')).json.length, 1);
});

test('an explanation is checked, tried a second time, and a project sends no secrets', async () => {
  const s = await start((put, root) => {
    put('projects/app/README.md', '# App'); put('projects/app/main.js', 'go()'); put('projects/app/.env', 'KEY=1'); put('projects/app/secrets.json', '{}'); put('projects/app/api_key.js', 'x'); put('projects/app/node_modules/a.js', 'x'); put('projects/app/data/me.md', 'private');
    bin(put, root, 'claude', `const fs = require('fs'), log = ${JSON.stringify(path.join(root, 'asked'))}; let q = ''; process.stdin.on('data', (d) => { q += d; }).on('end', () => { const second = fs.existsSync(log); fs.appendFileSync(log, q); console.log(JSON.stringify({ structured_output: second ? ${JSON.stringify(GOOD)} : { ...${JSON.stringify(GOOD)}, title: '' } })); });`);
    bin(put, root, 'agy', `let q = ''; process.stdin.on('data', (d) => { q += d; }).on('end', () => { require('fs').writeFileSync(${JSON.stringify(path.join(root, 'gemini'))}, JSON.stringify([process.argv.slice(2), q])); console.log('{"event":"init"}\\n' + JSON.stringify({ event: 'result', result: { structured_output: ${JSON.stringify(GOOD)} } })); });`);
  }, fakes);
  const asked = (await s.post('/api/explain', { who: 'claude', ask: 'what is it', project: 'app' })).json;
  assert.deepEqual(asked.sent.sort(), ['README.md', 'main.js']);
  const job = await until(async () => { const j = (await s.get(`/api/job?id=${asked.job}`)).json; return j.state !== 'working' && j; });
  assert.equal(job.state, 'done', job.error); assert.deepEqual(job.napkin, { ...check(GOOD), follow: false });
  const text = s.read('asked').toString(); assert.match(text, /could not be drawn: title is empty/); for (const bad of ['KEY=1', 'secrets.json', 'api_key', 'private', '.env']) assert.ok(!text.includes(bad), bad);
  assert.notEqual((await s.post('/api/explain', { who: 'claude', ask: 'x', project: '../vault' })).status, 200);
  // Gemini gets the question through stdin, and may not touch files, commands or pages.
  const other = (await s.post('/api/explain', { who: 'gemini', ask: 'what is a stack' })).json, done = await until(async () => { const j = (await s.get(`/api/job?id=${other.job}`)).json; return j.state !== 'working' && j; });
  assert.deepEqual(done.napkin, { ...check(GOOD), follow: false }, done.error);
  const [args, line] = JSON.parse(s.read('gemini').toString()); assert.match(JSON.parse(line).message.content, /what is a stack/); assert.ok(!args.join(' ').includes('stack'));
  for (const tool of ['read_file', 'write_file', 'command', 'read_url', 'mcp']) assert.ok(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.deny.includes(`${tool}(*)`), tool);
});

test('notes become a page without running their html, and drawings survive the round trip', () => {
  const html = zine('# Hi\n<img src=x onerror=alert(1)> **a** [x](javascript:alert(1)) [y](https://example.com/"onclick=1)\n\nA -> B -> C\n\n> [!tip] T\n> z\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\n<b>\n```');
  assert.ok(!/<img|href="javascript|<b>\n/.test(html)); for (const want of ['<h1>', '<mark>a</mark>', 'class="fig"', 'class="call tip"', '<table>', '&#60;b&#62;']) assert.ok(html.includes(want), want);
  assert.ok(!/<a [^>]*"onclick/.test(html));
  const note = `before\n\n${fence(GOOD)}\n\nafter`; assert.deepEqual(napkinsIn(note), [check(GOOD)]); assert.match(plain(note), /before[\s\S]*Smallest on top[\s\S]*after/);
  assert.match(zine('```napkin\n{broken\n```'), /Broken drawing/);
});

test('a drawing from a model is refused with the reason', () => {
  const tree = (edges, nodes = ['a', 'b', 'c']) => ({ ...GOOD, steps: [{ say: 'x', figure: { kind: 'tree', nodes: nodes.map((id) => ({ id, label: id })), edges: edges.map(([from, to]) => ({ from, to, label: '' })), marks: [] } }] });
  assert.ok(check(tree([['a', 'b'], ['a', 'c']])));
  for (const [edges, why] of [[[['a', 'b'], ['b', 'a']], /root|loop|parents/], [[['a', 'b'], ['c', 'b']], /two parents/], [[['a', 'z']], /unknown node "z"/]]) assert.throws(() => check(tree(edges)), why);
  assert.deepEqual(check({ ...GOOD, steps: [] }).steps, []);   // a quick question needs no drawing
  const at = (id, col, row = 1) => ({ id, icon: 'cat', label: id, col, row }), scene = (things, moves = []) => ({ ...GOOD, steps: [{ say: 'x', figure: { kind: 'scene', things, links: [], moves, marks: ['nobody', 'a'], off: ['a'] }, guess: { ask: 'why?', right: 'yes', wrong: 'no' } }] });
  assert.deepEqual([check(scene([at('a', 1)])).steps[0].figure.marks, check(scene([at('a', 1)])).steps[0].guess.right], [[], 'yes']);   // what is off never lights up
  assert.deepEqual(check(scene([at('a', 1), at('b', 9)])).steps[0].figure.things[1].col, 5); assert.throws(() => check(scene([at('a', 1), at('b', 1)])), /two things are in column 1/); assert.throws(() => check(scene([at('a', 1)], [{ from: 'a', to: 'z', icon: 'key', label: '' }])), /"z" is not one of: a/);
  assert.throws(() => check({ ...GOOD, steps: [{ say: 'x', figure: { kind: 'signals', rows: [{ name: 'a', levels: '01' }, { name: 'b', levels: '010' }], now: 0 } }] }), /same number/);
});

test('a drawn circuit works out its own values and refuses wrong ones', () => {
  const part = (id, is, x, y) => ({ id, is, x, y, w: 0, h: 0, text: id }), line = (s) => s.split(' ').map((w, i) => ({ id: `w${i}`, from: w.split('>')[0], to: w.split('>')[1], text: '' }));
  const drawing = { lines: [], wires: line('J>a C>a C>b K>b a>m n>m b>n m>n C>i m>c i>c i>d n>d c>q r>q d>r q>r q>Q r>R r>a q>b'), parts: [part('J', 'in', 8, 10), part('C', 'in', 8, 30), part('K', 'in', 8, 50), part('a', 'nand', 24, 12), part('b', 'nand', 24, 48), part('m', 'nand', 42, 16), part('n', 'nand', 42, 44), part('i', 'not', 42, 58), part('c', 'nand', 62, 16), part('d', 'nand', 62, 44), part('q', 'nand', 80, 20), part('r', 'nand', 80, 40), part('Q', 'out', 94, 20), part('R', 'out', 94, 40)] };
  const step = (v, more = {}) => ({ say: 'x', more: 'Why it is so.', figure: { kind: 'drawing', values: Object.entries(v).map(([id, value]) => ({ id, value })), marks: [], hide: [], ...more } }), lesson = (...steps) => ({ ...GOOD, drawing, steps, read: [{ head: 'What it is', text: 'A memory.' }] }), q = (n) => n.steps.map((s) => s.figure.values.find((v) => v.id === 'Q').value).join('');
  const n = check(lesson(step({ J: 1, K: 1, C: 0, Q: 0, R: 1, m: 0, n: 1 }), step({ C: 1 }), step({ C: 0 }), step({ C: 1 }), step({ C: 0 }), step({ J: 0, C: 1 }), step({ C: 0 })));
  assert.equal(q(n), '0011000'); assert.deepEqual(napkinsIn(fence(n)), [n]); assert.match(zine(fence(n)), /class="tale"/); assert.match(tell(full(n, n.steps[0])), /a \(nand gate\) is 1/); assert.match(plain(fence(n)), /Why it is so/);
  assert.throws(() => check(lesson(step({ J: 1, K: 1, C: 0, Q: 0, R: 1, m: 0, n: 1 }), step({ C: 1, Q: 1 }))), /step 2: the circuit really gives q=0, but the step says q=1/);
  assert.throws(() => check({ ...lesson(step({})), drawing: { ...drawing, parts: [...drawing.parts, part('z', 'in', 25, 12)] } }), /lie on each other/);
  // No wire runs through a gate, and two different signals never share a line.
  const all = parts(full(n, n.steps[0])), gates = all.filter((p) => p.t === 'sign'), wires = all.filter((p) => p.t === 'wire'); assert.equal(wires.length, 21);
  for (const w of wires) for (const g of gates) for (let i = 2; i < w.points.length - 1; i++) { const [a, b] = [w.points[i - 1], w.points[i]], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; assert.ok(Math.abs(x - g.x) > 28 || Math.abs(y - g.y) > 25, `${w.k} runs through ${g.k}`); }
  const now = (at) => check(lesson({ ...step({ C: 1 }), also: { kind: 'signals', rows: [{ name: 'C', levels: '01' }], now: at } })); assert.ok(tidy(now(1))); assert.throws(() => tidy(now(0)), /the line C is 0/);
});

test('an electric circuit: wires end at the two sides of a part', () => {
  const part = (id, is, x, y, w = 8, h = 4) => ({ id, is, x, y, w, h, text: id }), wires = [['B.a', 'L.a'], ['L.b', 'B.b']].map(([from, to], i) => ({ id: `w${i}`, from, to, text: '' }));
  const n = check({ ...GOOD, drawing: { parts: [part('B', 'battery', 10, 30, 4, 8), part('L', 'lightbulb', 50, 10)], wires, lines: [] }, steps: [{ say: 'x', figure: { kind: 'drawing', values: [{ id: 'w0', value: 1 }, { id: 'L', value: 1 }] } }] });
  const all = parts(full(n, n.steps[0])); assert.deepEqual([all.filter((p) => p.t === 'wire').length, all.filter((p) => p.t === 'glow').map((p) => p.k)], [2, ['yw0']]);
  assert.throws(() => check({ ...GOOD, drawing: { parts: [part('B', 'battery', 10, 30)], wires: [{ id: 'w', from: 'B.a', to: 'nobody', text: '' }], lines: [] }, steps: [] }), /no part of the drawing/);
});

test('a circuit question is told apart from a coding problem', () => {
  for (const q of ['What is j k flip flop master slave', 'series vs parallel circuit', 'how does a half adder circuit work', 'SR latch', 'explain the nand gate', 'what is a multiplexer']) assert.ok(aboutCircuit(q), q);
  for (const q of ['Maximum XOR of two numbers in an array', 'single number with xor', 'You have a car and travel around the circuit once. Return the starting gas station', 'Euler circuit in a graph', 'hamiltonian circuit', 'why is it neither a stack nor a queue', 'circuit switching vs packet switching', 'latch in java concurrency', 'solve valid parentheses leetcode']) assert.ok(!aboutCircuit(q), q);
});

test('arrows that cross are refused in a new answer, and stay in an old note', () => {
  const ids = ['in', 'clock', 'master', 'inverter', 'slave'], edges = [['in', 'master'], ['clock', 'master'], ['clock', 'inverter'], ['inverter', 'slave'], ['master', 'slave'], ['slave', 'master']];
  const n = check({ ...GOOD, steps: [{ say: 'x', figure: { kind: 'graph', directed: true, marks: [], nodes: ids.map((id) => ({ id, label: id })), edges: edges.map(([from, to]) => ({ from, to, label: 'Clk' })) } }] });
  assert.throws(() => tidy(n), /arrows cross/);
  assert.throws(() => tidy(check({ ...GOOD, steps: [{ say: 'x', figure: null }] })), /nothing to see/);
});

test('a code walk keeps the line that runs, the values and the pointers', () => {
  const walk = { ...GOOD, code: [{ n: 1, text: 'i = 0' }, { n: 2, text: '\tprint(i)' }], steps: [{ say: 'start', line: 1, vars: [{ name: 'i', value: 0 }], out: '', figure: { kind: 'array', cells: ['7', '8'], marks: [0], pointers: [{ name: 'i', at: 0 }, { name: 'gone', at: 9 }], heap: false } }, { say: 'stay', line: 99, vars: [], out: '0', figure: null }] }, n = check(walk);
  assert.equal(n.code[1].text, '  print(i)'); assert.deepEqual(n.steps.map((x) => [x.line, x.out]), [[1, ''], [0, '0']]); assert.deepEqual(n.steps[0].vars, [{ name: 'i', value: '0' }]); assert.deepEqual(n.steps[0].figure.pointers, [{ name: 'i', at: 0 }]);
  assert.deepEqual(napkinsIn(fence(n)), [n]); assert.match(zine(fence(n)), /class="film coded"/); assert.match(plain(fence(n)), /Code:\ni = 0/);
});

test('the board keeps tiles, pictures and notes, and refuses everything else', async () => {
  const s = await start(), at = { x: 0, y: 0, w: 3, h: 6 };
  assert.equal((await s.state()).board, null);
  const png = Buffer.from('89504e470d0a1a0a0000', 'hex'), { json: { file } } = await s.post('/api/picture', { data: png.toString('base64') });
  assert.match(file, /^[a-f0-9]{16}\.png$/);
  const shown = await s.get(`/pictures/${file}`);
  assert.equal(shown.status, 200); assert.equal(shown.headers['content-type'], 'image/png');
  const tiles = [{ id: 'day', ...at }, { id: 'picture-1', kind: 'picture', file, title: 'Sea', ...at, x: 3 }, { id: 'sticky-1', kind: 'sticky', text: '', ...at, x: 6 }];
  assert.equal((await s.post('/api/board', { tiles })).status, 200);
  assert.equal((await s.post('/api/tile', { id: 'sticky-1', text: 'two\nlines', x: 99, kind: 'picture' })).status, 200);
  const board = (await s.state()).board;
  assert.deepEqual(board[1], tiles[1]); assert.deepEqual(board[2], { ...tiles[2], text: 'two\nlines' });
  for (const bad of [{ data: Buffer.from('<svg/>').toString('base64') }, {}]) assert.equal((await s.post('/api/picture', bad)).status, 400);
  for (const bad of [{ id: 'A b', ...at }, { id: 'day', ...at, x: 12 }, { id: 'day', ...at, h: 1.5 }, { id: 'aa', kind: 'script', ...at }, { id: 'aa', kind: 'picture', file: '../state.json', ...at }]) assert.equal((await s.post('/api/board', { tiles: [bad] })).status, 400);
  assert.equal((await s.post('/api/board', { tiles: [tiles[0], tiles[0]] })).status, 400);
  assert.equal((await s.post('/api/tile', { id: 'gone', text: '' })).status, 404);
  for (const url of ['/pictures/state.json', '/pictures/../state.json', '/pictures/..%2fstate.json', '/pictures/0000000000000000.png']) assert.ok((await s.get(url)).status >= 400, url);
  assert.deepEqual((await s.state()).board, board);
  assert.equal((await s.post('/api/board', { tiles: null })).status, 200); assert.equal((await s.state()).board, null);
});

test('tiles never overlap, whatever is moved', () => {
  let items = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, x: (i * 3) % 12, y: 6 * Math.floor(i / 4), w: 3, h: 6 })), seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let n = 0; n < 500; n++) {
    items = change(items, `t${rnd(14)}`, rnd(2) ? { x: rnd(16) - 2, y: rnd(40) - 2 } : { w: rnd(16) - 2, h: rnd(20) - 2 }, [2, 3]);
    assert.equal(items.length, 14);
    for (const a of items) {
      assert.ok(a.x >= 0 && a.x + a.w <= 12 && a.y >= 0 && a.w >= 2 && a.h >= 3);
      for (const b of items) if (a !== b) assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, `${n}: ${a.id} lies on ${b.id}`);
    }
  }
  assert.deepEqual(settle(items), items);   // a settled board stays as it is
  assert.deepEqual(settle(DEFAULT), [...DEFAULT].sort((a, b) => a.y - b.y || a.x - b.x));
});

test('the words of a drawing and the question behind it can be found', async () => {
  const s = await start((put) => put('vault/Notes/a.md', 'x'));
  const { path: file } = (await s.post('/api/napkin-new', { title: 'Queues' })).json, n = (await s.get(`/api/napkin?path=${encodeURIComponent(file)}`)).json;
  assert.equal((await s.post('/api/drawing-save', { path: file, scene: JSON.stringify({ type: 'excalidraw', elements: [{ type: 'text', text: 'ring buffer' }, { type: 'text', text: 'gone', isDeleted: true }] }) })).status, 200, JSON.stringify(n));
  const found = (await s.get('/api/napkins')).json.find((x) => x.title === 'Queues');
  assert.equal(found.words, 'ring buffer'); assert.ok(found.drawn);
  assert.equal((await s.state()).napkins[0].title, 'Queues');
  const mine = { by: 'astra', asked: 'why a queue?', on: '2027-02-03T09:15', ...GOOD };
  assert.deepEqual(napkinsIn(`# Q\n\n${fence(mine)}\n`)[0], check(mine)); assert.match(zine(fence(mine)), /class="asked"><span>why a queue\?[\s\S]*Astra, 3 February/);
  // Removed means: in the trash of the vault, and it comes back with its drawing.
  assert.equal((await s.post('/api/napkin-remove', { path: '../Notes/a.md' })).status === 200, false); assert.ok(s.read('vault/Notes/a.md'));
  assert.equal((await s.post('/api/napkin-remove', { path: file })).status, 200); assert.equal((await s.get('/api/napkins')).json.length, 0); assert.ok(s.read('vault/.trash/Queues.md'));
  assert.equal((await s.post('/api/napkin-restore', { path: file })).status, 200); assert.equal((await s.get('/api/napkins')).json[0].words, 'ring buffer');
});

test('right now: free time, one thing that fits, and what to watch out for', () => {
  const at = (h, m = 0) => new Date(2027, 2, 2, h, m), iso = (h, m) => at(h, m).toISOString(), lesson = (id, name, from, to) => ({ id, name, from, to, day: 2, room: '' });   // a Tuesday
  const S = { today: '2027-03-02', events: [], deadlines: [], problems: [], apps: { reminders: {} }, goals: { attendance: 75 }, tasks: { today: [], last: [], week: [], apply: [] },
    college: { holidays: {}, days: {}, classes: [], marks: {}, before: {}, end: null } };
  assert.deepEqual([whatNow(S, at(9)).free, whatNow(S, at(9)).todo, whatNow(S, at(9)).bar, whatNow(S, at(9)).state], ['Nothing else planned today', [], '', '']);
  S.events = [{ title: 'Standup', start: iso(10), end: iso(10, 30), allDay: false }];
  S.tasks.today = [{ text: 'Write essay 2h' }, { text: 'Call bank 10 min' }, { text: 'Done one', done: true }];
  S.tasks.week = [{ text: 'Call bank 10 min' }];
  const free = whatNow(S, at(9, 20));
  assert.equal(free.free, 'Free for 40 min');
  assert.deepEqual(free.todo.map((x) => [x.text, x.min]), [['Call bank 10 min', 10]]);   // two hours do not fit, the same task counts once
  S.tasks.today.splice(1, 1); S.tasks.week = [];
  assert.deepEqual(whatNow(S, at(9, 20)).todo.map((x) => [x.text, x.min]), [['Write essay 2h', 35]]);   // a shorter start
  assert.deepEqual([whatNow(S, at(9, 50)).state, whatNow(S, at(9, 50)).todo], ['ready', []]);
  assert.deepEqual([whatNow(S, at(10, 5)).state, whatNow(S, at(10, 5)).bar], ['busy', 'Standup until 10:30']);
  assert.equal(whatNow(S, at(6)).bar, '');   // four hours away, the menu bar stays quiet
  S.college.classes = [lesson('a', 'Java', '10:15', '11:00'), lesson('b', 'DBMS', '12:00', '13:00')];
  S.college.before = { Java: [26, 36], DBMS: [30, 35] };
  S.deadlines = [{ title: 'Form', start: '2027-03-03', end: '2027-03-03' }, { title: 'Far', start: '2027-04-03', end: '2027-04-03' }];
  assert.deepEqual(whatNow(S, at(9)).watch.map((w) => [!!w.hot, w.text]), [[true, 'Java at 10:15 overlaps Standup'], [true, 'Do not miss Java today, you are at 72%'], [true, 'Form closes tomorrow'], [false, 'You can skip DBMS today, 5 left']]);
  S.events = []; S.tasks.week = [{ text: 'Solve two · 40 min (🤖 Log)' }];
  assert.deepEqual(whatNow(S, at(7)).todo.at(-1), { text: 'Solve two', why: 'From this week, 40 min, 🤖 Log', min: 40 });
  assert.deepEqual(['x 45 min', 'x 1.5 h', 'x', 'Solve 3 medium', 'x 900 min'].map(minutesOf), [45, 90, 25, 25, 25]);
});

// ---------- calendar links, settings and Windows ----------
const Y27 = Date.UTC(2027, 0, 1), JUNE = Date.UTC(2027, 5, 1);
const cal = (...e) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${e.join('\r\n')}\r\nEND:VCALENDAR\r\n`, ev = (...l) => ['BEGIN:VEVENT', 'UID:u1', ...l, 'END:VEVENT'].join('\r\n');
const starts = (s, zone = 'Asia/Kolkata') => events(s, Y27, JUNE, 'Work', zone).map((e) => e.start.slice(0, 16));
test('a calendar link: zones, repeats, changes and all-day events', () => {
  // Google: a zone by name, and a weekly rule with an end, one day left out and one moved.
  assert.deepEqual(starts(cal(ev('DTSTART;TZID=Asia/Kolkata:20270104T090000', 'DTEND;TZID=Asia/Kolkata:20270104T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20270115T182959Z;BYDAY=MO,WE', 'EXDATE;TZID=Asia/Kolkata:20270106T090000', 'SUMMARY:Standup'),
    ev('RECURRENCE-ID;TZID=Asia/Kolkata:20270111T090000', 'DTSTART;TZID=Asia/Kolkata:20270111T110000', 'DTEND;TZID=Asia/Kolkata:20270111T120000', 'SUMMARY:Moved'))), ['2027-01-04T03:30', '2027-01-11T05:30', '2027-01-13T03:30']);
  // Outlook: a Windows zone name, "second Tuesday", and 9:00 stays 9:00 after the clocks change.
  assert.deepEqual(starts(cal(ev('DTSTART;TZID=Eastern Standard Time:20270112T090000', 'DTEND;TZID=Eastern Standard Time:20270112T093000', 'RRULE:FREQ=MONTHLY;COUNT=4;BYDAY=TU;BYSETPOS=2', 'SUMMARY:Review'))), ['2027-01-12T14:00', '2027-02-09T14:00', '2027-03-09T14:00', '2027-04-13T13:00']);
  // All-day: the whole local day, also with a DATE end that is not included.
  const [a, b] = events(cal(ev('DTSTART;VALUE=DATE:20270126', 'DTEND;VALUE=DATE:20270128', 'SUMMARY:Trip\\, two days')), Y27, JUNE, 'Home', 'Asia/Kolkata');
  assert.deepEqual([a.title, a.allDay, a.start, a.end, b], ['Trip, two days', true, '2027-01-25T18:30:00.000Z', '2027-01-27T18:29:59.000Z', undefined]);
  // Every other week, last day of the month, every year, a duration, a cancelled one, an unknown zone with its own offset, a folded line and a meeting link.
  assert.deepEqual(starts(cal(ev('DTSTART:20270101T100000Z', 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3'))), ['2027-01-01T10:00', '2027-01-15T10:00', '2027-01-29T10:00']);
  assert.deepEqual(starts(cal(ev('DTSTART:20261231T100000Z', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1'))).slice(0, 3), ['2027-01-31T10:00', '2027-02-28T10:00', '2027-03-31T10:00']);
  assert.deepEqual(starts(cal(ev('DTSTART;VALUE=DATE:19990214', 'RRULE:FREQ=YEARLY'))), ['2027-02-13T18:30']);
  assert.deepEqual(starts(cal(ev('DTSTART:20270201T100000Z', 'STATUS:CANCELLED'))), []);
  const odd = events(cal('BEGIN:VTIMEZONE\r\nTZID:Room Zone\r\nBEGIN:STANDARD\r\nDTSTART:16010101T000000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0200\r\nEND:STANDARD\r\nEND:VTIMEZONE', ev('DTSTART;TZID=Room Zone:20270201T100000', 'DURATION:PT1H30M', 'SUMMARY:Long\r\n  name', 'DESCRIPTION:Join https://meet.google.com/abc-defg-hij.\\nBye')), Y27, JUNE, 'Work')[0];
  assert.deepEqual([odd.title, odd.start, odd.end, odd.url], ['Long name', '2027-02-01T08:00:00.000Z', '2027-02-01T09:30:00.000Z', 'https://meet.google.com/abc-defg-hij']);
  assert.throws(() => events('<html>', Y27, JUNE, 'x'));
});

test('a calendar link is read, kept to itself, and removed', async () => {
  let page = cal(ev(`DTSTART;VALUE=DATE:${today.replaceAll('-', '')}`, 'SUMMARY:Open day'));
  const web = http.createServer((req, res) => (req.url === '/away' ? res.writeHead(302, { Location: 'http://localhost:1/x.ics' }).end() : res.end(page))).listen(0, '127.0.0.1'); await new Promise((r) => web.once("listening", r)); web.unref();
  const s = await start((put) => put('vault/x.md', ''), fakes), home = `http://127.0.0.1:${web.address().port}`;
  for (const url of ['http://example.com/a.ics', 'file:///etc/passwd', 'x', undefined, `${home}/away`]) assert.ok((await s.post('/api/calendar-link', { url, name: 'Bad' })).status >= 400, url);
  assert.equal((await s.post('/api/calendar-link', { url: `${home}/secret-123.ics`, name: 'Work' })).json.found, 1);
  let state = await s.get('/api/state'); assert.ok(!state.text.includes('secret-123'));
  assert.deepEqual([state.json.calendar.status, state.json.events[0].title, state.json.events[0].calendar], ['ok', 'Open day', 'Work']);
  page = '<html>sign in</html>'; await s.post('/api/calendar-refresh', {});
  const list = await until(async () => { const { calendar: c, events: e } = await s.state(); return c.links[0].error && [c.links[0].error, e.length]; }); assert.match(list[0], /does not lead to a calendar/); assert.equal(list[1], 1);   // the last good events stay
  assert.equal((await s.post('/api/calendar-link-remove', { id: (await s.state()).calendar.links[0].id })).status, 200);
  assert.equal((await s.state()).events.length, 0); web.close();
});

test('first start makes a small notes folder, and another folder keeps its own notes', async () => {
  const s = await start((put) => { put('mine/🏠 TODAY.md', 'my own words'); put('home/code/app/a.js', ''); }, (root) => ({ VAULT: '', PROJECTS: '', HOME: path.join(root, 'home'), USERPROFILE: path.join(root, 'home') }));
  let state = await s.state(); assert.equal(state.setup.vault, path.join(s.root, 'home', 'Hideout Notes')); assert.equal(state.setup.done, false); assert.equal(state.tasks.week.length, 1); assert.equal(state.projects[0].name, 'app');
  assert.equal((await s.post('/api/task', { text: 'First target' })).status, 200); assert.ok((await s.state()).tasks.today.some((t) => t.text === 'First target'));
  assert.equal((await s.post('/api/setup', { vault: path.join(s.root, 'nothing here') })).status, 404);
  assert.equal((await s.post('/api/setup', { vault: path.join(s.root, 'mine'), projects: '', leetcode: 'some-one' })).status, 200);
  state = await s.state(); assert.deepEqual([state.setup.vault, state.setup.leetcode, state.setup.done], [path.join(s.root, 'mine'), 'some-one', true]);
  assert.equal(String(s.read('mine/🏠 TODAY.md')), 'my own words'); assert.ok(state.notes.every((n) => !n.path.includes('\\')) && state.notes.length === 4);
});

test('Windows: reminders are kept here and ring once they are due', { skip: !WIN }, async () => {
  const s = await start((put) => put('vault/x.md', ''), fakes), soon = new Date(Date.now() - 60_000), t = `${today}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`;
  await s.post('/api/app', { name: 'reminders', on: true });
  assert.equal((await s.post('/api/reminder-add', { title: 'Call the dentist', due: t })).status, 200); await s.post('/api/reminder-add', { title: 'Some day' });
  const { ring } = (await s.get('/api/now')).json; assert.deepEqual(ring.map((r) => r.title), ['Call the dentist']);
  await s.post('/api/reminder', { id: ring[0].id, done: true }); assert.deepEqual((await s.get('/api/now')).json.ring, []);
});
