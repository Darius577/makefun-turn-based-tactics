// Unit classes: what each kind of fighter is, in numbers and in words.
// Three ember-warden classes for the player, two ash-raider classes for
// the enemy. Each class has one special ability.
export const CLASS_DEFS = {
  warden: {
    key: 'warden', name: 'Warden', title: 'Bram the Warden',
    side: 'player', hp: 14, move: 3, range: 1, damage: 5, speed: 5,
    color: '#e8a33d', dark: '#8a5a1e', glyph: 'W',
    blurb: 'Melee bulwark. Hits hard up close.',
    ability: {
      key: 'bulwark', name: 'Bulwark',
      blurb: 'Brace: the next hit against Bram deals half damage.',
    },
  },
  ranger: {
    key: 'ranger', name: 'Ranger', title: 'Sable the Ranger',
    side: 'player', hp: 9, move: 3, range: 3, damage: 3, speed: 7,
    color: '#58c98a', dark: '#2b7a4e', glyph: 'R',
    blurb: 'Long bow. Strikes from three tiles away.',
    ability: {
      key: 'longshot', name: 'Longshot',
      blurb: 'Next shot: +2 damage, +1 range, ignores cover.',
    },
  },
  sparkkeeper: {
    key: 'sparkkeeper', name: 'Sparkkeeper', title: 'Ilya the Sparkkeeper',
    side: 'player', hp: 9, move: 3, range: 2, damage: 2, speed: 6,
    color: '#6fb7ff', dark: '#2f5f9e', glyph: 'S',
    blurb: 'Ember mage. Weak bolt, strong healing hands.',
    ability: {
      key: 'mend', name: 'Mend',
      blurb: 'Heal an adjacent ally for 5 HP.',
    },
  },
  raider: {
    key: 'raider', name: 'Ash Raider', title: 'Ash Raider',
    side: 'enemy', hp: 9, move: 3, range: 1, damage: 3, speed: 4,
    color: '#d95f4b', dark: '#8a2f22', glyph: 'A',
    blurb: 'Charging brute. Closes in and swings.',
    ability: null,
  },
  thrower: {
    key: 'thrower', name: 'Cinder Thrower', title: 'Cinder Thrower',
    side: 'enemy', hp: 7, move: 2, range: 3, damage: 2, speed: 3,
    color: '#c98ad9', dark: '#6e3a7d', glyph: 'C',
    blurb: 'Lobs burning cinders from afar.',
    ability: null,
  },
};

let nextId = 1;

export function makeUnit(classKey, x, y) {
  const def = CLASS_DEFS[classKey];
  return {
    id: nextId++,
    classKey,
    name: def.title,
    shortName: def.name,
    side: def.side,
    x, y,
    hp: def.hp,
    maxHp: def.hp,
    move: def.move,
    range: def.range,
    damage: def.damage,
    speed: def.speed,
    color: def.color,
    dark: def.dark,
    glyph: def.glyph,
    blurb: def.blurb,
    ability: def.ability,
    alive: true,
    moved: false,
    acted: false,
    abilityUsed: false,
    shielded: false,
    longshot: false,
  };
}

// Fresh deployment: wardens on the west edge, raiders on the east.
export function startingUnits() {
  nextId = 1;
  return [
    makeUnit('warden', 1, 4),
    makeUnit('ranger', 1, 2),
    makeUnit('sparkkeeper', 1, 6),
    makeUnit('raider', 10, 3),
    makeUnit('raider', 10, 5),
    makeUnit('thrower', 10, 2),
    makeUnit('thrower', 10, 6),
  ];
}

// Turn order: fastest first; players break ties before enemies.
export function turnOrder(units) {
  return [...units]
    .filter((u) => u.alive)
    .sort((a, b) => (b.speed - a.speed) || (a.side === 'player' ? -1 : 1));
}
