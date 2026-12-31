// Repeatable random numbers. Logic never calls Math.random.

/** Small fast PRNG (mulberry32). The state is one 32-bit number, so it saves easily. */
export class Rng {
  constructor(public state: number) {
    this.state = state >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(maxExclusive: number): number {
    return Math.floor(this.next() * maxExclusive);
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)];
  }
}

/** Stateless hash of two integers and a seed to [0, 1). */
export function hash2(x: number, z: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Pick from weighted options with a number in [0, 1). */
export function weightedPick<T>(options: readonly { item: T; weight: number }[], r: number): T {
  let total = 0;
  for (const o of options) total += o.weight;
  let t = r * total;
  for (const o of options) {
    t -= o.weight;
    if (t < 0) return o.item;
  }
  return options[options.length - 1].item;
}
