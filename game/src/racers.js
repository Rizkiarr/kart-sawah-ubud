// KART SAWAH — racers.js
// 7 rival AI: Bimo, Sari, Agus, Dewi, Joko, Putri, Maya.
// Mengikuti racing line (centerline + offset), rubber-banding ringan supaya balapan
// tetap rapat, memakai item, dan kadang mencoba shortcut.

import { KART_TOP_SPEED } from './config.js';
import { stepKart, tryEnterShortcut } from './kart.js';
import { useItem, rollItemForPosition } from './items.js';
import { pointAt, lateralOffset } from './track.js';

// Offset lateral tiap rival — racing line masing-masing beda sedikit.
const LANE_OFFSETS = [-26, 24, -10, 30, 0, -38, 14];

export function createRivalControllers(karts, track, rng) {
  return karts.map((kart, i) => ({
    kart,
    laneOffset: LANE_OFFSETS[i % LANE_OFFSETS.length],
    // Seberapa sering AI ini mencoba shortcut (0..1, deterministik dari seed).
    paddyCourage: 0.25 + rng() * 0.5,
    bridgeCourage: 0.15 + rng() * 0.4,
    itemCooldown: 2 + rng() * 4,
    aimShortcut: null, // 'paddy' | 'bridge' — sedang mengarah ke mulut shortcut
    aimTimer: 0, // batas waktu mengarah: gagal masuk dalam 4 detik = batal
    triedPaddyThisLap: false,
    triedBridgeThisLap: false,
    targetSpeed: KART_TOP_SPEED * (0.86 + rng() * 0.1),
  }));
}

// Satu langkah AI 1/60 detik: kejar titik di depan di racing line-nya.
export function stepRivalAI(ctrl, race, track, world, rng, sfx, dt) {
  const kart = ctrl.kart;
  if (kart.finished || kart.spinTime > 0) {
    stepKart(kart, { throttle: 0, steer: 0, drift: false }, track, dt);
    return;
  }

  // Target: titik 130 px di depan di racing line (centerline + offset lane).
  // Kalau sedang di shortcut, ikuti polyline shortcut-nya.
  let tx;
  let ty;
  if (kart.shortcut) {
    const sc = kart.shortcut === 'paddy' ? track.paddyShortcut : track.bambooBridge;
    const idx = Math.min(sc.points.length - 1, Math.floor(kart.shortcutT * (sc.points.length - 1)) + 3);
    [tx, ty] = sc.points[idx];
  } else if (ctrl.aimShortcut) {
    // AI memutuskan mencoba shortcut: arahkan ke through-point di seberang
    // mulutnya supaya melintas gerbang dengan heading benar.
    const sc = ctrl.aimShortcut === 'paddy' ? track.paddyShortcut : track.bambooBridge;
    // Selalu arahkan ke through-point (160 px setelah mulut) supaya kart
    // melintas gerbang dengan heading benar — mengarah ke mulutnya langsung
    // malah bikin kart mengorbit titik itu dan lewat gerbang dengan arah salah.
    const distMouth = Math.hypot(sc.entryXY[0] - kart.x, sc.entryXY[1] - kart.y);
    tx = sc.throughXY[0];
    ty = sc.throughXY[1];
    // Batal kalau sudah kelewatan gerbang — jarak diukur ke MULUT (bukan
    // through-point yang 160 px lebih jauh, supaya tidak langsung batal).
    ctrl.aimTimer -= dt;
    if (distMouth > 520 || kart.sampleIndex > sc.entryIndex + 60 || ctrl.aimTimer <= 0) {
      ctrl.aimShortcut = null; // kelewatan / kehabisan waktu: lanjut racing line
    }
  } else {
    const ahead = (kart.sampleIndex + 14) % track.count;
    [tx, ty] = pointAt(track, ahead, ctrl.laneOffset);
  }
  const dx = tx - kart.x;
  const dy = ty - kart.y;
  const dist = Math.hypot(dx, dy) || 1;
  const wantAngle = Math.atan2(dy, dx);
  let angleDiff = wantAngle - kart.angle;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, angleDiff * 2.2));

  // Rubber-banding ringan: tertinggal dari pemain = sedikit lebih cepat,
  // memimpin jauh = sedikit lebih lambat. Balapan tetap rapat sampai lap akhir.
  let top = ctrl.targetSpeed;
  const player = race.karts[race.playerIndex];
  const gap = player.progress - kart.progress;
  if (gap > 400) top *= 1.07; // tertinggal jauh: kejar
  else if (gap < -500) top *= 0.93; // memimpin jauh: santai

  // Gas penuh, rem kalau tikungan tajam di depan (kecepatan sudut centerline).
  const ahead2 = (kart.sampleIndex + 26) % track.count;
  const t0 = track.tangents[kart.sampleIndex];
  const t2 = track.tangents[ahead2];
  const turnAhead = Math.abs(t0[0] * t2[1] - t0[1] * t2[0]);
  let throttle = 1;
  if (turnAhead > 0.45 && kart.speed > 260) throttle = 0.25;

  // Drift di tikungan tajam: AI juga bisa mini-turbo.
  const drift = turnAhead > 0.3 && Math.abs(steer) > 0.4 && kart.speed > 200;

  // Kejar top speed sendiri: tahan gas sampai top, lepas kalau sudah di atasnya.
  if (kart.speed > top) throttle = Math.min(throttle, 0.15);

  // Dekati gerbang shortcut pelan-pelan supaya tidak overshoot dan mengorbit.
  if (ctrl.aimShortcut) {
    const sc = ctrl.aimShortcut === 'paddy' ? track.paddyShortcut : track.bambooBridge;
    const distMouth = Math.hypot(sc.entryXY[0] - kart.x, sc.entryXY[1] - kart.y);
    if (distMouth < 320) throttle = Math.min(throttle, 0.55);
  }

  stepKart(kart, { throttle, steer, drift }, track, dt);
  // Cek gerbang shortcut (mulut + heading + sisi) — sama seperti pemain.
  tryEnterShortcut(kart, track);

  // Coba shortcut sekali per lap, kalau berani: putuskan dari jauh, lalu
  // arahkan kart ke mulut shortcut (aimShortcut dibaca di atas).
  if (!ctrl.triedPaddyThisLap && kart.lap >= 1) {
    const d = Math.hypot(kart.x - track.paddyShortcut.entryXY[0], kart.y - track.paddyShortcut.entryXY[1]);
    if (d < 380) {
      ctrl.triedPaddyThisLap = true;
      if (rng() < ctrl.paddyCourage) { ctrl.aimShortcut = 'paddy'; ctrl.aimTimer = 5; }
    }
  }
  if (!ctrl.triedBridgeThisLap) {
    const d = Math.hypot(kart.x - track.bambooBridge.entryXY[0], kart.y - track.bambooBridge.entryXY[1]);
    if (d < 380) {
      ctrl.triedBridgeThisLap = true;
      if (rng() < ctrl.bridgeCourage) { ctrl.aimShortcut = 'bridge'; ctrl.aimTimer = 5; }
    }
  }
  if (kart.shortcut) ctrl.aimShortcut = null;
  if (kart.checkpoint === 0) {
    ctrl.triedPaddyThisLap = false;
    ctrl.triedBridgeThisLap = false;
  }

  // Pakai item: AI roll item sendiri saat lewat besek (ditangani race), lalu
  // pakai dengan cooldown — serang kalau ada rival dekat di depan.
  ctrl.itemCooldown -= dt;
  if (kart.item && ctrl.itemCooldown <= 0) {
    const nearestAhead = nearestRivalAhead(kart, race.karts);
    const shouldUse =
      kart.item === 'esTeh' ||
      kart.item === 'kerupuk' ||
      (nearestAhead && nearestAhead < 320);
    if (shouldUse) {
      useItem(kart, world, null);
      ctrl.itemCooldown = 2.5 + rng() * 3;
    }
  }
}

// Jarak rival terdekat di depan kart ini (sepanjang track).
function nearestRivalAhead(kart, karts) {
  let best = Infinity;
  for (const k of karts) {
    if (k === kart || k.finished) continue;
    const gap = k.progress - kart.progress;
    if (gap > 0 && gap < best) best = gap;
  }
  return best === Infinity ? null : best;
}

// Tabrakan antar kart: dorong berpisah + sedikit kehilangan kecepatan.
export function resolveKartCollisions(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 36;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
