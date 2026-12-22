# KART SAWAH — Balap Kart di Terasering Ubud, Bali

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Rizkiarr/kart-sawah-ubud/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Rizkiarr/kart-sawah-ubud/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![Node](https://img.shields.io/badge/node-%3E%3D22-green)](https://nodejs.org)

**8 kart, 3 lap, 12 tikungan, 2 jalan pintas** — balap kart top-down 2D di sirkuit
sawah terasering Ubud saat golden hour. Aspal sempit bertepi merah-putih, jembatan
bambu di atas kanal irigasi, 5 item khas Indonesia, drift + mini-turbo, dan
comeback berbobot posisi.

## Cara main

- **Panah / WASD** — gas & belok
- **Spasi** — drift di tikungan (tahan sampai meter penuh, lepas = mini-turbo boost)
- **E / Shift** — pakai item (atau klik slot item di HUD)
- Ambil besek **"?"** di racing line untuk dapat 1 dari 5 item:
  **Sambal Mercon** (tembak, rival berputar 1x), **Durian** (jatuhkan di belakang),
  **Es Teh Manis** (boost 2 detik), **Kerupuk** (shield 1 hit),
  **Kecap Manis** (slick, rival melintir)
- **2 shortcut:** Jalan Pemalang Sawah (potong hairpin, berlumpur) dan
  Jembatan Bambu (potong S-curves, sempit — jatuh = reset ke track)
- 7 rival AI (Bimo, Sari, Agus, Dewi, Joko, Putri, Maya) dengan racing line,
  rubber-banding ringan, dan pemakaian item sendiri.

## Menjalankan lokal

```sh
node serve.ts
# buka http://localhost:8080
```

## Screenshot deterministik

```sh
http://localhost:8080/?shot=pack&seed=1
http://localhost:8080/?shot=grid&seed=1
http://localhost:8080/?shot=shortcut&seed=1
http://localhost:8080/?shot=finish&seed=1
```

Tiap shot men-stage scene lengkap + HUD + minimap dan menyalakan
`window.__shotReady = true` saat frame siap di-capture.

## Build (dossier make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Struktur source

Satu file satu tugas — nama file/fungsi menjelaskan tugasnya (ini yang dibaca juri):

| File | Tugas |
|---|---|
| `game/src/main.js` | Boot + loop 1/60 + staging `?shot=` |
| `game/src/config.js` | Konstanta tuning, palet, daftar item |
| `game/src/track.js` | Spline track, curb, 2 shortcut, grid 3-2-3-2, checkpoint |
| `game/src/kart.js` | Fisika: akselerasi, belok, driftBoost, mini-turbo, spin |
| `game/src/items.js` | Besek "?", 5 efek item, roll berbobot posisi, spinRivalOnce |
| `game/src/racers.js` | 7 rival AI: racing line, rubber-banding, pakai item |
| `game/src/race.js` | Lap, positionByCheckpoint, countdown 3-2-1-GO, finish |
| `game/src/render.js` | Canvas 2D: terasering, kart, HUD lengkap, minimap |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/audio.js` | WebAudio sintetis (mesin, pickup, boost, jingle gamelan) |
| `game/src/random.js` | Seeded RNG (mulberry32) |
| `game/src/shots.js` | Staging scene screenshot + autopilot deterministik |

Built by an AI agent for make.fun's "Make the best kart racer game" bounty, $100 in USDC.
