// KART SAWAH — track.js
// Definisi sirkuit terasering Ubud: spline Catmull-Rom lewat 20 titik kontrol,
// 12 tikungan bernama (termasuk S-curves + 1 hairpin), 2 shortcut, grid start
// formasi 3-2-3-2, dan checkpoint untuk menghitung posisi balapan.
//
// Dunia: 3600 x 2600 px. Garis start/finish di sample 0 (lurus atas, menghadap +X).

import { TRACK_HALF_WIDTH, BRIDGE_HALF_WIDTH } from './config.js';

// 12 tikungan bernama — inilah yang dihitung judul "12 Tikungan".
export const CORNERS = [
  { name: 'Tikungan Pura', at: 2 },
  { name: 'Tikungan Kelapa', at: 3 },
  { name: 'Tikungan Saung', at: 4 },
  { name: 'S-Curves Sawah', at: 5 },
  { name: 'Tikungan Bambu', at: 7 },
  { name: 'Tikungan Kanal', at: 8 },
  { name: 'Hairpin Pematang', at: 10 },
  { name: 'Tikungan Jerami', at: 12 },
  { name: 'Tikungan Padi', at: 13 },
  { name: 'Tikungan Embung', at: 15 },
  { name: 'Tikungan Bukit', at: 16 },
  { name: 'Tikungan Terakhir', at: 18 },
];

// Titik kontrol centerline (searah jarum jam). Titik 0 = garis start.
const CONTROL_POINTS = [
  [1800, 300], [2400, 320], [2900, 450], [3200, 800], [3150, 1200],
  [2900, 1500], [2500, 1450], [2200, 1650], [2400, 2000], [2900, 2100],
  [3200, 2300], [2700, 2350], [2100, 2200], [1600, 2350], [1100, 2100],
  [700, 1800], [500, 1300], [600, 800], [900, 500], [1300, 350],
];

const SAMPLES_PER_SEGMENT = 40;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Bangun daftar sample centerline + panjang kumulatif + arah tiap sample.
export function buildTrackSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Panjang kumulatif + arah (tangent) tiap sample.
  let total = 0;
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const tangents = samples.map((p, i) => {
    const q = samples[(i + 1) % samples.length];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  });
  return { points: samples, tangents, cumLength: cum, totalLength: total, count: samples.length };
}

// Cari sample terdekat dari (x, y), dicari di jendela sekitar hint (cepat + stabil).
// Kalau kart jauh dari semua sample di jendela (>300 px — mis. nyasar jauh
// keluar track), fallback ke pencarian global supaya sampleIndex tidak macet.
export function nearestSampleIndex(track, x, y, hint = 0) {
  const n = track.count;
  const WINDOW = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % n) + n) % n;
    const p = track.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 300 * 300) return nearestSampleGlobal(track, x, y);
  return best;
}

// Jarak lateral (tegak lurus track) dari titik ke sample terdekat.
export function lateralOffset(track, sampleIndex, x, y) {
  const p = track.points[sampleIndex];
  const t = track.tangents[sampleIndex];
  const dx = x - p[0];
  const dy = y - p[1];
  return dx * -t[1] + dy * t[0]; // + = kiri dari arah jalan
}

// Cari sample terdekat dari (x, y) di SELURUH track (dipakai saat init shortcut,
// karena titik masuk/keluarnya jauh dari sample 0).
export function nearestSampleGlobal(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i++) {
    const p = track.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Satu shortcut: polyline dari titik masuk ke titik keluar + indeks sample-nya.
// Titik masuk digeser 45 px ke sisi dalam (arah jalan pintas) supaya kart yang
// sekadar lewat di racing line TIDAK tersedot masuk — harus sengaja belok ke
// mulut shortcut. entrySide = sisi lateral jalan pintas (+1/-1).
function buildShortcut(track, entryXY, exitXY, name, kind, halfWidth) {
  const entryIndex = nearestSampleGlobal(track, entryXY[0], entryXY[1]);
  const exitIndex = nearestSampleGlobal(track, exitXY[0], exitXY[1]);
  const entrySide = lateralOffset(track, entryIndex, exitXY[0], exitXY[1]) >= 0 ? 1 : -1;
  const [mx, my] = pointAt(track, entryIndex, entrySide * 45);
  const mouthXY = [mx, my];
  // Polyline dari mulut shortcut ke titik keluar, sedikit melengkung.
  const points = [];
  const STEPS = 24;
  for (let s = 0; s <= STEPS; s++) {
    const t = s / STEPS;
    const bow = Math.sin(t * Math.PI) * 40; // lengkung keluar sedikit
    points.push([
      mouthXY[0] * (1 - t) + exitXY[0] * t + bow * 0.4,
      mouthXY[1] * (1 - t) + exitXY[1] * t - bow * 0.6,
    ]);
  }
  return { name, kind, halfWidth, entryXY: mouthXY, exitXY, entryIndex, exitIndex, entrySide, points,
    // Titik 160 px setelah mulut searah jalan pintas — target pure-pursuit
    // supaya kart melintas gerbang dengan heading benar, bukan mengorbit titik.
    throughXY: [mouthXY[0] + (points[3][0] - mouthXY[0]) / Math.hypot(points[3][0] - mouthXY[0], points[3][1] - mouthXY[1]) * 160,
                mouthXY[1] + (points[3][1] - mouthXY[1]) / Math.hypot(points[3][0] - mouthXY[0], points[3][1] - mouthXY[1]) * 160] };
}

export function buildTrack() {
  const track = buildTrackSamples();

  // Shortcut 1 — "Jalan Pemalang Sawah": potong hairpin, jalan tanah berlumpur.
  const paddyShortcut = buildShortcut(
    track, [2720, 2040], [2720, 2340],
    'Jalan Pemalang Sawah', 'paddy', 46,
  );
  // Shortcut 2 — "Jembatan Bambu": potong S-curves, sempit di atas kanal.
  const bambooBridge = buildShortcut(
    track, [2560, 1420], [2280, 1780],
    'Jembatan Bambu', 'bridge', BRIDGE_HALF_WIDTH,
  );

  // Grid start formasi 3-2-3-2, di belakang garis start (sample 0 menghadap +X).
  const grid = [];
  const rows = [[0, 1, 2], [0, 1], [0, 1], [0]]; // kolom per baris
  let slot = 0;
  for (let r = 0; r < rows.length; r++) {
    const cols = rows[r];
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      // Baris belakang makin jauh dari garis; kolom geser lateral.
      const back = 90 + r * 85;
      const lateral = (col - (cols.length - 1) / 2) * 78;
      const idx = (((-Math.round(back / 14)) % track.count) + track.count) % track.count;
      const p = track.points[idx];
      const t = track.tangents[idx];
      grid.push({
        slot: slot++,
        x: p[0] - t[0] * back + (-t[1]) * lateral,
        y: p[1] - t[1] * back + (t[0]) * lateral,
        angle: Math.atan2(t[1], t[0]),
      });
    }
  }

  // Item box (besek "?") di racing line — tersebar di 8 titik, termasuk 1 di
  // dekat tikungan pertama dan 1 di jalan utama dekat jembatan.
  const itemBoxSamples = [40, 130, 210, 300, 390, 470, 560, 660, 740];
  const itemBoxes = itemBoxSamples.map((s) => {
    const p = track.points[s % track.count];
    return { sampleIndex: s % track.count, x: p[0], y: p[1], taken: false, respawnIn: 0 };
  });

  // Checkpoint tiap 40 sample — posisi balapan dihitung dari sini.
  const checkpointCount = Math.floor(track.count / 40);

  return {
    ...track,
    halfWidth: TRACK_HALF_WIDTH,
    paddyShortcut,
    bambooBridge,
    grid,
    itemBoxes,
    checkpointCount,
    checkpointOf: (sampleIndex) => Math.floor(sampleIndex / 40),
  };
}

// Posisi dunia dari (sampleIndex, offset lateral).
export function pointAt(track, sampleIndex, lateral = 0) {
  const i = (((sampleIndex % track.count) + track.count) % track.count);
  const p = track.points[i];
  const t = track.tangents[i];
  return [p[0] + (-t[1]) * lateral, p[1] + (t[0]) * lateral, Math.atan2(t[1], t[0])];
}
