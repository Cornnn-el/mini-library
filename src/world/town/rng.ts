/** Small seeded PRNG so the town looks the same on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` indexes in [0, n) where no two neighbours are equal (when n >= 2). */
export function noAdjacentRepeats(rand: () => number, n: number, count: number): number[] {
  const out: number[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let v: number;
    if (n <= 1) v = 0;
    else {
      // Prefer values not seen yet so every variant shows up, but never repeat the previous one.
      const fresh: number[] = [];
      for (let k = 0; k < n; k++) if (!used.has(k) && k !== out[i - 1]) fresh.push(k);
      if (fresh.length) v = fresh[Math.floor(rand() * fresh.length)];
      else {
        do v = Math.floor(rand() * n); while (v === out[i - 1]);
      }
    }
    used.add(v);
    out.push(v);
  }
  return out;
}
