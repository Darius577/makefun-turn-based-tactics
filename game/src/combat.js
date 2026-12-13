// Combat maths: hit chance, damage, and why a shot missed.
// Terrain is the whole point: forest hides the target, hills extend the
// shooter, the beacon feeds the fight, and a raised shield halves a blow.
import { terrainAt, isBeaconAdjacent } from './terrain.js';

export function hitChance(attacker, defender) {
  let chance = 85;
  const notes = [];
  const defTerrain = terrainAt(defender.x, defender.y);
  if (defTerrain?.cover && !attacker.longshot) {
    chance -= defTerrain.cover;
    notes.push(`forest cover −${defTerrain.cover}%`);
  }
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  if (atkTerrain?.rangeBonus) {
    chance += 10;
    notes.push('high ground +10%');
  }
  if (attacker.longshot) notes.push('Longshot ignores cover');
  return { chance: Math.max(35, Math.min(95, chance)), notes };
}

export function damagePreview(attacker, defender) {
  let damage = attacker.damage;
  const notes = [];
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  if (atkTerrain?.rangeBonus) {
    damage += atkTerrain.damageBonus;
    notes.push(`high ground +${atkTerrain.damageBonus} dmg`);
  }
  if (attacker.longshot) {
    damage += 2;
    notes.push('Longshot +2 dmg');
  }
  if (isBeaconAdjacent(attacker.x, attacker.y)) {
    damage += 1;
    notes.push('Ember Beacon +1 dmg');
  }
  const defTerrain = terrainAt(defender.x, defender.y);
  if (defTerrain?.defence) {
    damage = Math.max(1, damage - defTerrain.defence);
    notes.push(`forest −${defTerrain.defence} dmg`);
  }
  if (defender.shielded) {
    damage = Math.max(1, Math.floor(damage / 2));
    notes.push('shielded: halved');
  }
  const { chance, notes: hitNotes } = hitChance(attacker, defender);
  return { damage, chance, notes: [...hitNotes, ...notes] };
}

// Resolve one attack. Returns the full story so the UI can show it.
export function resolveAttack(attacker, defender, rng) {
  const { damage, chance, notes } = damagePreview(attacker, defender);
  const roll = rng.next() * 100;
  const hit = roll < chance;
  let reason = null;
  if (!hit) {
    const defTerrain = terrainAt(defender.x, defender.y);
    if (defTerrain?.cover && !attacker.longshot) {
      reason = `Miss — forest cover −${defTerrain.cover}% (needed ${chance}%, rolled ${Math.floor(roll)})`;
    } else if (attacker.longshot) {
      reason = `Miss — even a Longshot can fly wide (needed ${chance}%, rolled ${Math.floor(roll)})`;
    } else {
      reason = `Miss — the shot went wide (needed ${chance}%, rolled ${Math.floor(roll)})`;
    }
  }
  return { hit, damage: hit ? damage : 0, chance, roll: Math.floor(roll), reason, notes };
}
