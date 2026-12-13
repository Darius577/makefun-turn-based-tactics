// The game itself: state, turns, actions, win and loss.
// Player phase: each warden acts once (one move + one action), then the
// End Turn button hands the board to the enemy phase, where the raiders
// act on their own. Defeat every ash raider before round 12 ends.
import { Rng } from './random.js';
import { COLS, ROWS, inBounds, terrainAt, isBeaconAdjacent } from './terrain.js';
import { startingUnits, turnOrder } from './units.js';
import { reachableTiles, inAttackRange } from './movement.js';
import { resolveAttack, damagePreview } from './combat.js';
import { planEnemyTurn } from './ai.js';

export const ROUND_LIMIT = 12;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createGame(seed) {
  const game = {
    seed,
    rng: new Rng(seed),
    screen: 'title',
    round: 1,
    phase: 'player',
    units: startingUnits(),
    selectedId: null,
    targetId: null,
    abilityMode: null,
    log: [],
    floaters: [],
    banner: null,
    sounds: [],
    result: null,
    kills: 0,
    stats: { attacks: 0, hits: 0, misses: 0, damageDealt: 0, healed: 0 },
    busy: false,
    version: 0,
    actingEnemyId: null,
  };
  log(game, 'The ember wardens hold the ridge. Defeat all ash raiders before round 12.');
  return game;
}

export function touch(game) {
  game.version += 1;
}

export function log(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
  touch(game);
}

export function showBanner(game, text, sub) {
  game.banner = { text, sub: sub ?? '', born: Date.now() };
  touch(game);
}

function floater(game, x, y, text, color) {
  game.floaters.push({ x, y, text, color, born: Date.now(), life: 1400 });
  touch(game);
}

function sound(game, name) {
  game.sounds.push(name);
}

export function unitById(game, id) {
  return game.units.find((u) => u.id === id) ?? null;
}

export function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}

export function selectedUnit(game) {
  return game.selectedId === null ? null : unitById(game, game.selectedId);
}

export function canAct(game) {
  return game.screen === 'playing' && game.phase === 'player' && !game.busy;
}

// The unit the turn-order panel highlights right now.
export function currentUnit(game) {
  if (game.phase === 'enemy' && game.actingEnemyId !== null) return unitById(game, game.actingEnemyId);
  const order = turnOrder(game.units);
  return order.find((u) => u.side === 'player' && (!u.moved || !u.acted)) ?? order.find((u) => u.side === 'player') ?? null;
}

export function startGame(game) {
  game.screen = 'playing';
  game.round = 1;
  game.phase = 'player';
  showBanner(game, 'ROUND 1 — YOUR TURN', 'Move a warden, then strike. E ends the turn.');
  sound(game, 'start');
  touch(game);
}

export function restartGame(game) {
  const fresh = createGame(game.seed);
  Object.assign(game, fresh);
  game.screen = 'playing';
  showBanner(game, 'ROUND 1 — YOUR TURN', 'The ridge is yours again.');
  touch(game);
}

export function selectUnit(game, unit) {
  if (!canAct(game)) return { ok: false };
  if (!unit || !unit.alive || unit.side !== 'player') return { ok: false };
  game.selectedId = unit.id;
  game.targetId = null;
  game.abilityMode = null;
  sound(game, 'select');
  touch(game);
  return { ok: true };
}

export function deselect(game) {
  game.selectedId = null;
  game.targetId = null;
  game.abilityMode = null;
  touch(game);
}

export function moveSelectedTo(game, x, y) {
  if (!canAct(game)) return { ok: false, message: 'Not your turn.' };
  const unit = selectedUnit(game);
  if (!unit) return { ok: false, message: 'Select a warden first.' };
  if (unit.moved) return { ok: false, message: `${unit.shortName} already moved this round.` };
  if (!inBounds(x, y)) return { ok: false, message: 'Off the board.' };
  if (unitAt(game, x, y)) return { ok: false, message: 'That tile is occupied.' };
  const tiles = reachableTiles(unit, game.units);
  const tile = tiles.find((t) => t.x === x && t.y === y);
  if (!tile) return { ok: false, message: 'Too far — that tile is out of reach.' };
  const from = { x: unit.x, y: unit.y };
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  const t = terrainAt(x, y);
  log(game, `${unit.name} moves to (${x + 1},${y + 1}) — ${t.name}.`);
  sound(game, 'move');
  game.moveAnim = { unitId: unit.id, from, to: { x, y }, born: Date.now(), dur: 260 };
  touch(game);
  return { ok: true };
}

// First click on an enemy in range previews the shot; the second confirms it.
export function targetOrAttack(game, enemy) {
  if (!canAct(game)) return { ok: false, message: 'Not your turn.' };
  const unit = selectedUnit(game);
  if (!unit) return { ok: false, message: 'Select a warden first.' };
  if (unit.acted) return { ok: false, message: `${unit.shortName} already acted this round.` };
  if (!enemy || !enemy.alive || enemy.side !== 'enemy') return { ok: false, message: 'That is not an enemy.' };
  if (!inAttackRange(unit, enemy)) {
    return { ok: false, message: `${enemy.shortName} is out of range — move closer first.` };
  }
  if (game.targetId !== enemy.id) {
    game.targetId = enemy.id;
    const preview = damagePreview(unit, enemy);
    log(game, `Aim: ${unit.name} → ${enemy.shortName}: ${preview.chance}% to hit, ${preview.damage} dmg. Click again to fire.`);
    sound(game, 'aim');
    touch(game);
    return { ok: true, preview: true };
  }
  return attack(game, unit, enemy);
}

export function attack(game, attacker, defender) {
  const result = resolveAttack(attacker, defender, game.rng);
  game.stats.attacks += 1;
  attacker.acted = true;
  attacker.longshot = false;
  game.targetId = null;
  if (result.hit) {
    game.stats.hits += 1;
    game.stats.damageDealt += result.damage;
    defender.hp -= result.damage;
    if (defender.shielded) defender.shielded = false;
    floater(game, defender.x, defender.y, `−${result.damage}`, '#ffd166');
    log(game, `${attacker.name} hits ${defender.shortName} for ${result.damage} (${result.chance}%, rolled ${result.roll}).`);
    sound(game, 'hit');
    if (defender.hp <= 0) {
      defender.hp = 0;
      defender.alive = false;
      game.kills += 1;
      log(game, `${defender.shortName} falls! ${game.units.filter((u) => u.alive && u.side === 'enemy').length} raiders left.`);
      sound(game, 'kill');
      floater(game, defender.x, defender.y, 'DEFEATED', '#ff6b5e');
    }
  } else {
    game.stats.misses += 1;
    floater(game, defender.x, defender.y, 'MISS', '#9fb3c8');
    log(game, result.reason);
    sound(game, 'miss');
  }
  touch(game);
  checkEnd(game);
  return { ok: true, result };
}

// Abilities: Bulwark (defend, action), Longshot (prime, free), Mend (heal, action).
export function useAbility(game) {
  if (!canAct(game)) return { ok: false, message: 'Not your turn.' };
  const unit = selectedUnit(game);
  if (!unit || !unit.ability) return { ok: false, message: 'This unit has no ability.' };
  if (unit.abilityUsed) return { ok: false, message: `${unit.ability.name} is spent for this round.` };
  const key = unit.ability.key;
  if (key === 'bulwark') {
    if (unit.acted) return { ok: false, message: `${unit.shortName} already acted this round.` };
    unit.shielded = true;
    unit.abilityUsed = true;
    unit.acted = true;
    log(game, `${unit.name} raises Bulwark — the next hit is halved.`);
    floater(game, unit.x, unit.y, 'SHIELD', '#6fb7ff');
    sound(game, 'shield');
    touch(game);
    return { ok: true };
  }
  if (key === 'longshot') {
    unit.longshot = true;
    unit.abilityUsed = true;
    log(game, `${unit.name} primes Longshot — next shot +2 dmg, +1 range, ignores cover.`);
    floater(game, unit.x, unit.y, 'LONGSHOT', '#58c98a');
    sound(game, 'prime');
    touch(game);
    return { ok: true };
  }
  if (key === 'mend') {
    if (unit.acted) return { ok: false, message: `${unit.shortName} already acted this round.` };
    const allies = game.units.filter(
      (u) => u.alive && u.side === 'player' && u.id !== unit.id
        && Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) === 1 && u.hp < u.maxHp,
    );
    if (allies.length === 0) {
      return { ok: false, message: 'Mend needs a wounded ally standing next to Ilya.' };
    }
    game.abilityMode = 'mend';
    log(game, 'Mend ready — click a wounded ally next to Ilya.');
    sound(game, 'aim');
    touch(game);
    return { ok: true, targeting: true };
  }
  return { ok: false, message: 'Unknown ability.' };
}

export function mendTarget(game, ally) {
  if (!canAct(game) || game.abilityMode !== 'mend') return { ok: false };
  const unit = selectedUnit(game);
  if (!unit) return { ok: false };
  if (!ally || !ally.alive || ally.side !== 'player' || ally.id === unit.id) return { ok: false, message: 'Mend only heals an ally.' };
  if (Math.abs(ally.x - unit.x) + Math.abs(ally.y - unit.y) !== 1) return { ok: false, message: 'Mend only reaches an adjacent ally.' };
  if (ally.hp >= ally.maxHp) return { ok: false, message: `${ally.shortName} is already at full health.` };
  const healed = Math.min(5, ally.maxHp - ally.hp);
  ally.hp += healed;
  game.stats.healed += healed;
  unit.abilityUsed = true;
  unit.acted = true;
  game.abilityMode = null;
  floater(game, ally.x, ally.y, `+${healed} HP`, '#58c98a');
  log(game, `${unit.name} mends ${ally.shortName} for ${healed} HP.`);
  sound(game, 'heal');
  touch(game);
  return { ok: true };
}

export function endTurn(game) {
  if (!canAct(game)) return { ok: false, message: 'Not your turn.' };
  game.selectedId = null;
  game.targetId = null;
  game.abilityMode = null;
  game.phase = 'enemy';
  showBanner(game, 'ENEMY PHASE', 'The ash raiders advance…');
  sound(game, 'endturn');
  touch(game);
  void runEnemyPhase(game);
  return { ok: true };
}

async function runEnemyPhase(game) {
  game.busy = true;
  touch(game);
  await sleep(650);
  const enemies = game.units.filter((u) => u.alive && u.side === 'enemy');
  for (const enemy of enemies) {
    if (game.screen !== 'playing') break;
    if (game.units.filter((u) => u.alive && u.side === 'player').length === 0) break;
    game.actingEnemyId = enemy.id;
    touch(game);
    await sleep(420);
    const plan = planEnemyTurn(enemy, game.units);
    if (plan.moveTo && (plan.moveTo.x !== enemy.x || plan.moveTo.y !== enemy.y)) {
      const from = { x: enemy.x, y: enemy.y };
      enemy.x = plan.moveTo.x;
      enemy.y = plan.moveTo.y;
      game.moveAnim = { unitId: enemy.id, from, to: { x: enemy.x, y: enemy.y }, born: Date.now(), dur: 300 };
      log(game, `${enemy.shortName} stalks to (${enemy.x + 1},${enemy.y + 1}).`);
      sound(game, 'move');
      touch(game);
      await sleep(420);
    }
    if (plan.targetId !== null) {
      const target = unitById(game, plan.targetId);
      if (target && target.alive) {
        const result = resolveAttack(enemy, target, game.rng);
        enemy.acted = true;
        if (result.hit) {
          target.hp -= result.damage;
          if (target.shielded) target.shielded = false;
          floater(game, target.x, target.y, `−${result.damage}`, '#ff8a7a');
          log(game, `${enemy.shortName} hits ${target.shortName} for ${result.damage} (${result.chance}%, rolled ${result.roll}).`);
          sound(game, 'hit');
          if (target.hp <= 0) {
            target.hp = 0;
            target.alive = false;
            log(game, `${target.shortName} falls!`);
            sound(game, 'kill');
          }
        } else {
          floater(game, target.x, target.y, 'MISS', '#9fb3c8');
          log(game, result.reason);
          sound(game, 'miss');
        }
        touch(game);
        await sleep(520);
      }
    }
    game.actingEnemyId = null;
  }
  game.busy = false;
  if (game.screen !== 'playing') return;
  if (checkEnd(game)) return;
  game.round += 1;
  if (game.round > ROUND_LIMIT) {
    endGame(game, false, `The ember faded — round ${ROUND_LIMIT} passed with raiders still standing.`);
    return;
  }
  for (const u of game.units) {
    u.moved = false;
    u.acted = false;
    u.abilityUsed = false;
  }
  game.phase = 'player';
  showBanner(game, `ROUND ${game.round} — YOUR TURN`, 'Move a warden, then strike. E ends the turn.');
  sound(game, 'start');
  touch(game);
}

export function checkEnd(game) {
  if (game.screen !== 'playing') return true;
  const enemiesLeft = game.units.filter((u) => u.alive && u.side === 'enemy').length;
  const playersLeft = game.units.filter((u) => u.alive && u.side === 'player').length;
  if (enemiesLeft === 0) {
    endGame(game, true, `All ash raiders defeated in ${game.round} round${game.round === 1 ? '' : 's'} — the ridge is safe.`);
    return true;
  }
  if (playersLeft === 0) {
    endGame(game, false, 'Every warden has fallen. The beacon goes dark.');
    return true;
  }
  return false;
}

function endGame(game, win, reason) {
  game.screen = win ? 'victory' : 'defeat';
  game.result = { win, reason, rounds: game.round, kills: game.kills, stats: { ...game.stats } };
  game.selectedId = null;
  game.targetId = null;
  game.abilityMode = null;
  game.actingEnemyId = null;
  showBanner(game, win ? 'VICTORY' : 'DEFEAT', reason);
  sound(game, win ? 'victory' : 'defeat');
  log(game, reason);
  touch(game);
}

export function boardSnapshot(game) {
  return {
    screen: game.screen,
    round: game.round,
    phase: game.phase,
    selectedId: game.selectedId,
    targetId: game.targetId,
    abilityMode: game.abilityMode,
    kills: game.kills,
    stats: { ...game.stats },
    result: game.result,
    units: game.units.map((u) => ({
      id: u.id, name: u.name, shortName: u.shortName, classKey: u.classKey,
      side: u.side, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp,
      move: u.move, range: u.range, damage: u.damage, speed: u.speed,
      alive: u.alive, moved: u.moved, acted: u.acted,
      abilityUsed: u.abilityUsed, shielded: u.shielded, longshot: u.longshot,
      ability: u.ability ? u.ability.name : null,
    })),
    log: [...game.log].slice(-8),
    version: game.version,
  };
}

export { COLS, ROWS };
