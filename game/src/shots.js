// KART SAWAH — shots.js
// Staging scene screenshot deterministik (?shot=<nama>&seed=1) + autopilot.
// Tiap shot men-stage scene lengkap + HUD + minimap, lalu main.js me-render
// satu frame dan menyalakan window.__shotReady = true.
// Shot: pack | grid | shortcut | finish.

import { TOTAL_LAPS, KART_SPIN_TIME } from './config.js';
import { pointAt } from './track.js';
import { stepKart, spinKartOnce } from './kart.js';

// Letakkan satu kart di sample tertentu dengan offset lateral + kecepatan.
function placeKartAtSample(kart, track, sample, lateral, lap, speed) {
  const [x, y, angle] = pointAt(track, sample, lateral);
  kart.x = x;
  kart.y = y;
  kart.angle = angle;
  kart.speed = speed;
  kart.sampleIndex = ((sample % track.count) + track.count) % track.count;
  kart.lap = lap;
  kart.progress = (lap - 1) * track.count + kart.sampleIndex;
  kart.checkpoint = track.checkpointOf(kart.sampleIndex);
  kart.prevSample = kart.sampleIndex;
  kart.drifting = false;
  kart.driftMeter = 0;
  kart.boostTime = 0;
  kart.spinTime = 0;
  kart.slideTime = 0;
  kart.finished = false;
  kart.finishTime = null;
}

// Autopilot deterministik untuk pemain: kejar titik di racing line,
// gas penuh, drift di tikungan tajam. Dipakai shot pack/shortcut supaya
// asap drift + posisi kart "hidup" sebelum frame di-capture.
// Kalau sedang di shortcut, ikuti polyline shortcut-nya (bukan track utama),
// dan kalau dekat mulut Jalan Pemalang Sawah, belok masuk ke sana.
export function autopilotPlayerInput(kart, track) {
  if (kart.shortcut) {
    const sc = kart.shortcut === 'paddy' ? track.paddyShortcut : track.bambooBridge;
    const idx = Math.min(sc.points.length - 1, Math.floor(kart.shortcutT * (sc.points.length - 1)) + 3);
    const [tx, ty] = sc.points[idx];
    const wantAngle = Math.atan2(ty - kart.y, tx - kart.x);
    let diff = wantAngle - kart.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return { throttle: 1, steer: Math.max(-1, Math.min(1, diff * 2.2)), drift: false };
  }
  // Dekat mulut paddy shortcut: belok masuk lewat through-point (bukti
  // shortcut bisa dipakai). Batal kalau sudah kelewatan gerbangnya, atau
  // kalau 4 detik mengarah tapi tidak masuk-masuk (hindari mengorbit).
  const paddy = track.paddyShortcut;
  const dPaddy = Math.hypot(kart.x - paddy.entryXY[0], kart.y - paddy.entryXY[1]);
  const passedPaddyGate = kart.sampleIndex > paddy.entryIndex + 25 && kart.sampleIndex < paddy.entryIndex + 200;
  if (kart.paddyAimBlocked && kart.checkpoint === 0) kart.paddyAimBlocked = false;
  let tx;
  let ty;
  let throttleCap = 1;
  if (dPaddy < 320 && !passedPaddyGate && !kart.paddyAimBlocked && !kart.shortcut) {
    kart.paddyAimFrames = (kart.paddyAimFrames || 0) + 1;
    if (kart.paddyAimFrames > 240) {
      kart.paddyAimBlocked = true; // gagal 4 detik: batal, lanjut racing line
    } else {
      // Arahkan ke through-point supaya melintas gerbang dengan heading benar.
      tx = paddy.throughXY[0];
      ty = paddy.throughXY[1];
      if (dPaddy < 200) throttleCap = 0.55; // dekati gerbang pelan-pelan
    }
  }
  if (tx === undefined) {
    kart.paddyAimFrames = 0;
    const ahead = (kart.sampleIndex + 14) % track.count;
    [tx, ty] = pointAt(track, ahead, 0);
  }
  const wantAngle = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = wantAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const t0 = track.tangents[kart.sampleIndex];
  const t2 = track.tangents[(kart.sampleIndex + 26) % track.count];
  const turnAhead = Math.abs(t0[0] * t2[1] - t0[1] * t2[0]);
  const throttle = Math.min(throttleCap, turnAhead > 0.5 && kart.speed > 280 ? 0.3 : 1);
  return {
    throttle,
    steer,
    drift: turnAhead > 0.3 && Math.abs(steer) > 0.4 && kart.speed > 200,
  };
}

// Jalankan N langkah autopilot (1/60 detik tiap langkah) — deterministik.
export function runAutopilotSteps(race, steps) {
  const player = race.karts[race.playerIndex];
  for (let i = 0; i < steps; i++) {
    const input = autopilotPlayerInput(player, race.track);
    stepKart(player, input, race.track, 1 / 60);
  }
}

// --- SHOT 1: pack — pertarungan pack mid-drift, lap 2/3 (COVER) ---
function stagePackShot(race) {
  const track = race.track;
  // Pack dipindah dari corner 300 ke 560 (Tikungan Padi): di 300 Jembatan
  // Bambu memotong frame jadi gumpalan cokelat besar yang membingungkan;
  // di 560 tidak ada jembatan di frame, dan petak sawah berair + saung di
  // sekitar (900,1900)/(1250,2050) masuk frame — terasering terbaca di cover.
  const corner = 560; // Tikungan Padi, jauh dari Jembatan Bambu + Pemalang
  // Urutan spot = urutan kart (index 7 = KAMU). Pack dirapatkan (±38 sample)
  // supaya 3–4 rival besar masuk frame. KAMU di spot corner+18
  // supaya hasil positionByCheckpoint = POS 3/8.
  const spots = [
    [corner - 24, -28, 330], [corner - 10, 22, 345], [corner + 4, -8, 320],
    [corner + 26, -30, 310], [corner + 38, 12, 295], [corner - 36, 8, 335],
    [corner + 14, -34, 300], [corner + 18, 24, 325],
  ];
  race.karts.forEach((k, i) => {
    const [s, lat, spd] = spots[i];
    placeKartAtSample(k, track, s, lat, 2, spd);
    k.lapTimes = [48.2];
    k.lapStartTime = 47.0;
  });
  const player = race.karts[race.playerIndex];
  // Pemain mid-drift: meter hampir penuh, asap sudah keluar.
  player.drifting = true;
  player.driftDir = 1;
  player.driftMeter = 0.82;
  for (let i = 0; i < 8; i++) {
    player.smoke.push({ x: player.x - 20 - i * 6, y: player.y + 14 + (i % 2) * 8, life: 0.5 - i * 0.04 });
  }
  // HIT SAMBAL — KAMU baru saja menembak Sambal Mercon: Dewi (ungu, tepat di
  // depan KAMU) sedang berputar mid-spin, dan proyektil cabai masih di udara
  // di antara mereka. Mekanik spin TIDAK diubah — spinKartOnce yang sama
  // dipakai game saat Sambal kena rival; spin dibekukan di tengah
  // (spinTime 0.38 dari 0.75 detik = putaran ~180 derajat) supaya shot mode
  // yang tidak me-langkah rival tetap menangkap momen berputar.
  const dewi = race.karts[3];
  if (spinKartOnce(dewi)) {
    dewi.spinTime = 0.38;
    dewi.angle = dewi.spinAngleStart + (1 - 0.38 / KART_SPIN_TIME) * Math.PI * 2;
  }
  const dx = dewi.x - player.x;
  const dy = dewi.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  race.itemWorld.projectiles.push({
    kind: 'sambal',
    x: player.x + (dx / dist) * dist * 0.65,
    y: player.y + (dy / dist) * dist * 0.65,
    vx: (dx / dist) * 620,
    vy: (dy / dist) * 620,
    life: 1.4,
    owner: player,
  });
  player.item = null; // Sambal sudah ditembakkan — slot kosong, cerita konsisten
  // Besek "?" di depan pack (itemBoxes[6] = sample 560, di tengah pack).
  const box = track.itemBoxes[6];
  box.taken = false;
  race.time = 95.4;
  race.state = 'racing';
  return { steps: 18 }; // 0,3 detik autopilot: asap + posisi makin hidup
}

// --- SHOT 2: grid — start grid saat lampu GO ---
function stageGridShot(race) {
  const track = race.track;
  race.karts.forEach((k, i) => {
    const g = track.grid[i];
    k.x = g.x;
    k.y = g.y;
    k.angle = g.angle;
    k.speed = 0;
    k.sampleIndex = track.count - 8;
    k.lap = 1;
    k.progress = k.sampleIndex;
    k.prevSample = k.sampleIndex;
    k.lapTimes = [];
    k.lapStartTime = 0;
  });
  race.time = 0;
  race.state = 'countdown';
  race.countdown = 0.4; // lampu hijau, teks GO!
  race.countdownShown = 0;
  return { steps: 0 };
}

// --- SHOT 3: shortcut — Jembatan Bambu, lap 3/3, POS 2/8 ---
function stageShortcutShot(race) {
  const track = race.track;
  const bridge = track.bambooBridge;
  const player = race.karts[race.playerIndex];
  // Pemain di tengah Jembatan Bambu, boost penuh.
  const mid = bridge.points[Math.floor(bridge.points.length / 2)];
  player.x = mid[0];
  player.y = mid[1];
  const dir = bridge.points[bridge.points.length - 1];
  player.angle = Math.atan2(dir[1] - bridge.entryXY[1], dir[0] - bridge.entryXY[0]);
  player.speed = 430;
  player.shortcut = 'bridge';
  player.shortcutT = 0.5;
  player.boostTime = 1.4;
  player.driftMeter = 1;
  player.item = 'esTeh';
  player.lap = 3;
  player.sampleIndex = bridge.entryIndex;
  player.progress = 2 * track.count + bridge.entryIndex + 180;
  player.lapTimes = [47.9, 46.8];
  player.lapStartTime = 95.9;
  // Rival tetap di jalan utama (S-curves), satu di depan pemain (POS 1),
  // enam di belakang gerbang jembatan — TANPA sample negatif yang wrap ke
  // ujung track (itu dulu bikin progress mereka melonjak). Hasil: POS 2/8.
  const rivals = [
    [bridge.exitIndex + 150, -20, 3, 340], // di depan (POS 1)
    [bridge.entryIndex - 50, 24, 3, 330], // Sari: masuk frame kanan-atas, di jalan utama
    [bridge.entryIndex - 90, -24, 3, 325],
    [bridge.entryIndex - 120, 0, 3, 320],
    [bridge.entryIndex - 160, 28, 3, 315],
    [bridge.entryIndex - 200, -28, 3, 310],
    [bridge.entryIndex - 230, 12, 3, 305],
  ];
  race.karts.forEach((k, i) => {
    if (k.isPlayer) return;
    const [s, lat, lap, spd] = rivals[i];
    placeKartAtSample(k, track, s, lat, lap, spd);
    k.lapTimes = [48.5, 47.2];
    k.lapStartTime = 95.7;
  });
  // Bahaya Durian di jalan utama, tepat setelah mulut jembatan — kelihatan
  // di frame, di jalur rival yang tetap di jalan utama.
  race.itemWorld.hazards.push({
    kind: 'durian',
    x: track.points[(bridge.entryIndex + 12) % track.count][0],
    y: track.points[(bridge.entryIndex + 12) % track.count][1],
    life: 9,
    owner: player,
  });
  race.time = 142.7;
  race.state = 'racing';
  return { steps: 12 };
}

// --- SHOT 4: finish — lewati garis pertama, JUARA 1! ---
function stageFinishShot(race) {
  const track = race.track;
  const player = race.karts[race.playerIndex];
  // Pemain baru saja melewati garis: lap 3 selesai, posisi 1.
  placeKartAtSample(player, track, 26, -10, 3, 380);
  player.finished = true;
  player.finishTime = 152.3;
  player.lapTimes = [51.2, 49.4, 51.7];
  player.item = null;
  // Rival masih di belakang garis, lap 3, belum finish. Dua rival pertama
  // dirapatkan ke garis (gap 8 + 14 sample) supaya kelihatan di frame, di
  // kiri garis kotak-kotak, di belakang banner — bukan layar akhir polos.
  const gaps = [8, 14, 60, 110, 170, 230, 300];
  race.karts.forEach((k, i) => {
    if (k.isPlayer) return;
    const back = track.count - gaps[i];
    placeKartAtSample(k, track, back, (i % 2 === 0 ? -24 : 24), 3, 340 - i * 6);
    k.lapTimes = [52.0, 50.1];
    k.lapStartTime = 101.1;
  });
  race.winner = player;
  race.time = 152.3;
  race.state = 'finished';
  return { steps: 0 };
}

// Dispatcher: stage shot berdasarkan nama (?shot=pack|grid|shortcut|finish).
export function stageShot(race, name) {
  switch (name) {
    case 'pack': return stagePackShot(race);
    case 'grid': return stageGridShot(race);
    case 'shortcut': return stageShortcutShot(race);
    case 'finish': return stageFinishShot(race);
    default: return null;
  }
}

export { TOTAL_LAPS };
