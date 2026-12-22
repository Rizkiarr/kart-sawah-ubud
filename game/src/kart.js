// KART SAWAH — kart.js
// Fisika satu kart: akselerasi, belok, drift + mini-turbo, boost, spin tepat 1x,
// off-track (rumput/sawah), lumpur pematang, dan jatuh dari Jembatan Bambu.

import {
  KART_TOP_SPEED, KART_ACCEL, KART_BRAKE, KART_REVERSE_SPEED, KART_TURN_RATE,
  KART_DRAG, KART_OFFTRACK_SPEED, KART_MUD_SPEED, KART_BOOST_MULTIPLIER,
  KART_MINI_TURBO_FILL_TIME, KART_MINI_TURBO_MIN, KART_SPIN_TIME, KART_RADIUS,
  TRACK_HALF_WIDTH,
} from './config.js';
import { nearestSampleIndex, lateralOffset, pointAt } from './track.js';

export function createKart(racerDef, startPose) {
  return {
    name: racerDef.name,
    color: racerDef.color,
    isPlayer: !!racerDef.isPlayer,
    x: startPose.x,
    y: startPose.y,
    angle: startPose.angle,
    speed: 0,
    // progress balapan
    lap: 1,
    sampleIndex: 0,
    checkpoint: 0,
    progress: 0, // lap * count + sampleIndex — dipakai positionByCheckpoint
    finished: false,
    finishTime: null,
    // drift + boost
    drifting: false,
    driftMeter: 0, // 0..1, penuh = mini-turbo siap
    driftDir: 0,
    boostTime: 0,
    // spin: berputar TEPAT 1x (360 derajat) saat kena hit
    spinTime: 0,
    spinAngleStart: 0,
    // shield + slide
    shield: false,
    slideTime: 0, // kena Kecap Manis: melintir, setir lepas
    // shortcut
    shortcut: null, // null | 'paddy' | 'bridge'
    shortcutT: 0,
    shortcutGrace: 0, // jeda cek jatuh sesaat setelah masuk shortcut
    offTrack: false,
    onMud: false,
    // efek visual
    smoke: [], // partikel asap drift {x, y, life}
    trail: [], // jejak boost
    fellOff: 0, // timer teks "JATUH!"
    lapTimes: [],
    lapStartTime: 0,
  };
}

// Kecepatan maksimal saat ini (boost / lumpur / off-track memengaruhi).
export function kartMaxSpeed(kart) {
  let top = KART_TOP_SPEED;
  if (kart.boostTime > 0) top *= KART_BOOST_MULTIPLIER;
  if (kart.onMud) top = Math.min(top, KART_MUD_SPEED);
  if (kart.offTrack) top = Math.min(top, KART_OFFTRACK_SPEED);
  return top;
}

// Satu langkah fisika 1/60 detik. input: {throttle (-1..1), steer (-1..1), drift (bool)}
export function stepKart(kart, input, track, dt) {
  // --- spin: berputar tepat 1x, tidak bisa dikendalikan selama spin ---
  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    const done = 1 - Math.max(0, kart.spinTime) / KART_SPIN_TIME;
    kart.angle = kart.spinAngleStart + done * Math.PI * 2; // tepat 360 derajat
    kart.speed *= (1 - 2.4 * dt);
    if (kart.spinTime <= 0) {
      kart.angle = kart.spinAngleStart + Math.PI * 2;
      kart.speed = Math.max(kart.speed, 60);
    }
    moveKart(kart, dt);
    return;
  }

  // --- slide (Kecap Manis): setir lepas, kart melintir pelan ---
  let steer = input.steer;
  if (kart.slideTime > 0) {
    kart.slideTime -= dt;
    steer = Math.sin(kart.slideTime * 9) * 0.9; // melintir kiri-kanan
  }

  // --- gas / rem / mundur ---
  if (input.throttle > 0) kart.speed += KART_ACCEL * input.throttle * dt;
  else if (input.throttle < 0) {
    if (kart.speed > 5) kart.speed -= KART_BRAKE * dt;
    else kart.speed = Math.max(kart.speed - KART_ACCEL * 0.5 * dt, -KART_REVERSE_SPEED);
  } else {
    kart.speed -= kart.speed * KART_DRAG * dt;
    if (Math.abs(kart.speed) < 4) kart.speed = 0;
  }

  // --- drift: tahan tombol drift sambil belok ---
  const wantDrift = input.drift && Math.abs(steer) > 0.15 && kart.speed > 120;
  if (wantDrift) {
    if (!kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(steer); }
    kart.driftMeter = Math.min(1, kart.driftMeter + dt / KART_MINI_TURBO_FILL_TIME);
    // Kart miring lebih tajam saat drift + keluar asap.
    kart.angle += steer * KART_TURN_RATE * 1.55 * dt * Math.sign(kart.speed || 1);
    spawnDriftSmoke(kart);
  } else {
    if (kart.drifting) {
      // Lepas drift = mini-turbo kalau meter cukup.
      if (kart.driftMeter >= KART_MINI_TURBO_MIN) {
        kart.boostTime = 0.45 + kart.driftMeter * 1.1;
      }
      kart.drifting = false;
      kart.driftMeter = 0;
    }
    const grip = kart.speed === 0 ? 0 : Math.min(1, Math.abs(kart.speed) / 220);
    kart.angle += steer * KART_TURN_RATE * grip * dt * Math.sign(kart.speed || 1);
  }

  // --- boost ---
  if (kart.boostTime > 0) {
    kart.boostTime -= dt;
    spawnBoostTrail(kart);
  }

  // --- batasi kecepatan ---
  const top = kartMaxSpeed(kart);
  if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 500 * dt);
  if (kart.speed < -KART_REVERSE_SPEED) kart.speed = -KART_REVERSE_SPEED;

  moveKart(kart, dt);
  updateKartTrackState(kart, track);
  updateSmoke(kart, dt);
}

function moveKart(kart, dt) {
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  // Jepit di batas dunia (3600x2600 + margin) supaya kart tidak kabur jauh.
  kart.x = Math.max(-40, Math.min(3640, kart.x));
  kart.y = Math.max(-40, Math.min(2640, kart.y));
}

// Perbarui posisi di track, status off-track / lumpur / jembatan.
export function updateKartTrackState(kart, track) {
  if (kart.shortcut) {
    updateShortcutState(kart, track);
    return;
  }
  kart.sampleIndex = nearestSampleIndex(track, kart.x, kart.y, kart.sampleIndex);
  const lat = lateralOffset(track, kart.sampleIndex, kart.x, kart.y);
  kart.offTrack = Math.abs(lat) > TRACK_HALF_WIDTH;
  kart.onMud = false;
}

// Shortcut: ikuti polyline-nya; keluar di ujung; jatuh dari jembatan = reset.
function updateShortcutState(kart, track) {
  const sc = kart.shortcut === 'paddy' ? track.paddyShortcut : track.bambooBridge;
  // Cari titik polyline terdekat.
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < sc.points.length; i++) {
    const p = sc.points[i];
    const d = (p[0] - kart.x) * (p[0] - kart.x) + (p[1] - kart.y) * (p[1] - kart.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  kart.shortcutT = best / (sc.points.length - 1);
  const lat = Math.sqrt(bestD);
  if (sc.kind === 'paddy') {
    kart.onMud = true;
    kart.offTrack = false;
  } else {
    // Jembatan Bambu: keluar dari tepi = jatuh ke kanal, reset ke jalan utama.
    // Beri jeda grace sesaat setelah masuk supaya snap posisi tidak dihitung jatuh.
    if (kart.shortcutGrace > 0) kart.shortcutGrace -= 1 / 60;
    else if (lat > sc.halfWidth + 6) {
      resetKartToTrack(kart, track, sc.entryIndex);
      kart.fellOff = 1.6;
      return;
    }
    kart.offTrack = false;
  }
  // Sampai ujung shortcut -> kembali ke track utama di exitIndex.
  if (best >= sc.points.length - 2) {
    kart.shortcut = null;
    kart.onMud = false;
    kart.sampleIndex = sc.exitIndex;
    const [x, y] = pointAt(track, sc.exitIndex, 0);
    kart.x = x;
    kart.y = y;
  }
}

// Masuk shortcut kalau kart dekat mulutnya, di sisi jalan pintas, DAN
// menghadap ke arah jalan pintas (bukan sekadar lewat di racing line).
export function tryEnterShortcut(kart, track) {
  if (kart.shortcut || kart.spinTime > 0) return;
  for (const key of ['paddyShortcut', 'bambooBridge']) {
    const sc = track[key];
    const d = Math.hypot(kart.x - sc.entryXY[0], kart.y - sc.entryXY[1]);
    if (d > 110) continue;
    // Harus di sisi jalan pintas (belok sengaja ke dalam).
    const lat = lateralOffset(track, sc.entryIndex, kart.x, kart.y);
    if (lat * sc.entrySide < 15) continue;
    // Harus menghadap ke arah shortcut (selisih sudut < 50 derajat).
    const dir = sc.points[3];
    const wantAngle = Math.atan2(dir[1] - sc.entryXY[1], dir[0] - sc.entryXY[0]);
    let diff = wantAngle - kart.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 0.87) continue;
    kart.shortcut = key === 'paddyShortcut' ? 'paddy' : 'bridge';
    kart.shortcutT = 0;
    kart.shortcutGrace = 0.35; // jeda sebelum cek jatuh (baru masuk, posisi dirapikan)
    // Rapatkan kart ke polyline shortcut supaya tidak langsung "jatuh".
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < sc.points.length; i++) {
      const p = sc.points[i];
      const dd = (p[0] - kart.x) * (p[0] - kart.x) + (p[1] - kart.y) * (p[1] - kart.y);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    kart.x = sc.points[best][0];
    kart.y = sc.points[best][1];
    kart.shortcutT = best / (sc.points.length - 1);
    return;
  }
}

// Reset kart ke titik track terdekat (dipakai saat jatuh dari jembatan).
export function resetKartToTrack(kart, track, sampleIndex) {
  kart.shortcut = null;
  kart.onMud = false;
  kart.offTrack = false;
  kart.sampleIndex = sampleIndex;
  const [x, y, angle] = pointAt(track, sampleIndex, 0);
  kart.x = x;
  kart.y = y;
  kart.angle = angle;
  kart.speed = 0;
  kart.spinTime = 0;
  kart.slideTime = 0;
}

// Kena hit: berputar tepat 1x — kecuali shield Kerupuk menahan.
export function spinKartOnce(kart) {
  if (kart.shield) {
    kart.shield = false; // kerupuk pecah, hit tertahan
    return false;
  }
  if (kart.spinTime > 0 || kart.finished) return false;
  kart.spinTime = KART_SPIN_TIME;
  kart.spinAngleStart = kart.angle;
  kart.boostTime = 0;
  kart.drifting = false;
  kart.driftMeter = 0;
  return true;
}

function spawnDriftSmoke(kart) {
  if (kart.smoke.length > 26) return;
  const back = kart.angle + Math.PI;
  kart.smoke.push({
    x: kart.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 10,
    y: kart.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 10,
    life: 0.55,
  });
}

function spawnBoostTrail(kart) {
  if (kart.trail.length > 30) kart.trail.shift();
  kart.trail.push({ x: kart.x, y: kart.y, life: 0.4 });
}

function updateSmoke(kart, dt) {
  for (const s of kart.smoke) s.life -= dt;
  kart.smoke = kart.smoke.filter((s) => s.life > 0);
  for (const t of kart.trail) t.life -= dt;
  kart.trail = kart.trail.filter((t) => t.life > 0);
  if (kart.fellOff > 0) kart.fellOff -= dt;
}

export { KART_RADIUS };
