// KART SAWAH — main.js
// Boot + loop 1/60 detik + staging ?shot=<nama>&seed=1.
// Mode normal: layar judul -> countdown 3-2-1-GO -> balapan 3 lap -> finish.
// Mode shot: stage scene deterministik, render satu frame, __shotReady = true.

import { VIEW_W, VIEW_H } from './config.js';
import { buildTrack } from './track.js';
import { createRace, startCountdown, stepRace, positionByCheckpoint } from './race.js';
import { resetKartToTrack } from './kart.js';
import { renderRace } from './render.js';
import { createInput, attachInput, playerInputFromKeys } from './input.js';
import { createAudio } from './audio.js';
import { stageShot, runAutopilotSteps } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;

const track = buildTrack();
const race = createRace(track, seed);
const input = createInput();
const audio = createAudio();
race.sfx = (name) => audio.play(name);

let shotMode = false;
let lastTime = 0;
let accumulator = 0;
const STEP = 1 / 60;

// --- mouse: klik tombol start di layar judul, klik slot item saat balapan ---
function handlePointer(x, y) {
  audio.ensure();
  if (race.state === 'title') {
    // Tombol "MULAI BALAPAN": tengah layar, 410..474.
    if (x >= VIEW_W / 2 - 170 && x <= VIEW_W / 2 + 170 && y >= 410 && y <= 474) {
      startCountdown(race);
    }
  } else if (race.state === 'racing') {
    // Slot item (kiri atas, 12..272 x 84..140): klik = pakai item.
    if (x >= 12 && x <= 272 && y >= 84 && y <= 140) {
      race.useItemQueued = true;
    }
  }
  if (race.state === 'finished') {
    // Klik di mana saja setelah finish = kembali ke judul.
    race.state = 'title';
  }
}

attachInput(input, canvas, {
  onStart: () => {
    audio.ensure();
    if (race.state === 'title') startCountdown(race);
  },
  onUseItem: () => { race.useItemQueued = true; },
  onPointer: handlePointer,
  // Tombol R: reset kart pemain ke titik track terdekat (kalau nyasar).
  onReset: () => {
    if (race.state === 'racing' || race.state === 'finished') {
      const player = race.karts[race.playerIndex];
      resetKartToTrack(player, track, player.sampleIndex);
    }
  },
});

// --- mode screenshot deterministik ---
if (shotName) {
  shotMode = true;
  const staged = stageShot(race, shotName);
  if (staged) {
    positionByCheckpoint(race.karts, track.count);
    if (staged.steps > 0) runAutopilotSteps(race, staged.steps);
    positionByCheckpoint(race.karts, track.count);
    renderRace(ctx, race, 0.5);
    window.__shotReady = true;
  } else {
    document.title = `KART SAWAH — shot tidak dikenal: ${shotName}`;
    window.__shotReady = true;
  }
} else {
  // --- loop game normal: fixed timestep 1/60 ---
  function frame(now) {
    requestAnimationFrame(frame);
    const dtMs = Math.min(100, now - (lastTime || now));
    lastTime = now;
    accumulator += dtMs / 1000;
    let guard = 0;
    while (accumulator >= STEP && guard < 5) {
      accumulator -= STEP;
      guard++;
      if (race.state === 'racing' || race.state === 'finished') {
        race.playerInput = playerInputFromKeys(input);
        if (input.useItemPressed) {
          input.useItemPressed = false;
          race.useItemQueued = true;
        }
      }
      stepRace(race, STEP);
    }
    // Suara mesin mengikuti kecepatan pemain.
    const player = race.karts[race.playerIndex];
    audio.setEngine(Math.abs(player.speed) / 600, race.state === 'racing');
    renderRace(ctx, race, now / 1000);
  }
  requestAnimationFrame(frame);
}

export { race, shotMode };
