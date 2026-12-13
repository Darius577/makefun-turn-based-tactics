// Emberline Tactics playtest: drives the real game in headless Chrome
// over CDP — real mouse clicks on the board, real End Turn, real enemy
// phases — then scripted drives to the victory and defeat screens.
// Fails on any console error, exception, or failed network request.
//   node test.mjs
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = '/home/hatch/workspace/.tmp/chrome-test/chrome-linux64/chrome';
const PORT = 8898;
const DEBUG_PORT = 9223;
const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
console.log(`serving game/ on http://127.0.0.1:${PORT}`);

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--user-data-dir=/tmp/emberline-test-profile',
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

  async clickAt(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  close() {
    this.ws.close();
  }
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

async function waitFor(cdp, expr, timeoutMs = 30000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let ok = false;
    try {
      ok = await cdp.evaluate(expr);
    } catch { ok = false; }
    if (ok) return true;
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${label}: ${expr}`);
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
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=${SEED}` });
  await waitFor(cdp, 'typeof window.__game !== "undefined"', 20000, 'game boot');

  const state = () => cdp.evaluate('window.__game.state()');
  const rect = await cdp.evaluate('(() => { const r = document.getElementById("game").getBoundingClientRect(); return { left: r.left, top: r.top, scale: r.width / 820 }; })()');
  const clickTile = async (x, y) => {
    const c = await cdp.evaluate(`window.__game.tileCenter(${x}, ${y})`);
    await cdp.clickAt(rect.left + c.x * rect.scale, rect.top + c.y * rect.scale);
    await sleep(150);
  };

  console.log('== title & start ==');
  check('title screen visible', await cdp.evaluate('!document.getElementById("titleScreen").classList.contains("hidden")'));
  await cdp.evaluate('document.getElementById("btnStart").click()');
  await sleep(300);
  let s = await state();
  check('game starts on Start', s.screen === 'playing', JSON.stringify(s.screen));
  check('7 units deployed (3 player, 4 enemy)', s.units.length === 7
    && s.units.filter((u) => u.side === 'player').length === 3
    && s.units.filter((u) => u.side === 'enemy').length === 4);
  check('turn order lists 7 units', await cdp.evaluate('document.querySelectorAll("#turnOrder li").length === 7'));
  check('units have HP/move/range', s.units.every((u) => u.hp > 0 && u.move >= 2 && u.range >= 1));
  check('round 1, player phase', s.round === 1 && s.phase === 'player');

  console.log('== select, move, keyboard ==');
  const ranger = s.units.find((u) => u.classKey === 'ranger');
  await clickTile(ranger.x, ranger.y);
  s = await state();
  check('click selects the ranger', s.selectedId === ranger.id, JSON.stringify(s.selectedId));
  check('unit card shows ranger', await cdp.evaluate('document.getElementById("unitCard").textContent.includes("Sable")'));
  await clickTile(3, 1);
  s = await state();
  const rangerAfter = s.units.find((u) => u.id === ranger.id);
  check('click on a blue tile moves the ranger', rangerAfter.x === 3 && rangerAfter.y === 1, JSON.stringify({ x: rangerAfter.x, y: rangerAfter.y }));
  check('ranger marked moved', rangerAfter.moved === true);
  await cdp.evaluate('window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }))');
  await sleep(150);
  s = await state();
  check('Tab cycles to the next warden', s.selectedId !== ranger.id, JSON.stringify(s.selectedId));

  console.log('== aim, preview, attack ==');
  const thrower = s.units.find((u) => u.classKey === 'thrower');
  await cdp.evaluate(`window.__game.debug.teleport(${ranger.id}, 8, 2)`);
  await cdp.evaluate(`window.__game.select(${ranger.id})`);
  await sleep(150);
  await clickTile(thrower.x, thrower.y); // first click: preview
  s = await state();
  check('first click previews the shot', s.targetId === thrower.id, JSON.stringify(s.targetId));
  check('damage preview shows hit % and damage', await cdp.evaluate('(() => { const el = document.querySelector("#unitCard .preview"); return el && /Hit \\d+%/.test(el.textContent) && /damage/.test(el.textContent); })()'));
  const attacksBefore = s.stats.attacks;
  await clickTile(thrower.x, thrower.y); // second click: fire
  s = await state();
  check('second click fires the shot', s.stats.attacks === attacksBefore + 1, JSON.stringify(s.stats));
  check('log records the shot or the miss reason', await cdp.evaluate('document.getElementById("combatLog").textContent.length > 0'));

  console.log('== end turn & enemy phase ==');
  await cdp.evaluate('document.getElementById("btnEndTurn").click()');
  await waitFor(cdp, 'window.__game.state().phase === "player" && window.__game.state().round === 2', 30000, 'round 2');
  s = await state();
  check('turn advances to round 2', s.round === 2 && s.phase === 'player');
  check('player flags reset for the new round', s.units.filter((u) => u.side === 'player' && u.alive).every((u) => !u.moved && !u.acted));

  console.log('== drive to victory ==');
  const lastEnemy = s.units.find((u) => u.side === 'enemy' && u.alive);
  await cdp.evaluate(`window.__game.debug.spareOnly(${lastEnemy.id})`);
  await cdp.evaluate(`window.__game.debug.setHp(${lastEnemy.id}, 1)`);
  let won = false;
  for (let round = 0; round < 6 && !won; round += 1) {
    await cdp.evaluate(`window.__game.debug.teleport(${ranger.id}, 8, 2)`);
    await cdp.evaluate(`window.__game.select(${ranger.id})`);
    await sleep(150);
    s = await state();
    const foe = s.units.find((u) => u.id === lastEnemy.id);
    if (!foe || !foe.alive) { won = true; break; }
    await clickTile(foe.x, foe.y);
    await clickTile(foe.x, foe.y);
    await sleep(200);
    s = await state();
    if (s.screen === 'victory') { won = true; break; }
    await cdp.evaluate('document.getElementById("btnEndTurn").click()');
    await waitFor(cdp, 'window.__game.state().phase === "player" || window.__game.state().screen !== "playing"', 30000, 'next player phase');
    s = await state();
    if (s.screen === 'victory') won = true;
  }
  s = await state();
  check('victory screen appears', s.screen === 'victory' && s.result?.win === true, JSON.stringify(s.screen));
  check('victory overlay is shown', await cdp.evaluate('!document.getElementById("endScreen").classList.contains("hidden") && document.getElementById("endTitle").textContent.includes("VICTORY")'));

  console.log('== drive to defeat ==');
  await cdp.evaluate('window.__game.restart()');
  await sleep(300);
  s = await state();
  check('restart returns to round 1', s.screen === 'playing' && s.round === 1);
  const warden = s.units.find((u) => u.classKey === 'warden');
  await cdp.evaluate(`window.__game.debug.sparePlayerOnly(${warden.id})`);
  await cdp.evaluate(`window.__game.debug.teleport(${warden.id}, 8, 4)`);
  await cdp.evaluate(`window.__game.debug.setHp(${warden.id}, 1)`);
  let lost = false;
  for (let round = 0; round < 8 && !lost; round += 1) {
    await cdp.evaluate('document.getElementById("btnEndTurn").click()');
    await waitFor(cdp, 'window.__game.state().screen !== "playing" || window.__game.state().phase === "player"', 30000, 'enemy phase done');
    s = await state();
    if (s.screen === 'defeat') { lost = true; break; }
  }
  s = await state();
  check('defeat screen appears', s.screen === 'defeat' && s.result?.win === false, JSON.stringify(s.screen));
  check('defeat overlay is shown', await cdp.evaluate('!document.getElementById("endScreen").classList.contains("hidden") && document.getElementById("endTitle").textContent.includes("DEFEAT")'));

  console.log('== page health ==');
  const badEvents = cdp.events.filter((e) => {
    if (e.method === 'Runtime.exceptionThrown') return true;
    if (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error') return true;
    if (e.method === 'Network.loadingFailed') return true;
    if (e.method === 'Network.responseReceived' && e.params?.response?.status >= 400) return true;
    return false;
  });
  check('zero console errors / exceptions / failed requests', badEvents.length === 0, JSON.stringify(badEvents).slice(0, 400));
  cdp.close();
} catch (err) {
  console.error(`test.mjs failed: ${err.message}`);
  failed += 1;
  exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
  server.close();
}
console.log(`\ntest.mjs: ${passed} passed, ${failed} failed`);
if (failed > 0) exitCode = 1;
process.exit(exitCode);
