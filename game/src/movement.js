// Movement: Dijkstra over the grid. Roads are cheap, water blocks,
// units block. Returns every tile the unit can reach this turn.
import { inBounds, manhattan, terrainAt } from './terrain.js';

export function reachableTiles(unit, units) {
  const occupied = new Map();
  for (const u of units) {
    if (u.alive && u.id !== unit.id) occupied.set(`${u.x},${u.y}`, u);
  }
  const cost = new Map();
  const startKey = `${unit.x},${unit.y}`;
  cost.set(startKey, 0);
  // Simple priority queue: the grid is tiny, a sorted array is plenty.
  const frontier = [{ x: unit.x, y: unit.y, c: 0 }];
  const found = [];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.c - b.c);
    const cur = frontier.shift();
    const key = `${cur.x},${cur.y}`;
    if (cost.get(key) < cur.c) continue;
    if (!(cur.x === unit.x && cur.y === unit.y)) found.push({ x: cur.x, y: cur.y, cost: cur.c });
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (t.blocks) continue;
      if (occupied.has(`${nx},${ny}`)) continue;
      const nc = cur.c + t.moveCost;
      if (nc > unit.move) continue;
      const nKey = `${nx},${ny}`;
      if (!cost.has(nKey) || nc < cost.get(nKey)) {
        cost.set(nKey, nc);
        frontier.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  return found;
}

// Tiles an attacker can hit from where it stands (Manhattan range,
// +1 from a hill, +1 while Longshot is primed).
export function attackableTiles(unit) {
  const range = unit.range + (terrainAt(unit.x, unit.y)?.rangeBonus ?? 0) + (unit.longshot ? 1 : 0);
  const tiles = [];
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      const d = manhattan(unit.x, unit.y, x, y);
      if (d >= 1 && d <= range) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function inAttackRange(attacker, defender) {
  const range = attacker.range + (terrainAt(attacker.x, attacker.y)?.rangeBonus ?? 0) + (attacker.longshot ? 1 : 0);
  return manhattan(attacker.x, attacker.y, defender.x, defender.y) <= range
    && manhattan(attacker.x, attacker.y, defender.x, defender.y) >= 1;
}
