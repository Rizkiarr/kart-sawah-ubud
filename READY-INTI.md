# READY-INTI — KART SAWAH (Builder Inti)
Selesai: 23 Des 2026 ~00:35 WIB. Repo lokal: `kart-sawah-ubud/` (belum di-push — tugas koordinator).

## Status: GAME SELESAI + TERVERIFIKASI
Game top-down 2D "KART SAWAH: Balap Kart di Terasering Ubud, Bali" — 8 kart, 3 lap,
12 tikungan bernama, 2 shortcut, 5 item Indonesia, drift + mini-turbo, 7 rival AI,
HUD lengkap + minimap + menara posisi, countdown 3-2-1-GO, finish JUARA 1!.
Semua kode ditulis dari NOL di sesi ini (23:01 WIB 22 Des → 00:35 WIB 23 Des).
Tidak ada copy starter kit (hanya dibaca main.ts-nya untuk memahami buildDossier),
tidak ada kode publik, tidak ada network request, tidak ada eval/new Function/
service worker/cookie. `vendor/makefun-game.ts` = salinan ASLI kit tanpa diubah.

## File yang dibuat (2.616 baris total, semua direvisi ≥2x di sesi ini)
- `game/index.html` (38) — canvas 1280x720, tanpa aset eksternal
- `game/src/main.js` (113) — boot + loop 1/60 + staging `?shot=`
- `game/src/config.js` (95) — tuning, palet golden hour, 5 item, 8 pembalap
- `game/src/track.js` (210) — spline Catmull-Rom 800 sample, 12 tikungan, 2 shortcut, grid 3-2-3-2, checkpoint
- `game/src/kart.js` (281) — fisika: akselerasi, belok, driftBoost, mini-turbo, spin tepat 1x, jatuh dari jembatan, reset R
- `game/src/items.js` (153) — besek "?", 5 efek, roll berbobot posisi, spinRivalOnce
- `game/src/racers.js` (180) — 7 rival AI: racing line, rubber-banding, pakai item, coba shortcut
- `game/src/race.js` (182) — lap, positionByCheckpoint, countdown, finish, waktu/best lap
- `game/src/render.js` (724) — terasering, aspal curb merah-putih, Jembatan Bambu, HUD lengkap, minimap, banner JUARA 1!
- `game/src/input.js` (69) — keyboard (panah/WASD + Spasi + E/Shift + R) + mouse
- `game/src/audio.js` (118) — WebAudio sintetis (mesin, pickup, boost, jingle gamelan)
- `game/src/random.js` (31) — seeded RNG mulberry32
- `game/src/shots.js` (248) — staging pack/grid/shortcut/finish + autopilot deterministik
- `main.ts` (47, ditulis dari nol) — copy game/ + screenshots/ ke /output, tulis dossier.json via buildDossier
- `serve.ts` (37) — server statis lokal (tes saja)
- `vendor/makefun-game.ts` — salinan kit ASLI (bukan authored)
- `LICENSE` (MIT), `README.md` (badge + cara main + struktur)

## Cara main
`node serve.ts` → http://localhost:8080 — klik MULAI BALAPAN / tekan Enter.
Panah/WASD gas & belok, Spasi drift (lepas = mini-turbo), E/Shift pakai item,
R kembali ke track kalau nyasar, klik slot item = pakai item.
Shot deterministik: `?shot=pack|grid|shortcut|finish&seed=1` → `window.__shotReady=true`.

## Verifikasi (semua dijalankan, apa adanya)
- `node --check` semua file JS/TS: OK.
- Simulasi balapan penuh (Node, autopilot pemain, seed 1/2/3): SEMUA 8 kart finish
  3 lap dalam 76–99 detik, pemenang bervariasi (KAMU/Dewi/Sari/Joko/Agus/Putri),
  lap terlama ≤35 detik (tidak ada yang macet). Pemain masuk paddy 3x + bridge 3–5x
  per balapan; AI masuk paddy 8–12x + bridge 14–17x, jatuh dari jembatan 1–2x.
- 5 item dites satu-satu: Sambal = spin TEPAT 1x (6,28 rad = 2π); Durian = spin 0,75 dtk;
  Es Teh = boost 2,0 dtk; Kerupuk = menahan 1 hit lalu pecah; Kecap = slide 0,9 dtk (tanpa spin).
- Capture 4 shot via `capture-kartsawah.mjs` (Puppeteer + headless Chromium):
  SEMUA `__shotReady=true`, ukuran 72–94 KiB (≤256 KiB). Dicek visual satu-satu:
  pack = POS 3/8 LAP 2/3 mid-drift + asap + Sambal; grid = 8 kart + lampu GO;
  shortcut = POS 2/8 LAP 3/3 di Jembatan Bambu + Es Teh + BOOST penuh;
  finish = JUARA 1! + panel waktu/best lap + garis kotak-kotak + kart KAMU kelihatan.
- Alur live di browser: title → klik MULAI → countdown → balapan, NOL page error.
  Tombol R dites di browser: kart kembali ke aspal (lat 127 → 0).
- `main.ts` 2x run: dossier.json byte-identik (sha256 sama), exit 0,
  schema makefun/dossier/v1, 13 source file (84.071 byte), text 84.962 byte (< cap 163.840).
  ⚠️ CATATAN: verifikasi ini lolos saat screenshots/ berisi TEPAT 4 file.
- Bug yang ditemukan + diperbaiki di sesi ini: (1) shortcut entry/exit salah karena
  pencarian sample lokal — diganti global; (2) AI/pemain mengorbit mulut shortcut —
  target diganti through-point + timeout 4–5 detik + dekati pelan; (3) AI tidak pernah
  masuk shortcut — ternyata `tryEnterShortcut` tidak pernah dipanggil untuk AI;
  (4) kart nyasar bisa kabur keluar dunia — ditambah clamp batas dunia + fallback
  pencarian global + tombol R + peringatan HUD "KELUAR TRACK!".

## Yang BELUM dites / catatan untuk koordinator + QA
- QA belum memainkan manual sampai tamat (tugas QA): keyboard beneran, semua 5 item
  dipakai pemain, kedua shortcut dicoba manual, cek tidak ada cheat.
- ⚠️ PENTING — `screenshots/contact-sheet-preview.jpg` (dibuat Builder Visual,
  muncul lagi 16:29 WIB setelah sempat saya pindahkan ke work-dir root):
  file ke-5 ini MEMBUAT buildDossier MENOLAK ("screenshots/ holds 5 files, over the 4").
  Jangan submit sebelum file itu dipindah keluar dari screenshots/ (bukan file saya,
  jangan dihapus — dipindah saja). main.ts SUDAH terbukti jalan saat isinya tepat 4 file.
- Tidak di-push ke GitHub, tidak di-submit — tugas koordinator.
- Server tes lokal (port 8080) sudah dimatikan.
