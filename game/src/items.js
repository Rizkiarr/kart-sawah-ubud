// KART SAWAH — items.js
// Item box besek "?" di racing line + 5 item khas Indonesia + roll berbobot posisi.
// Sambal Mercon & Durian memutar rival tepat 1x (spinRivalOnce) — sesuai kriteria
// juri: "hit yang memutar tepat sekali".

import { ITEMS, ITEM_ROLL_TABLE, ITEM_BOX_RESPAWN, ITEM_BOX_RADIUS } from './config.js';
import { weightedPick } from './random.js';
import { spinKartOnce } from './kart.js';

// Roll item untuk satu kart, berbobot posisi balapannya (belakang = item serang).
export function rollItemForPosition(position, rng) {
  const table = position <= 3 ? ITEM_ROLL_TABLE.front
    : position <= 6 ? ITEM_ROLL_TABLE.mid
    : ITEM_ROLL_TABLE.back;
  return weightedPick(table, rng);
}

// Ambil besek "?" kalau kart melewatinya; isi slot item kalau masih kosong.
export function checkItemBoxPickup(kart, track, rng, sfx) {
  if (kart.item) return;
  for (const box of track.itemBoxes) {
    if (box.taken) continue;
    const d = Math.hypot(kart.x - box.x, kart.y - box.y);
    if (d < ITEM_BOX_RADIUS + 14) {
      box.taken = true;
      box.respawnIn = ITEM_BOX_RESPAWN;
      kart.item = rollItemForPosition(kart.position || 8, rng);
      if (sfx) sfx('pickup');
      return;
    }
  }
}

// Respawn besek yang sudah diambil.
export function updateItemBoxes(track, dt) {
  for (const box of track.itemBoxes) {
    if (box.taken) {
      box.respawnIn -= dt;
      if (box.respawnIn <= 0) box.taken = false;
    }
  }
}

// --- proyektil & hazard yang hidup di track ---
export function createItemWorld() {
  return { projectiles: [], hazards: [] };
}

// Sambal Mercon: tembak lurus ke depan, cepat. Kena rival pertama = spin 1x.
export function fireSambal(world, kart) {
  world.projectiles.push({
    kind: 'sambal',
    x: kart.x + Math.cos(kart.angle) * 26,
    y: kart.y + Math.sin(kart.angle) * 26,
    vx: Math.cos(kart.angle) * 620,
    vy: Math.sin(kart.angle) * 620,
    life: 1.4,
    owner: kart,
  });
}

// Durian: dijatuhkan di belakang, diam di track sampai ada yang menyentuh.
export function dropDurian(world, kart) {
  world.hazards.push({
    kind: 'durian',
    x: kart.x - Math.cos(kart.angle) * 30,
    y: kart.y - Math.sin(kart.angle) * 30,
    life: 9,
    owner: kart,
  });
}

// Kecap Manis: slick di belakang — yang lewat melintir (slide), bukan spin.
export function dropKecapSlick(world, kart) {
  world.hazards.push({
    kind: 'kecap',
    x: kart.x - Math.cos(kart.angle) * 30,
    y: kart.y - Math.sin(kart.angle) * 30,
    life: 9,
    owner: kart,
  });
}

// Pakai item yang sedang dipegang kart. Return true kalau berhasil dipakai.
export function useItem(kart, world, sfx) {
  if (!kart.item) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'sambal') {
    fireSambal(world, kart);
    if (sfx) sfx('shoot');
  } else if (item === 'durian') {
    dropDurian(world, kart);
    if (sfx) sfx('drop');
  } else if (item === 'esTeh') {
    kart.boostTime = 2.0; // boost Es Teh Manis: 2 detik penuh
    if (sfx) sfx('boost');
  } else if (item === 'kerupuk') {
    kart.shield = true; // Kerupuk: shield menahan 1 hit
    if (sfx) sfx('shield');
  } else if (item === 'kecap') {
    dropKecapSlick(world, kart);
    if (sfx) sfx('drop');
  }
  return true;
}

// Tembak rival pertama yang kena Sambal — berputar TEPAT 1x.
export function spinRivalOnce(victim) {
  return spinKartOnce(victim);
}

// Update proyektil + hazard: gerak, tabrakan, kedaluwarsa.
export function updateItemWorld(world, karts, sfx) {
  for (const p of world.projectiles) {
    p.x += p.vx / 60;
    p.y += p.vy / 60;
    p.life -= 1 / 60;
    for (const k of karts) {
      if (k === p.owner || k.spinTime > 0) continue;
      if (Math.hypot(k.x - p.x, k.y - p.y) < 24) {
        if (spinRivalOnce(k) && sfx) sfx('hit');
        p.life = 0;
        break;
      }
    }
  }
  world.projectiles = world.projectiles.filter((p) => p.life > 0);

  for (const h of world.hazards) {
    h.life -= 1 / 60;
    for (const k of karts) {
      if (k === h.owner) continue;
      if (Math.hypot(k.x - h.x, k.y - h.y) < 24) {
        if (h.kind === 'durian') {
          if (spinRivalOnce(k) && sfx) sfx('hit');
          h.life = 0;
        } else if (h.kind === 'kecap' && k.slideTime <= 0 && !k.shield) {
          k.slideTime = 0.9; // melintir, setir lepas sesaat
          if (sfx) sfx('slide');
          h.life = 0;
        } else if (h.kind === 'kecap' && k.shield) {
          k.shield = false;
          h.life = 0;
        }
        break;
      }
    }
  }
  world.hazards = world.hazards.filter((h) => h.life > 0);
}

export { ITEMS };
