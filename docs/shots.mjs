// node docs/shots.mjs <browser program> <address> <folder> [scene]   Takes a picture of every page, for the README and for checks on Windows.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [browser, address, folder, scene = 'paper'] = process.argv.slice(2), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hideout-shots-'));
fs.mkdirSync(folder, { recursive: true });
const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--window-size=1440,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((yes, no) => { let t = ''; child.stderr.on('data', (d) => { const m = /127\.0\.0\.1:(\d+)/.exec(t += d); if (m) yes(m[1]); }); child.on('exit', () => no(new Error('The browser stopped.'))); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const open = new Map(), errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) open.get(m.id)?.(m.result); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), js = (expression) => send('Runtime.evaluate', { expression, awaitPromise: true });
await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: address }); await wait(5000); await js(`hideout.scene('${scene}')`);
for (const name of ['Today', 'Calendar', 'College', 'Training', 'Confidants', 'Notes', 'Napkin']) {
  await js(`hideout.go('${name}'); document.querySelectorAll('#stage details').forEach((d) => { d.open = true; })`); await wait(1500);
  const { cssContentSize: size } = await send('Page.getLayoutMetrics'), tall = name === 'Today' ? 900 : Math.min(2400, Math.max(900, size.height));
  fs.writeFileSync(path.join(folder, `${name.toLowerCase()}.png`), Buffer.from((await send('Page.captureScreenshot', { captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: tall, scale: 1 } })).data, 'base64'));
}
console.log(errors.length ? errors.join('\n') : 'No errors on the page.');
child.kill(); child.on('exit', () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the system clears it */ } process.exit(errors.length ? 1 : 0); });
