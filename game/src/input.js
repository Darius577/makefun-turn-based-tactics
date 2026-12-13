// Input: mouse clicks on the board and the keyboard.
// Click a warden to select it, a blue tile to move, a red-ringed enemy
// to aim (click again to fire), a green-ringed ally to heal.
import { tileFromPoint } from './render.js';
import {
  canAct, unitAt, selectUnit, moveSelectedTo, targetOrAttack, mendTarget,
  deselect, endTurn, currentUnit, selectedUnit,
} from './state.js';

export function initInput(canvas, game, callbacks) {
  canvas.addEventListener('click', (ev) => {
    if (game.screen !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
    const tile = tileFromPoint(px, py);
    if (!tile) return;
    handleTileClick(game, tile, callbacks);
  });

  window.addEventListener('keydown', (ev) => {
    if (game.screen === 'title') {
      if (ev.key === 'Enter' || ev.key === ' ') callbacks.onStart();
      return;
    }
    if (game.screen === 'victory' || game.screen === 'defeat') {
      if (ev.key === 'Enter' || ev.key === 'r' || ev.key === 'R') callbacks.onRestart();
      return;
    }
    if (!canAct(game)) return;
    if (ev.key === 'Tab') {
      ev.preventDefault();
      cycleUnit(game);
    } else if (ev.key === 'Escape') {
      deselect(game);
    } else if (ev.key === 'e' || ev.key === 'E') {
      endTurn(game);
    } else if (ev.key === 'm' || ev.key === 'M') {
      callbacks.onMute();
    }
  });
}

function handleTileClick(game, tile, callbacks) {
  const clicked = unitAt(game, tile.x, tile.y);
  // Mend targeting takes priority.
  if (game.abilityMode === 'mend' && clicked && clicked.side === 'player') {
    const res = mendTarget(game, clicked);
    if (!res.ok && res.message) callbacks.onNote(res.message);
    return;
  }
  if (clicked && clicked.side === 'player') {
    selectUnit(game, clicked);
    return;
  }
  if (clicked && clicked.side === 'enemy') {
    const res = targetOrAttack(game, clicked);
    if (!res.ok && res.message) callbacks.onNote(res.message);
    return;
  }
  // Empty tile: move the selected unit there.
  const res = moveSelectedTo(game, tile.x, tile.y);
  if (!res.ok && res.message) callbacks.onNote(res.message);
}

function cycleUnit(game) {
  const players = game.units.filter((u) => u.alive && u.side === 'player');
  if (players.length === 0) return;
  const cur = selectedUnit(game);
  const idx = cur ? players.findIndex((u) => u.id === cur.id) : -1;
  const next = players[(idx + 1) % players.length];
  selectUnit(game, next);
}

export { currentUnit };
