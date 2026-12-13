// Emberline Tactics screenshots: serves game/ on localhost, opens each
// ?shot= scene in headless Chrome over CDP at exactly 1280x800, waits for
// window.__shotReady, and saves a JPEG under 256 KiB.
//   node shots.mjs
import { createReadStream, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = '/home/hatch/workspace/.tmp/chrome-test/chrome-linux64/chrome';
const PORT = 8897;
const DEBUG_PORT = 9222;
const WIDTH = 1280;
const HEIGHT = 800;
const MAX_BYTES = 262144;
const SHOTS = (await import('./shots.json', { with: { type: 'json' } })).default;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
};

const gameRoot = resolve(join(here, 'game'));
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let size;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
});

await new Promise((resolveListen) => server.listen(PORT, '127.0.0.1', resolveListen));
console.log(`serving game/ on http://127.0.0.1:${PORT}`);

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--user-data-dir=/tmp/emberline-shots-profile',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDebugger() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('Chrome DevTools did not come up');
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.id !== undefined && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(`${data.error.message} (code ${data.error.code})`));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
      }
    };
  }

  ready() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(`page exception: ${JSON.stringify(result.exceptionDetails)}`);
    return result.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function captureShot(cdp, query, name) {
  const url = `http://127.0.0.1:${PORT}/${query}`;
  await cdp.send('Page.navigate', { url });
  const deadline = Date.now() + 60000;
  let ready = false;
  while (Date.now() < deadline) {
    await sleep(200);
    try {
      ready = await cdp.evaluate('window.__shotReady === true');
    } catch {
      ready = false;
    }
    if (ready) break;
  }
  if (!ready) throw new Error(`${name}: __shotReady never became true at ${url}`);
  await sleep(400); // let the banner fade and the board settle
  const errors = cdp.events.filter(
    (e) => e.method === 'Runtime.exceptionThrown'
      || (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error'),
  );
  if (errors.length > 0) throw new Error(`${name}: page errors: ${JSON.stringify(errors).slice(0, 500)}`);
  const state = await cdp.evaluate('JSON.stringify({screen: window.__game.state().screen, round: window.__game.state().round, selected: window.__game.state().selectedId, target: window.__game.state().targetId})');
  console.log(`${name}: ${state}`);
  let quality = 88;
  for (;;) {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality });
    const bytes = Buffer.from(shot.data, 'base64');
    if (bytes.length <= MAX_BYTES || quality <= 45) {
      const path = join(here, 'screenshots', name);
      writeFileSync(path, bytes);
      console.log(`${name}: ${bytes.length} bytes (quality ${quality})`);
      return bytes.length;
    }
    quality -= 8;
  }
}

let exitCode = 0;
try {
  await waitForDebugger();
  const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target found');
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  for (const shot of SHOTS) {
    await captureShot(cdp, shot.query, shot.name);
  }
  cdp.close();
} catch (err) {
  console.error(`shots.mjs failed: ${err.message}`);
  exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
  server.close();
}
process.exit(exitCode);
