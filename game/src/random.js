// KART SAWAH — random.js
// Seeded RNG (mulberry32) supaya staging screenshot deterministik dengan seed=1
// dan supaya autopilot shot selalu menghasilkan frame yang sama.

export function makeSeededRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ambil satu entri dari tabel berbobot {item, w} memakai rng.
export function weightedPick(table, rng) {
  let total = 0;
  for (const e of table) total += e.w;
  let roll = rng() * total;
  for (const e of table) {
    roll -= e.w;
    if (roll <= 0) return e.item;
  }
  return table[table.length - 1].item;
}

// Acak integer inklusif memakai rng.
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
