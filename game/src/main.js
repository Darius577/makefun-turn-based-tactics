// Bootstrap: read ?seed= and ?shot=, wire the board, the sidebar and the
// keyboard, run the render loop, and expose window.__game for tests and
// screenshots. No network, no libraries — canvas plus vanilla JS.
import { createGame, startGame, restartGame, endTurn, useAbility, boardSnapshot, selectedUnit, unitById, targetOrAttack, selectUnit } from './state.js';
import { render, tileCenter } from './render.js';
import { initUI, updateUI } from './ui.js';
import { initInput } from './input.js';
import { playSound, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (Date.now() % 2147483647);
const shot = params.get('shot');

const game = createGame(seed);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function note(message) {
  game.log.push(message);
  if (game.log.length > 40) game.log.shift();
  game.version += 1;
}

initUI({
  onStart: () => startGame(game),
  onRestart: () => restartGame(game),
  onEndTurn: () => { endTurn(game); },
  onMute: () => { toggleMute(); game.version += 1; },
  onAbility: () => {
    const res = useAbility(game);
    if (!res.ok && res.message) note(res.message);
  },
  onAttack: () => {
    const unit = selectedUnit(game);
    const target = game.targetId !== null ? unitById(game, game.targetId) : null;
    if (unit && target) targetOrAttack(game, target);
  },
});

initInput(canvas, game, { onNote: note, onMute: () => { toggleMute(); game.version += 1; } });

// Drain the game's sound queue every frame.
function drainSounds() {
  while (game.sounds.length > 0) playSound(game.sounds.shift());
}

let shotApplied = false;
function frame(now) {
  if (shot && !shotApplied) {
    shotApplied = true;
    applyShot(game, shot);
  }
  drainSounds();
  render(ctx, game, now);
  updateUI(game);
  if (shot && shotApplied && !window.__shotReady) {
    // Two frames after the scene is set, the board is drawn and stable.
    if (!frame.count) frame.count = 0;
    frame.count += 1;
    if (frame.count >= 3) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test and screenshot hooks. Debug helpers drive the real game logic;
// they never edit the screen or the log directly.
window.__game = {
  state: () => boardSnapshot(game),
  tileCenter: (x, y) => tileCenter(x, y),
  start: () => startGame(game),
  restart: () => restartGame(game),
  endTurn: () => endTurn(game),
  select: (id) => {
    const u = unitById(game, id);
    if (!u) return { ok: false };
    return selectUnit(game, u);
  },
  debug: {
    // Move a unit straight to a tile (used to fast-forward playthroughs).
    teleport: (id, x, y) => {
      const u = unitById(game, id);
      if (!u) return false;
      u.x = x; u.y = y; game.version += 1;
      return true;
    },
    // Set a unit's HP (used to stage a near-win / near-loss).
    setHp: (id, hp) => {
      const u = unitById(game, id);
      if (!u) return false;
      u.hp = hp; u.alive = hp > 0; game.version += 1;
      return true;
    },
    // Kill every enemy except the given id (victory drive).
    spareOnly: (id) => {
      for (const u of game.units) {
        if (u.side === 'enemy' && u.id !== id) { u.hp = 0; u.alive = false; }
      }
      game.version += 1;
      return true;
    },
    // Kill every player except the given id (defeat drive).
    sparePlayerOnly: (id) => {
      for (const u of game.units) {
        if (u.side === 'player' && u.id !== id) { u.hp = 0; u.alive = false; }
      }
      game.version += 1;
      return true;
    },
    // Force the round counter (round-limit defeat drive).
    setRound: (n) => { game.round = n; game.version += 1; return true; },
  },
};
