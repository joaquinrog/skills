// Checks the real page in a headless browser: node tests/navegador.mjs <page.html> [browser program]
// Not part of "node --test": it needs Edge, Chrome or Chromium, and Node 22 or newer.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const [page, program = '/usr/bin/microsoft-edge'] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-browser-')), port = 9300 + Math.floor(Math.random() * 90), sleep = ms => new Promise(r => setTimeout(r, ms));
const proc = spawn(program, ['--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 50 && !tabs; i++) { await sleep(200); tabs = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => null); }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
let id = 0; const wait = new Map(), requests = [], errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d.result); wait.delete(d.id); } else if (d.method === 'Network.requestWillBeSent') requests.push(d.params.request.url); else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.text); else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text); };
const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true })).result.value;
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(120); };
const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, windowsVirtualKeyCode: code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }); await sleep(120); };
const idx = () => ev('Player.idx');
try {
  for (const d of ['Page', 'Runtime', 'Network', 'Log']) await send(d + '.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await send('Page.navigate', { url: 'file://' + path.resolve(page) + '?demo=1' }); await sleep(1200);
  const last = (await ev('Player.ids')).length - 1;
  await ev("document.querySelector('#quietBtn').click()"); await sleep(150); assert.equal(await idx(), 1, 'starts');
  await click(300, 500); assert.equal(await idx(), 2, 'a tap goes on');
  await click(40, 500); assert.equal(await idx(), 1, 'a tap on the left goes back');
  await key('ArrowRight', 39); assert.equal(await idx(), 2, 'right arrow'); await key('ArrowLeft', 37); assert.equal(await idx(), 1, 'left arrow');
  await key('p', 80); assert.ok(await ev("document.querySelector('#stage').classList.contains('paused')"), 'p pauses'); await key('p', 80);
  await ev("Player.go(Player.ids.indexOf('hours'))"); const at = await idx();
  await ev("document.querySelector('.slide.active .opt').click()"); assert.ok(await ev("document.querySelector('.slide.active').classList.contains('answered')"), 'the game answers'); assert.equal(await idx(), at);
  await click(300, 780); assert.equal(await idx(), at + 1, 'and goes on');
  await ev("Player.go(1)"); await sleep(10600); assert.equal(await idx(), 2, 'advances alone');
  await ev("Player.go(Player.ids.indexOf('agent'))");
  const bars = await ev("[...document.querySelectorAll('.lane')].map(l => ({ got: l.firstChild.offsetWidth / l.offsetWidth, n: +l.nextElementSibling.textContent.replace(/\\D/g, '') }))");
  for (const b of bars) assert.ok(Math.abs(b.got - b.n / bars[0].n) < .02, `the bar of ${b.n} is as long as its messages: ${b.got}`);
  await ev(`Player.go(${last})`); await sleep(1500);
  await ev("document.querySelector('#saveBtn').click()"); await sleep(1500);
  const png = fs.readdirSync(dir).find(f => /^agents-wrapped-.*\.png$/.test(f)); assert.ok(png, 'the card is saved');
  const b = fs.readFileSync(path.join(dir, png)); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1080, 1920]);
  if (process.env.CARD) fs.copyFileSync(path.join(dir, png), process.env.CARD);
  // Without a graphics card there are no waves, and the agent's name must still be readable.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl' ? null : g.call(this, t, ...a); };" });
  await send('Page.navigate', { url: 'file://' + path.resolve(page) + '?demo=1' }); await sleep(1000);
  assert.equal(await ev("getComputedStyle(document.querySelector('.slide.agent .wide')).color"), 'rgb(205, 245, 92)', 'the agent can be read without waves');
  const out = requests.filter(u => !/^(file|data|blob|about):/.test(u));
  assert.deepEqual(out, [], 'asks nothing of the internet'); assert.deepEqual(errors, []);
  console.log(`bien: ${last + 1} láminas, tarjeta de 1080x1920, ${requests.length} cargas y 0 a internet`);
} finally { ws.close(); proc.kill(); await sleep(500); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
