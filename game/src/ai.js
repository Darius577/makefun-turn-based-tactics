// Enemy brain: simple, greedy, readable. A raider closes in and swings;
// a thrower keeps its distance and lobs cinders. Both prefer the
// weakest target they can reach.
import { inBounds, manhattan, terrainAt } from './terrain.js';
import { reachableTiles } from './movement.js';

// Pick the nearest living player unit (weakest breaks ties).
function nearestTarget(unit, units) {
  let best = null;
  let bestScore = Infinity;
  for (const p of units) {
    if (!p.alive || p.side !== 'player') continue;
    const d = manhattan(unit.x, unit.y, p.x, p.y);
    const score = d * 100 + p.hp;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// Decide one enemy's whole turn: where it moves, then who it hits.
// Returns { moveTo: {x,y} | null, targetId: number | null }.
export function planEnemyTurn(unit, units) {
  const foes = units.filter((u) => u.alive && u.side === 'player');
  if (foes.length === 0) return { moveTo: null, targetId: null };
  const inRange = (from, target) => manhattan(from.x, from.y, target.x, target.y) <= unit.range;

  const target = nearestTarget(unit, units);
  // Already in range? Strike the weakest foe in range.
  const reachable = foes.filter((f) => inRange(unit, f));
  if (reachable.length > 0) {
    reachable.sort((a, b) => a.hp - b.hp);
    return { moveTo: null, targetId: reachable[0].id };
  }

  // Walk toward the target, stopping on the tile that gets closest
  // without stepping into water or onto another unit.
  const tiles = reachableTiles(unit, units);
  let bestTile = null;
  let bestDist = Infinity;
  for (const t of tiles) {
    const d = manhattan(t.x, t.y, target.x, target.y);
    if (d < bestDist) {
      bestDist = d;
      bestTile = t;
    }
  }
  const after = bestTile ?? { x: unit.x, y: unit.y };
  const afterInRange = foes.filter((f) => inRange(after, f));
  if (afterInRange.length > 0) {
    afterInRange.sort((a, b) => a.hp - b.hp);
    return { moveTo: bestTile, targetId: afterInRange[0].id };
  }
  return { moveTo: bestTile, targetId: null };
}

export function terrainNameAt(x, y) {
  if (!inBounds(x, y)) return 'Out of bounds';
  return terrainAt(x, y).name;
}
