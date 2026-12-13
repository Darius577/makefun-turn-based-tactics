// Seeded random numbers (mulberry32) so every run with ?seed=N plays the same.
export class Rng {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  // Next float in [0, 1).
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Integer in [0, n).
  int(n) {
    return Math.floor(this.next() * n);
  }

  // Roll a percentage chance: true when a 0-99 roll lands under chance.
  rollPercent(chance) {
    return this.next() * 100 < chance;
  }
}
