// The battlefield: terrain types and the map of Emberline Ridge.
// One character per tile. Terrain changes the plan: forest hides, hills
// extend a shot, water blocks, roads hurry, and the Ember Beacon rewards
// holding the centre.
export const COLS = 12;
export const ROWS = 9;

export const TERRAIN = {
  '.': { name: 'Plain', moveCost: 1, defence: 0, cover: 0, blocks: false, color: '#2e3b2f', edge: '#3d4f40' },
  F: { name: 'Forest', moveCost: 1, defence: 1, cover: 25, blocks: false, color: '#1f4d2e', edge: '#2f6b42' },
  H: { name: 'Hill', moveCost: 1, defence: 0, cover: 0, blocks: false, color: '#5a4a33', edge: '#7a6547', rangeBonus: 1, damageBonus: 1 },
  W: { name: 'Water', moveCost: Infinity, defence: 0, cover: 0, blocks: true, color: '#1d4e6b', edge: '#2b6a8f' },
  R: { name: 'Road', moveCost: 0.5, defence: 0, cover: 0, blocks: false, color: '#4a4238', edge: '#5f5546' },
  B: { name: 'Ember Beacon', moveCost: 1, defence: 0, cover: 0, blocks: false, color: '#4a2c14', edge: '#8a5a1e' },
};

const MAP_ROWS = [
  '............',
  '..F......F..',
  '...WW.......',
  '..F.WW..H...',
  '...WWB......',
  '..F......F..',
  '....RRR.....',
  '............',
  '............',
];

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return TERRAIN[MAP_ROWS[y][x]] ?? TERRAIN['.'];
}

export function terrainCharAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return MAP_ROWS[y][x];
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

// Manhattan distance between two tiles.
export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// The beacon tile: a unit standing next to it fights with +1 damage.
export function beaconTile() {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (MAP_ROWS[y][x] === 'B') return { x, y };
    }
  }
  return null;
}

export function isBeaconAdjacent(x, y) {
  const b = beaconTile();
  return b !== null && manhattan(x, y, b.x, b.y) === 1;
}
