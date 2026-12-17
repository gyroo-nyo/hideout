// node demo.mjs <new empty folder>   Makes an invented data set and prints the env vars to run the server on it.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

if (!process.argv[2]) { console.error('Usage: node demo.mjs <new empty folder>'); process.exit(1); }
const root = path.resolve(process.argv[2]);
if (fs.existsSync(root) && fs.readdirSync(root).length) { console.error(`${root} is not empty.`); process.exit(1); }

const DAY = 86_400_000, now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (days, h = 12, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m);
const nice = (d) => `${d.toLocaleDateString('en-GB', { weekday: 'long' })}, ${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getFullYear()}`;
const localISO = (d) => {
  const off = -d.getTimezoneOffset(), abs = Math.abs(off);
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00${off < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
};
const tableDate = (d) => `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getFullYear()}`;
const put = (rel, text, when) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text, null, 1));
  if (when) fs.utimesSync(file, when, when);
};
// Same "random" numbers every run, so screenshots can be repeated.
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- vault ----------
const dailyNote = (d, three, done, extra = '') => `# 📅 ${nice(d)}\n\n← [[🏠 TODAY]]\n\n## 🎯 Today's 3 (pick from the weekly mission)\n${three}\n\n` +
  `## 🔁 Every day\n- [${done[0]}] 1 h focused block done (phone away)\n- [${done[1]}] 30 min coding with **AI off**\n- [${done[2]}] 1 line in the log below\n\n` +
  `## 📝 Log\n- **Did:** \n- **Learned:** \n- **Stuck on:** \n- **Tomorrow:** \n${extra}`;
put('vault/Templates/Daily.md', dailyNote(now, '- [ ] \n- [ ] \n- [ ] ', [' ', ' ', ' ']).replace(nice(now), '{{date:dddd, D MMM YYYY}}'));
put(`vault/📓 Daily/${ymd(now)}.md`, dailyNote(now,
  '- [x] Sketch the lantern level on paper\n- [ ] Solve two graph problems · 40 min · [[Algorithm Log]]\n- [ ] Write the [release checklist](https://example.com/checklist) for Paperboat',
  ['x', ' ', ' '], '\n## 💭 Captures\n- 08:42 Idea: a map that folds like origami\n- 13:15 Ask Robin about the spare microphone\n'));
for (let i = 1; i <= 6; i++) {
  put(`vault/📓 Daily/${ymd(at(-i))}.md`, dailyNote(at(-i), '- [x] Read one chapter\n- [x] Fix one small bug\n- [ ] Tidy the desk', ['x', i % 2 ? 'x' : ' ', 'x']), at(-i, 21));
}
put('vault/🏠 TODAY.md', `# 🏠 TODAY\n\n## ⚡ THIS WEEK'S MISSION\n> Week 5\n\n- [x] Finish the Paperboat title screen\n- [ ] Record a one-minute demo of Tidepool ([[Tidepool Plan]])\n- [ ] Three graph problems without hints ([[Algorithm Log]])\n- [ ] Sunday: weekly review\n\n---\n\n## 🗺️ ONLY THESE MATTER\n- [[Tidepool Plan]]\n`, at(-1, 20));
put('vault/🧭 Plan/🎯 Where to Apply.md', `# 🎯 Where to Apply\n\n## ⏭️ Next up\n- [x] Northwind Games: tools intern [Page](https://example.com/northwind)\n` +
  `- [ ] Fernhill Labs: junior app developer, remote [Listing](https://example.com/fernhill)\n- [ ] Blue Kettle Studio: summer intern [Listing](https://example.com/kettle) [Team](https://example.com/kettle/team)\n` +
  `- [ ] Saltmarsh Software: send the Tidepool demo [Site](https://example.com/saltmarsh)\n- [ ] Papercrane Collective: short cold email\n\n## 📅 Programs with dates\n| When | What | Link |\n|---|---|---|\n` +
  `| **${tableDate(at(9))}** | **Winter Game Jam**: teams of two | [Site](https://example.com/jam) |\n| ${tableDate(at(24))} | Fernhill scholarship form | |\n` +
  `| **${tableDate(at(47))}** | **Student App Prize**: top priority | [Site](https://example.com/prize) |\n`, at(-2, 18));
put('vault/🧭 Plan/Tidepool Plan.md', '# Tidepool Plan\n\nA calm app that shows the next low tide.\n\n- Keep it to one screen\n- Works offline\n', at(-1, 17));
put('vault/🧭 Plan/Paperboat Ideas.md', '# Paperboat Ideas\n\n- Rain changes the current\n- Lanterns mark safe water\n', at(-3, 16));
put('vault/⚔️ Training/⚔️ DSA Training Log.md', '# DSA log\n\n| # | Problem | Difficulty | Status |\n|---|---|---|---|\n| – | LeetCode Username | demo-user | |\n| 1 | Two Sum | Easy | ✅ |\n| 2 | Binary Tree Level Order | Medium | ⬜ |\n| 3 | Kth Largest Element | Medium | ⬜ |\n', at(-1, 19));
put('vault/⚔️ Training/Algorithm Log.md', '# Algorithm Log\n\n| Problem | Again? |\n|---|---|\n| Shortest path in a grid | yes |\n| Count the islands | no |\n', at(-1, 19));
put('vault/⚔️ Training/Lifting Notes.md', '# Lifting Notes\n\nAdd 2.5 kg when all sets feel easy.\n', at(-4, 19));

// ---------- habits, gym, own events ----------
// [name, stat, chance of a done day, current streak]
const habits = [
  ['Read 20 pages', 'knowledge', 0.85, 23], ['Two practice problems', 'knowledge', 0.6, 4], ['Cold shower', 'guts', 0.7, 9],
  ['Post one thing in public', 'guts', 0.4, 2], ['Code with AI off', 'proficiency', 0.8, 12], ['Call or message a friend', 'kindness', 0.65, 6],
  ['No phone in bed', 'charm', 0.55, 3], ['Skin care and a tidy desk', 'charm', 0.75, 16],
].map(([name, stat, chance, streak], i) => {
  const days = [];
  for (let d = 59; d >= 0; d--) {
    const doneToday = d > 0 || i % 2 === 0; // half are still open today
    if (doneToday && (d <= streak || (d !== streak + 1 && random() < chance))) days.push(ymd(at(-d)));
  }
  return { id: `h${i + 1}`, name, stat, days };
});
const lifts = { push: 'bench 50x8, overhead press 30x8', pull: 'rows 45x10, pull-ups 3x6', legs: 'squat 70x5, calf raises', cardio: '5 km easy run', rest: 'stretching' };
const plan = ['push', 'pull', 'legs', 'cardio', 'push', 'pull', 'legs', 'rest'];
const gym = Array.from({ length: 25 }, (_, i) => {
  const type = plan[i % plan.length];
  return { id: `g${i + 1}`, date: ymd(at(-Math.round((24 - i) * 2.3) - 1)), type, weight: Number((68 + i * 0.09 + random() * 0.6).toFixed(1)), note: lifts[type] };
});
const event = (id, title, day, h, m, minutes, calendar, extra = {}) => ({
  id, title, start: localISO(at(day, h, m)), end: localISO(at(day, h, m + minutes)), allDay: false, calendar, location: '', url: '', ...extra,
});
const allDay = (id, title, day, calendar) => event(id, title, day, 0, 0, 24 * 60 - 1, calendar, { allDay: true });
// Two weeks of daily numbers, the last one still half done.
const log = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [ymd(at(i - 13)), i === 13 ? { sleep: 7.25, water: 3, protein: 55, dsa: 1, focus: 50, energy: 4 }
  : { sleep: 6 + i % 5 / 2, water: 4 + i % 5, protein: 80 + i % 6 * 10, dsa: i % 4, focus: 25 * (i % 5), energy: 2 + i * 3 % 4 }]));
const problems = [['Number of Islands', -4, 1, 0], ['Invert Binary Tree', -1, 0, 0], ['Course Schedule', -9, 2, 3], ['Two Sum', -40, 4, null]]
  .map(([name, solved, step, due], i) => ({ id: `p${i + 1}`, name, solvedOn: ymd(at(solved)), step, due: due === null ? null : ymd(at(due)) }));
const college = { before: { 'Operating Systems': [18, 26, ymd(at(-7))], Databases: [22, 25, ymd(at(-7))], Networks: [11, 12, ymd(at(-7))] }, marks: {}, end: ymd(at(60)), holidays: { [ymd(at(1))]: 'Sports day' }, classes: [1, 2, 3, 4, 5, 6].flatMap((day) => [['09:00', '09:50', 'Databases', 'Room 204'], ['11:00', '11:50', 'Operating Systems', 'Room 101'], ['14:00', '15:40', 'Networks', 'Lab 3']]
  .map(([from, to, name, room]) => ({ day, from, to, name, room, id: `${day}-${from}-${name.toLowerCase()}` }))) };
for (let i = 1; i < 6; i++) for (const c of college.classes.filter((x) => x.day === at(-i).getDay())) (college.marks[ymd(at(-i))] ??= {})[c.id] = { name: c.name, went: random() > 0.25 };
const apps = { leetcode: { since: Math.floor(at(0, 0) / 1000) }, github: true, mail: true, music: true, reminders: true, focusList: 'Deep focus' };
put('data/state.json', { habits, gym, log, problems, college, apps, events: [
  event('own1', 'Deep work: Paperboat', 0, 18, 0, 90, 'Hideout'),
  event('own2', 'Plan next week', 3, 19, 0, 45, 'Hideout'),
] });
put('data/calendar.json', { status: 'ok', updatedAt: now.toISOString(), events: [
  event('e1', 'Algorithms lecture', -2, 10, 0, 60, 'College', { location: 'Room 204' }),
  event('e2', 'Dentist', -1, 16, 30, 30, 'Personal'),
  event('e3', 'Morning standup', 0, 9, 30, 15, 'Work', { url: 'https://meet.google.com/abc-defg-hij' }),
  event('e4', 'Design review with Robin', 0, 15, 0, 45, 'Work', { url: 'https://example.zoom.us/j/0000000000' }),
  event('e5', 'Morning standup', 1, 9, 30, 15, 'Work', { url: 'https://meet.google.com/abc-defg-hij' }),
  event('e6', 'Physics lab', 1, 14, 0, 120, 'College', { location: 'Lab 3' }),
  event('e7', 'Dinner with Sam', 2, 20, 0, 90, 'Personal', { location: 'Noodle House' }),
  allDay('e8', 'College holiday', 4, 'College'),
  event('e9', 'Mock interview', 5, 17, 0, 60, 'Work', { url: 'https://teams.microsoft.com/l/meetup-join/demo' }),
  allDay('e10', 'Winter Game Jam starts', 9, 'Personal'),
] });

// ---------- napkins ----------
const heap = { by: 'claude', asked: 'how does a heap pop?', on: `${ymd(at(-1))}T18:20`, title: 'Popping from a min-heap', idea: 'No parent is bigger than its children, so the smallest value is always at the top.', steps: [
  ['Start: the smallest value, 2, is at the top.', ['2', '4', '3', '9', '5', '8', '7'], [0]], ['Take out 2 and move the last value, 7, to the top. The tree has no gap, but the rule is broken now.', ['7', '4', '3', '9', '5', '8'], [0]],
  ['Swap 7 with its smaller child, 3. Taking 4 would put 4 above 3 and break the rule again.', ['3', '4', '7', '9', '5', '8'], [0, 2]], ['7 is smaller than 8, so we stop. One path down costs O(log n).', ['3', '4', '7', '9', '5', '8'], [2]]]
  .map(([say, cells, marks]) => ({ say, figure: { kind: 'array', cells, marks, heap: true } })), question: 'Pop once more. Which value goes to the top first?', answer: '8, because it is the last one. Then it sinks below 4.' };
put('vault/🧻 Napkins/Heaps.md', `---\nnapkin: demo0001\n---\n# Heaps\n\nA heap is a tree kept in an **array**. Use it when you need the smallest thing *again and again*.\n\nPush -> Sift up -> Done\n\n> Children of i are at 2i + 1 and 2i + 2\n\n## When I use it\n1. The k largest numbers\n2. Merging sorted lists\n3. Dijkstra\n\n- [x] Kth Largest Element\n- [ ] Merge k Sorted Lists\n\n> [!warning] Python\n> \`heapq\` is a min-heap. Push \`-x\` for a max-heap.\n\n| Action | Cost |\n|---|---|\n| push | O(log n) |\n| look | O(1) |\n\n\`\`\`python\nimport heapq\nheapq.heappush(h, 3)\n\`\`\`\n\n## ${heap.title}\n\`\`\`napkin\n${JSON.stringify(heap)}\n\`\`\`\n`);
const sum = { ...JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'docs/two-sum.json'))), on: `${ymd(at(0))}T10:05` };   // a real answer from Claude
put('vault/🧻 Napkins/Two Sum.md', `---\nnapkin: demo0002\n---\n# Two Sum\n\n\`\`\`napkin\n${JSON.stringify(sum)}\n\`\`\`\n`);
put('vault/🧻 Napkins/Tide formula.md', '# Tide formula\n\nMoon -> Pull -> High water\n', at(-2, 16));

// ---------- fake programs, so no real app is touched ----------
const bin = (name, code) => put(`bin/${name}.js`, code);   // the server runs these with Node
for (const name of ['osascript', 'powershell']) bin(name, `const all = process.argv.slice(2), i = all.findIndex((x) => /(mail|music)\\.(js|ps1)$/.test(x)), a = ['', '', ...all.slice(i)], fs = require('fs'), f = ${JSON.stringify(path.join(root, 'music.json'))};
if (/mail\\.(js|ps1)$/.test(a[2])) console.log(JSON.stringify({ open: true, unread: 12, list: [{ from: 'Robin Vale', subject: 'Notes from the design review' }, { from: 'Fernhill Labs', subject: 'Your application' }, { from: 'College office', subject: 'Exam form opens on Monday' }] }));
else { let p = true; try { p = JSON.parse(fs.readFileSync(f)); } catch {} if (a[3] === 'toggle') p = !p; if (a[3] === 'pause') p = false; if (a[3] === 'list') p = true; fs.writeFileSync(f, JSON.stringify(p)); fs.appendFileSync(f + '.log', a.slice(3).join(' ') + '\\n'); console.log(JSON.stringify({ open: true, playing: p, title: 'Slow Harbour', artist: 'The Lanterns', lists: ['Deep focus', 'Gym'] })); }`);
const hub = Array.from({ length: 28 }, (_, i) => ({ date: ymd(at(i - 27)), contributionCount: Math.max(0, Math.round(random() * 14 - 3)) }));
bin('gh', `console.log(JSON.stringify(process.argv.includes('notifications') ? Array(5).fill({}) : { data: { viewer: { contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: ${JSON.stringify(hub)} }] } } }, mine: { issueCount: 1 }, review: { issueCount: 2 }, issues: { issueCount: 0 } } }));`);
const reminders = [['Pay the hostel fee', ymd(at(-1)), false], ['Call the dentist', localISO(at(0, 17, 30)), true], ['Buy ink', '', false], ['Return the library book', ymd(at(2)), false]].map(([title, due, timed], i) => ({ id: `r${i}`, title, due, timed, list: 'Reminders', done: false }));
bin('open', `const fs = require('fs'), f = ${JSON.stringify(path.join(root, 'data/reminders.json'))}, a = process.argv.slice(2), i = a.indexOf('--args'), w = i < 0 ? [] : a.slice(i + 1); fs.appendFileSync(${JSON.stringify(path.join(root, 'opened.log'))}, a.join(' ') + '\\n');
if (a.some((x) => x.includes('HideoutReminders'))) { let r; try { r = JSON.parse(fs.readFileSync(f)); } catch { r = { status: 'ok', items: ${JSON.stringify(reminders)} }; } if (w[0] === 'done') r.items.find((x) => x.id === w[1]).done = w[2] === '1'; if (w[0] === 'add') r.items.push({ id: 'n' + r.items.length, title: w[1], due: w[2] === '-' ? '' : w[2], timed: w[2].includes('T'), list: 'Reminders', done: false }); fs.writeFileSync(f, JSON.stringify(r)); }`);
const slow = `const wait = Number(process.env.FAKE_WAIT || 1500); process.stdin.resume(); let q = ''; process.stdin.on('data', (d) => { q += d; }).on('end', () => setTimeout(() => {`;
bin('claude', `${slow} console.log(JSON.stringify({ is_error: false, structured_output: ${JSON.stringify({ ...heap, by: undefined, asked: undefined, on: undefined })} })); }, wait));`);
bin('codex', `${slow} require('fs').writeFileSync(process.argv[process.argv.indexOf('-o') + 1], ${JSON.stringify(JSON.stringify({ ...heap, by: undefined, asked: undefined, on: undefined, title: 'Astra on heaps' }))}); }, wait));`);

// ---------- agents ----------
[['Fix the lantern glow', 'paperboat', 'busy', 1], ['Write tide table tests', 'tidepool', 'busy', 3], ['Review the pull request', 'kitewire', 'idle', 18], ['Plan the next release', 'mosslight', 'idle', 52]]
  .forEach(([name, project, status, minutes], i) => put(`claude/sessions/demo-${i + 1}.json`, { name, cwd: `/demo/${project}`, status, updatedAt: now.getTime() - minutes * 60_000 }));
put('claude/history.jsonl', Array.from({ length: 60 }, (_, i) => `${JSON.stringify({ timestamp: +at(i - 59) })}\n`.repeat(Math.round(5 + random() * 60))).join(''));
put('codex/session_index.jsonl', ['Explain the tide formula', 'Rename the sound files', 'Compare two map layouts', 'Draft a short readme', 'Find the slow test']
  .map((thread_name, i) => JSON.stringify({ id: `t${i}`, thread_name, updated_at: at(-i, 11, i * 7).toISOString() })).join('\n') + '\n');

// ---------- projects ----------
put('gitconfig', '');
const subjects = ['Start the project', 'Add the first screen', 'Draw the icons', 'Save settings to disk', 'Fix a crash on launch', 'Make scrolling smoother', 'Add dark colors', 'Write the first tests', 'Clean up old code', 'Speed up loading', 'Add sound', 'Fix small typos'];
// [name, commits, days since the last commit, unsaved files]
for (const [name, commits, age, dirty] of [['paperboat', 12, 0, 3], ['tidepool', 10, 1, 1], ['kitewire', 8, 2, 0], ['mosslight', 9, 5, 0], ['inkwell-cli', 6, 11, 2], ['starling-maps', 7, 19, 0], ['tiny-orchard', 5, 33, 0], ['clockwork-notes', 4, 58, 0]]) {
  const dir = path.join(root, 'projects', name);
  fs.mkdirSync(dir, { recursive: true });
  // A made-up author, and none of this Mac's own git settings, signing or hooks.
  const git = (when, ...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore', env: {
    PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'), GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com',
    GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com', GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } });
  const last = new Date(now.getTime() - age * DAY - 40 * 60_000);
  git('', 'init', '-q', '-b', 'main');
  for (let i = 0; i < commits; i++) {
    const when = new Date(last.getTime() - (commits - 1 - i) * 2.5 * DAY);
    put(`projects/${name}/README.md`, `# ${name}\n\nAn invented demo project, step ${i + 1}.\n`, when);
    git('', 'add', '.');
    git(when.toISOString(), 'commit', '-q', '-m', subjects[i]);
  }
  for (let i = 0; i < dirty; i++) put(`projects/${name}/draft-${i + 1}.txt`, 'unsaved work\n', last);
}

// For a Mac or Linux terminal, or for PowerShell.
const WIN = process.platform === 'win32', quote = (s) => (WIN ? `'${s.replaceAll("'", "''")}'` : `'${s.replaceAll("'", "'\\''")}'`), set = (k, v) => `${WIN ? '$env:' : 'export '}${k}=${quote(v)}`;
console.log(Object.entries({ VAULT: 'vault', DATA: 'data', CLAUDE_HOME: 'claude', CODEX_HOME: 'codex', PROJECTS: 'projects', FAKE_BIN: 'bin' })
  .map(([k, v]) => set(k, path.join(root, v))).join('\n'));
const solvedNow = [{ title: 'Merge Two Sorted Lists', timestamp: String(Math.floor(now / 1000)) }, { title: 'Two Sum', timestamp: '1700000000' }];
console.log(set('LEETCODE_URL', `data:application/json,${encodeURIComponent(JSON.stringify({ data: { matchedUser: { submitStatsGlobal: { acSubmissionNum: [{ difficulty: 'All', count: 142 }] } }, recentAcSubmissionList: solvedNow } }))}`));
