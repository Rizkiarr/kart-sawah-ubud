// KART SAWAH — main.ts
// Program penyerahan entry make.fun (Node 22, standard library saja).
// Menyalin game/ dan screenshots/ dari samping file ini ke direktori output
// (/output, atau MAKEFUN_OUTPUT_DIR di luar container grader), lalu menulis
// /output/dossier.json memakai buildDossier dari vendor/makefun-game.ts.
//
// Jalankan lokal:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Harus jalan dua kali dan menghasilkan byte yang identik.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Siapkan direktori output, lalu salin isi entry ke dalamnya.
mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// Caps scorer (gate.json): text_max_bytes membentuk isi dossier; caps lain
// menolak entry yang scorer juga akan tolak.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`KART SAWAH: dossier.json ditulis ke ${join(outDir, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier ditolak — ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
