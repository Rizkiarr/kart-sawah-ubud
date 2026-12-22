// KART SAWAH — render.js
// Melukis semuanya di canvas 2D: terasering Ubud, aspal bertepi merah-putih,
// Jembatan Bambu di atas kanal, kart 8 warna, besek "?", HUD lengkap
// (LAP/POS/TIME/BEST/item/drift/kecepatan/minimap/menara posisi),
// countdown, dan banner finish "JUARA 1!".

import { VIEW_W, VIEW_H, TOTAL_LAPS, RACER_COUNT, ITEMS, PALETTE } from './config.js';
import { formatRaceTime, playerBestLap } from './race.js';

const CAMERA_ZOOM = 1.0;

// --- latar: terasering berlapis + saung + pohon (digambar sekali ke offscreen) ---
let backgroundCache = null;
let backgroundKey = '';

function buildBackground(track) {
  const c = document.createElement('canvas');
  c.width = 3600;
  c.height = 2600;
  const g = c.getContext('2d');

  // Langit sawah golden hour: hijau berlapis horizontal.
  g.fillStyle = PALETTE.terraceFar;
  g.fillRect(0, 0, 3600, 2600);
  const bands = [
    [0, 500, PALETTE.terraceFar], [500, 900, PALETTE.terraceMid],
    [900, 1400, PALETTE.terraceNear], [1400, 1900, PALETTE.terraceMid],
    [1900, 2600, PALETTE.terraceDark],
  ];
  for (const [y0, y1, col] of bands) {
    g.fillStyle = col;
    g.fillRect(0, y0, 3600, y1 - y0);
  }
  // Undakan terasering: tiap batas pita diberi "tanggul" — bayangan gelap di
  // sisi atas batas + sorot terang di sisi bawahnya — supaya di thumbnail pun
  // latar terbaca sebagai sawah BERUNDAK, bukan rumput datar.
  for (const [, y1] of bands) {
    if (y1 >= 2600) continue;
    g.fillStyle = 'rgba(18, 48, 12, 0.38)';
    g.fillRect(0, y1 - 26, 3600, 26); // bayangan tanggul (sisi atas batas)
    g.fillStyle = 'rgba(255, 244, 180, 0.20)';
    g.fillRect(0, y1, 3600, 12); // sorot tepi bawah tanggul
  }
  // Garis pematang terasering: gelombang horizontal berlapis, kontras kuat.
  g.strokeStyle = 'rgba(32, 72, 20, 0.60)';
  g.lineWidth = 8;
  for (let y = 60; y < 2600; y += 95) {
    g.beginPath();
    for (let x = 0; x <= 3600; x += 90) {
      const yy = y + Math.sin(x / 420 + y) * 22;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  // Sorot tipis sejajar tiap pematang (sisi kena matahari sore).
  g.strokeStyle = 'rgba(255, 250, 200, 0.22)';
  g.lineWidth = 3;
  for (let y = 67; y < 2600; y += 95) {
    g.beginPath();
    for (let x = 0; x <= 3600; x += 90) {
      const yy = y + Math.sin(x / 420 + y) * 22;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  // Rumpun padi muda: baris-baris tegak pendek di tiap pita (deterministik —
  // hash posisi, bukan Math.random, supaya capture ulang byte-identik).
  g.strokeStyle = 'rgba(28, 88, 24, 0.50)';
  g.lineWidth = 3;
  for (let y = 120; y < 2600; y += 95) {
    for (let x = 60; x < 3600; x += 130) {
      const h = (x * 73 + y * 131) % 100;
      if (h < 34) continue; // sebagian petak dibiarkan kosong (variasi)
      const lean = ((h % 7) - 3) * 1.5;
      g.beginPath();
      g.moveTo(x, y + 8);
      g.lineTo(x + lean, y - 8);
      g.moveTo(x + 9, y + 8);
      g.lineTo(x + 9 + lean, y - 6);
      g.moveTo(x - 9, y + 8);
      g.lineTo(x - 9 + lean, y - 6);
      g.stroke();
    }
  }
  // Petak sawah berair (cermin langit) — persegi ber-rim tanggul, bukan cuma
  // elips: petak berair = ciri sawah terasering yang paling cepat dikenali.
  const plots = [
    [420, 620, 300, 170], [2500, 700, 260, 150], [900, 1900, 320, 180],
    [2900, 1700, 280, 160], [1500, 1100, 240, 130], [600, 1500, 420, 190],
    [1500, 480, 380, 170], [2100, 900, 360, 160], [3200, 1900, 400, 180],
    [1800, 1600, 340, 150], [700, 2200, 380, 170], [2400, 2300, 360, 160],
  ];
  for (const [x, y, w, h] of plots) {
    g.fillStyle = PALETTE.water;
    roundRect(g, x - w / 2, y - h / 2, w, h, 18);
    g.fill();
    // Rim tanggul di sekeliling petak.
    g.strokeStyle = 'rgba(40, 80, 25, 0.65)';
    g.lineWidth = 6;
    roundRect(g, x - w / 2, y - h / 2, w, h, 18);
    g.stroke();
    // Pantulan langit sore di air.
    g.fillStyle = 'rgba(255, 240, 180, 0.40)';
    g.beginPath();
    g.ellipse(x - w * 0.15, y - h * 0.2, w / 4, h / 5, 0, 0, Math.PI * 2);
    g.fill();
    // Baris padi muda di dalam petak (setengah terendam).
    g.strokeStyle = 'rgba(28, 88, 24, 0.45)';
    g.lineWidth = 3;
    for (let px = x - w / 2 + 24; px < x + w / 2 - 16; px += 34) {
      g.beginPath();
      g.moveTo(px, y + h / 4);
      g.lineTo(px, y + h / 4 - 12);
      g.stroke();
    }
  }
  // Kanal irigasi: pita biru yang dilewati Jembatan Bambu.
  g.strokeStyle = PALETTE.waterDeep;
  g.lineWidth = 34;
  g.beginPath();
  g.moveTo(2650, 1300);
  g.bezierCurveTo(2500, 1500, 2350, 1600, 2200, 1850);
  g.stroke();
  g.strokeStyle = PALETTE.water;
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(2650, 1300);
  g.bezierCurveTo(2500, 1500, 2350, 1600, 2200, 1850);
  g.stroke();

  // Saung jerami (gubuk) di pinggir track.
  const huts = [[1500, 620], [3050, 1050], [1250, 2050], [2350, 2450], [750, 1050]];
  for (const [x, y] of huts) drawHut(g, x, y);

  // Pohon kelapa + pisang tersebar.
  const trees = [[400, 400], [3300, 600], [3400, 1600], [200, 1500], [1800, 2450], [2800, 500], [1000, 2400], [3500, 2100]];
  for (const [x, y] of trees) drawPalmTree(g, x, y);

  return c;
}

function drawHut(g, x, y) {
  g.fillStyle = '#7a5a34';
  g.fillRect(x - 34, y - 6, 68, 34);
  g.fillStyle = PALETTE.straw;
  g.beginPath();
  g.moveTo(x - 48, y - 4);
  g.lineTo(x, y - 52);
  g.lineTo(x + 48, y - 4);
  g.closePath();
  g.fill();
  g.fillStyle = PALETTE.strawDark;
  g.beginPath();
  g.moveTo(x - 48, y - 4);
  g.lineTo(x, y - 52);
  g.lineTo(x, y - 4);
  g.closePath();
  g.fill();
}

function drawPalmTree(g, x, y) {
  g.strokeStyle = '#6e4a26';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + 8, y - 30, x + 4, y - 52);
  g.stroke();
  g.strokeStyle = '#2f7a2e';
  g.lineWidth = 7;
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2 + 0.4;
    g.beginPath();
    g.moveTo(x + 4, y - 52);
    g.quadraticCurveTo(
      x + 4 + Math.cos(ang) * 30, y - 52 + Math.sin(ang) * 26 - 8,
      x + 4 + Math.cos(ang) * 52, y - 52 + Math.sin(ang) * 44 + 14,
    );
    g.stroke();
  }
}

// --- track: aspal + curb merah-putih + garis start kotak-kotak ---
function drawTrack(g, track) {
  const pts = track.points;
  const n = pts.length;
  // Badan aspal (lebar penuh).
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
  }
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = (track.halfWidth + TRACK_CURB_W) * 2;
  g.stroke();
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = track.halfWidth * 2;
  g.stroke();
  // Garis tengah putus-putus kuning.
  g.strokeStyle = 'rgba(255, 217, 74, 0.75)';
  g.lineWidth = 4;
  g.setLineDash([26, 30]);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
  }
  g.closePath();
  g.stroke();
  g.setLineDash([]);
  // Curb merah-putih di kedua tepi.
  drawCurb(g, track, 1);
  drawCurb(g, track, -1);
  // Jalan Pemalang Sawah (shortcut 1): tanah berlumpur.
  drawShortcutPath(g, track.paddyShortcut, PALETTE.mud, PALETTE.mudDark);
  // Jembatan Bambu (shortcut 2): papan bambu di atas kanal.
  drawBambooBridge(g, track.bambooBridge);
  // Garis start/finish kotak-kotak.
  drawStartLine(g, track);
}

const TRACK_CURB_W = 12;

function drawCurb(g, track, side) {
  const pts = track.points;
  const n = pts.length;
  const SEG = 14;
  for (let i = 0; i < n; i += SEG) {
    const p = pts[i];
    const t = track.tangents[i];
    const nx = -t[1] * side;
    const ny = t[0] * side;
    const q = pts[(i + SEG) % n];
    const t2 = track.tangents[(i + SEG) % n];
    const nx2 = -t2[1] * side;
    const ny2 = t2[0] * side;
    g.fillStyle = (Math.floor(i / SEG) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
    g.beginPath();
    g.moveTo(p[0] + nx * track.halfWidth, p[1] + ny * track.halfWidth);
    g.lineTo(q[0] + nx2 * track.halfWidth, q[1] + ny2 * track.halfWidth);
    g.lineTo(q[0] + nx2 * (track.halfWidth + TRACK_CURB_W), q[1] + ny2 * (track.halfWidth + TRACK_CURB_W));
    g.lineTo(p[0] + nx * (track.halfWidth + TRACK_CURB_W), p[1] + ny * (track.halfWidth + TRACK_CURB_W));
    g.closePath();
    g.fill();
  }
}

function drawShortcutPath(g, sc, fill, edge) {
  g.beginPath();
  sc.points.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = edge;
  g.lineWidth = sc.halfWidth * 2 + 8;
  g.stroke();
  g.strokeStyle = fill;
  g.lineWidth = sc.halfWidth * 2;
  g.stroke();
  // Jejak lumpur.
  g.fillStyle = 'rgba(60, 42, 20, 0.5)';
  for (let i = 2; i < sc.points.length - 2; i += 4) {
    const p = sc.points[i];
    g.beginPath();
    g.ellipse(p[0], p[1], 7, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function drawBambooBridge(g, sc) {
  g.beginPath();
  sc.points.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = PALETTE.bambooDark;
  g.lineWidth = sc.halfWidth * 2 + 6;
  g.stroke();
  g.strokeStyle = PALETTE.bamboo;
  g.lineWidth = sc.halfWidth * 2;
  g.stroke();
  // Papan bambu melintang.
  g.strokeStyle = 'rgba(120, 85, 35, 0.8)';
  g.lineWidth = 3;
  for (let i = 1; i < sc.points.length - 1; i += 2) {
    const p = sc.points[i];
    const q = sc.points[i + 1] || sc.points[i];
    const dx = q[0] - sc.points[i - 1][0];
    const dy = q[1] - sc.points[i - 1][1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    g.beginPath();
    g.moveTo(p[0] - nx * sc.halfWidth, p[1] - ny * sc.halfWidth);
    g.lineTo(p[0] + nx * sc.halfWidth, p[1] + ny * sc.halfWidth);
    g.stroke();
  }
}

function drawStartLine(g, track) {
  const p = track.points[0];
  const t = track.tangents[0];
  const nx = -t[1];
  const ny = t[0];
  const cell = 15;
  const rows = 2;
  const cols = Math.floor((track.halfWidth * 2) / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const along = (r - rows / 2 + 0.5) * cell;
      const across = (c - cols / 2 + 0.5) * cell;
      const x = p[0] + t[0] * along + nx * across;
      const y = p[1] + t[1] * along + ny * across;
      g.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(t[1], t[0]));
      g.fillRect(-cell / 2, -cell / 2, cell, cell);
      g.restore();
    }
  }
}

// --- item box besek "?" ---
function drawItemBoxes(g, track, time) {
  for (const box of track.itemBoxes) {
    if (box.taken) continue;
    const bob = Math.sin(time * 3 + box.sampleIndex) * 3;
    g.save();
    g.translate(box.x, box.y + bob);
    // Besek: keranjang anyaman cokelat + tanda "?" emas.
    g.fillStyle = '#a4713a';
    g.beginPath();
    g.ellipse(0, 0, 22, 18, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#7a4f22';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, 22, 18, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(-22, 0);
    g.lineTo(22, 0);
    g.moveTo(0, -18);
    g.lineTo(0, 18);
    g.stroke();
    g.fillStyle = PALETTE.hudAccent;
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 0, 1);
    g.restore();
  }
}

// --- proyektil + hazard item ---
function drawItemWorld(g, world) {
  for (const p of world.projectiles) {
    g.save();
    g.translate(p.x, p.y);
    g.fillStyle = '#e5322b';
    g.beginPath();
    g.arc(0, 0, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffd21f';
    g.beginPath();
    g.arc(-3, -3, 4, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  for (const h of world.hazards) {
    g.save();
    g.translate(h.x, h.y);
    if (h.kind === 'durian') {
      g.fillStyle = '#c9a227';
      g.beginPath();
      g.arc(0, 0, 13, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8a6d12';
      g.lineWidth = 2;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(ang) * 6, Math.sin(ang) * 6);
        g.lineTo(Math.cos(ang) * 14, Math.sin(ang) * 14);
        g.stroke();
      }
    } else {
      // Slick Kecap Manis: genangan cokelat mengkilap.
      g.fillStyle = 'rgba(74, 44, 20, 0.85)';
      g.beginPath();
      g.ellipse(0, 0, 20, 13, 0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255, 220, 160, 0.5)';
      g.beginPath();
      g.ellipse(-5, -4, 8, 4, 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

// --- satu kart top-down ---
function drawKart(g, kart, time) {
  g.save();
  g.translate(kart.x, kart.y);
  // Asap drift di belakang.
  for (const s of kart.smoke) {
    g.fillStyle = `rgba(245, 242, 232, ${Math.max(0, s.life * 1.4)})`;
    g.beginPath();
    g.arc(s.x - kart.x, s.y - kart.y, 9 + (0.55 - s.life) * 14, 0, Math.PI * 2);
    g.fill();
  }
  // Jejak boost.
  for (const tr of kart.trail) {
    g.fillStyle = `rgba(255, 170, 40, ${Math.max(0, tr.life * 1.8)})`;
    g.beginPath();
    g.arc(tr.x - kart.x, tr.y - kart.y, 7, 0, Math.PI * 2);
    g.fill();
  }
  // Miring saat drift.
  const tilt = kart.drifting ? kart.driftDir * 0.22 : 0;
  g.rotate(kart.angle + tilt);
  // Bayangan.
  g.fillStyle = 'rgba(0, 0, 0, 0.28)';
  g.beginPath();
  g.ellipse(3, 5, 22, 15, 0, 0, Math.PI * 2);
  g.fill();
  // Roda.
  g.fillStyle = '#1a1a1a';
  const wheels = [[-12, -15], [12, -15], [-12, 15], [12, 15]];
  for (const [wx, wy] of wheels) g.fillRect(wx - 5, wy - 4, 10, 8);
  // Badan kart: warna pembalap.
  g.fillStyle = kart.color;
  roundRect(g, -20, -13, 40, 26, 7);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 2;
  roundRect(g, -20, -13, 40, 26, 7);
  g.stroke();
  // Hidung + sayap belakang.
  g.fillStyle = shadeColor(kart.color, -25);
  g.fillRect(-24, -9, 6, 18);
  g.fillRect(16, -14, 5, 28);
  // Pengemudi: helm bundar + visor.
  g.fillStyle = kart.isPlayer ? '#fff7e0' : '#222';
  g.beginPath();
  g.arc(2, 0, 8, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3d8fb8';
  g.fillRect(2, -5, 6, 10);
  // Shield Kerupuk: lingkaran pelindung.
  if (kart.shield) {
    g.strokeStyle = 'rgba(242, 227, 198, 0.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 27 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // Label "KAMU" + panah kecil di atas kart pemain.
  if (kart.isPlayer) {
    g.save();
    g.translate(kart.x, kart.y - 34);
    g.fillStyle = '#ffd21f';
    g.beginPath();
    g.moveTo(0, 10);
    g.lineTo(-7, 0);
    g.lineTo(7, 0);
    g.closePath();
    g.fill();
    g.font = 'bold 13px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.strokeText('KAMU', 0, -2);
    g.fillStyle = '#fff';
    g.fillText('KAMU', 0, -2);
    g.restore();
  }
  // Label "KENA SAMBAL!" + bintang pusing + jejak putaran saat kart sedang
  // berputar kena hit (spinTime > 0): hit yang memutar tepat 1x harus
  // TERBACA di gambar — kart miring 180 derajat saja tidak cukup jelas.
  if (kart.spinTime > 0) {
    g.save();
    g.translate(kart.x, kart.y);
    // Jejak putaran: 3 busur melingkar di sekeliling kart.
    g.strokeStyle = 'rgba(255, 210, 31, 0.9)';
    g.lineWidth = 4;
    for (let a = 0; a < 3; a++) {
      const a0 = a * (Math.PI * 2 / 3) + time * 2;
      g.beginPath();
      g.arc(0, 0, 34, a0, a0 + 1.1);
      g.stroke();
    }
    // 3 bintang pusing yang mengorbit di atas kart.
    g.fillStyle = '#ffd21f';
    for (let i = 0; i < 3; i++) {
      const ang = time * 5 + (i * Math.PI * 2) / 3;
      drawStar(g, Math.cos(ang) * 30, Math.sin(ang) * 30 - 6, 8);
    }
    g.restore();
    g.save();
    g.translate(kart.x, kart.y - 56);
    g.font = 'bold 17px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.strokeText('KENA SAMBAL!', 0, 0);
    g.fillStyle = '#ffd21f';
    g.fillText('KENA SAMBAL!', 0, 0);
    g.restore();
  }
  // Teks "JATUH!" saat jatuh dari jembatan.
  if (kart.fellOff > 0) {
    g.save();
    g.translate(kart.x, kart.y - 52);
    g.font = 'bold 18px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.strokeText('JATUH!', 0, 0);
    g.fillStyle = '#ff5a4a';
    g.fillText('JATUH!', 0, 0);
    g.restore();
  }
}

function drawStar(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function shadeColor(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const gg = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${gg},${b})`;
}

// --- HUD ---
function drawHUD(g, race) {
  const player = race.karts[race.playerIndex];
  const best = playerBestLap(race);
  const w = VIEW_W;
  // Panel atas.
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, 12, 10, 560, 64, 10);
  g.fill();
  g.fillStyle = PALETTE.hudText;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = 'bold 24px sans-serif';
  g.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 28, 32);
  g.fillStyle = PALETTE.hudAccent;
  g.font = 'bold 28px sans-serif';
  g.fillText(`POS ${player.position}/${RACER_COUNT}`, 150, 32);
  g.fillStyle = PALETTE.hudText;
  g.font = '20px sans-serif';
  g.fillText(`TIME ${formatRaceTime(race.time)}`, 300, 26);
  g.fillText(`BEST ${formatRaceTime(best)}`, 300, 54);
  g.font = 'bold 20px sans-serif';
  g.fillStyle = player.boostTime > 0 ? '#ff9a3d' : PALETTE.hudText;
  g.fillText(`${Math.round(Math.abs(player.speed) * 0.5)} km/j`, 470, 32);

  // Slot item (ikon + nama).
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, 12, 84, 260, 56, 10);
  g.fill();
  g.font = 'bold 15px sans-serif';
  g.fillStyle = '#cfe3b0';
  g.fillText('ITEM', 28, 104);
  if (player.item) {
    const it = ITEMS[player.item];
    g.font = '26px sans-serif';
    g.fillText(it.emoji, 28, 128);
    g.fillStyle = it.color === '#f2e3c6' ? '#fff' : it.color;
    g.font = 'bold 19px sans-serif';
    g.fillText(it.name, 62, 128);
  } else {
    g.fillStyle = '#9db08a';
    g.font = '16px sans-serif';
    g.fillText('— kosong, ambil besek "?"', 62, 128); // dipendekkan: teks lama meluber keluar panel 260px
  }

  // Meter drift / boost.
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, 12, 150, 260, 44, 10);
  g.fill();
  g.font = 'bold 14px sans-serif';
  g.fillStyle = '#cfe3b0';
  g.fillText(player.drifting ? 'DRIFT! Lepas = MINI-TURBO' : (player.boostTime > 0 ? 'BOOST!' : 'DRIFT (tahan Spasi di tikungan)'), 28, 166);
  const meter = player.boostTime > 0 ? 1 : player.driftMeter;
  g.fillStyle = '#2c3a26';
  roundRect(g, 28, 174, 228, 12, 6);
  g.fill();
  g.fillStyle = player.boostTime > 0 ? '#ff9a3d' : (meter >= 0.35 ? '#ffd21f' : '#7fae4e');
  if (meter > 0.01) {
    roundRect(g, 28, 174, 228 * meter, 12, 6);
    g.fill();
  }

  // Menara posisi 1-8 (kiri bawah).
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, 12, VIEW_H - 218, 190, 206, 10);
  g.fill();
  g.font = 'bold 15px sans-serif';
  g.fillStyle = PALETTE.hudAccent;
  g.fillText('POSISI', 28, VIEW_H - 198);
  const order = positionOrder(race.karts);
  order.forEach((k, i) => {
    const y = VIEW_H - 176 + i * 20;
    g.fillStyle = k.color;
    g.fillRect(28, y - 6, 14, 12);
    g.font = (k.isPlayer ? 'bold ' : '') + '15px sans-serif';
    g.fillStyle = k.isPlayer ? '#ffd21f' : PALETTE.hudText;
    g.fillText(`${i + 1}. ${k.name}${k.isPlayer ? ' (KAMU)' : ''}`, 48, y + 1);
  });

  // Minimap (kanan bawah): outline track + 8 titik kart.
  drawMinimap(g, race);

  // Peringatan keluar track + cara kembali (tombol R).
  if (player.offTrack && (race.state === 'racing')) {
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,0.8)';
    g.strokeText('KELUAR TRACK! Tekan R untuk kembali ke aspal', VIEW_W / 2, VIEW_H - 40);
    g.fillStyle = '#ff5a4a';
    g.fillText('KELUAR TRACK! Tekan R untuk kembali ke aspal', VIEW_W / 2, VIEW_H - 40);
  }
}

function positionOrder(karts) {
  return [...karts].sort((a, b) => a.position - b.position);
}

function drawMinimap(g, race) {
  const track = race.track;
  const mw = 230;
  const mh = 150;
  const mx = VIEW_W - mw - 14;
  const my = VIEW_H - mh - 14;
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, mx - 6, my - 6, mw + 12, mh + 12, 10);
  g.fill();
  const sx = mw / 3600;
  const sy = mh / 2600;
  g.strokeStyle = '#f5f2e8';
  g.lineWidth = 3;
  g.beginPath();
  track.points.forEach((p, i) => {
    const x = mx + p[0] * sx;
    const y = my + p[1] * sy;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.closePath();
  g.stroke();
  // Shortcut di minimap.
  g.strokeStyle = '#c89a5b';
  g.lineWidth = 2;
  g.beginPath();
  track.bambooBridge.points.forEach((p, i) => {
    const x = mx + p[0] * sx;
    const y = my + p[1] * sy;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.stroke();
  // Titik kart.
  for (const k of race.karts) {
    g.fillStyle = k.color;
    g.strokeStyle = k.isPlayer ? '#000' : 'rgba(0,0,0,0.4)';
    g.lineWidth = k.isPlayer ? 2 : 1;
    g.beginPath();
    g.arc(mx + k.x * sx, my + k.y * sy, k.isPlayer ? 6 : 4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.font = 'bold 13px sans-serif';
  g.fillStyle = PALETTE.hudText;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.strokeText('MINIMAP — Terasering Ubud', mx, my - 12);
  g.fillText('MINIMAP — Terasering Ubud', mx, my - 12);
}

// --- countdown 3-2-1-GO + lampu ---
function drawCountdown(g, race) {
  const cx = VIEW_W / 2;
  const cy = 190;
  // Lampu: 3 bulat, menyala sesuai hitung mundur.
  const lit = race.countdownShown;
  for (let i = 0; i < 3; i++) {
    const x = cx - 70 + i * 70;
    g.fillStyle = 'rgba(20,26,18,0.8)';
    g.beginPath();
    g.arc(x, cy - 60, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = i < lit ? '#ff3b30' : '#3a3a3a';
    if (race.countdown <= 0.6) g.fillStyle = '#2fae4e';
    g.beginPath();
    g.arc(x, cy - 60, 19, 0, Math.PI * 2);
    g.fill();
  }
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const label = race.countdown > 0.6 ? String(Math.max(1, race.countdownShown)) : 'GO!';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.strokeText(label, cx, cy + 40);
  g.fillStyle = race.countdown > 0.6 ? '#fff' : '#2fae4e';
  g.fillText(label, cx, cy + 40);
}

// --- banner finish ---
// "Waktu total" di sini = waktu finish pemain (player.finishTime), bukan
// race.time — lihat catatan di baris Waktu total di bawah.
function drawFinishBanner(g, race) {
  const player = race.karts[race.playerIndex];
  const best = playerBestLap(race);
  const won = player.position === 1;
  g.fillStyle = 'rgba(10, 14, 8, 0.45)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 620;
  const bh = 240;
  const bx = (VIEW_W - bw) / 2;
  const by = 464; // banner di bawah: kart pemain + garis finish tetap kelihatan di atasnya
  g.fillStyle = 'rgba(20, 26, 18, 0.92)';
  roundRect(g, bx, by, bw, bh, 16);
  g.fill();
  g.strokeStyle = PALETTE.hudAccent;
  g.lineWidth = 4;
  roundRect(g, bx, by, bw, bh, 16);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 60px sans-serif';
  g.fillStyle = won ? '#ffd21f' : '#fff';
  g.fillText(won ? 'JUARA 1!' : `FINISH — POS ${player.position}/8`, VIEW_W / 2, by + 52);
  g.font = '21px sans-serif';
  g.fillStyle = PALETTE.hudText;
  // Waktu total = waktu finish PEMAIN sendiri (bukan race.time yang terus
  // jalan sampai kart terakhir finish — selisihnya bisa 6 detik).
  g.fillText(`Waktu total: ${formatRaceTime(player.finishTime ?? race.time)}`, VIEW_W / 2, by + 118);
  g.fillText(`Best lap: ${formatRaceTime(best)}`, VIEW_W / 2, by + 148);
  g.fillText(`Posisi akhir: ${player.position} dari ${RACER_COUNT} kart`, VIEW_W / 2, by + 178);
  g.font = 'bold 19px sans-serif';
  g.fillStyle = PALETTE.hudAccent;
  g.fillText(won ? 'KAMU juara di Terasering Ubud!' : 'Coba lagi — kejar Sambal Mercon di lap 1!', VIEW_W / 2, by + 214);
}

// --- layar judul ---
function drawTitle(g, race) {
  g.fillStyle = 'rgba(10, 14, 8, 0.55)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 72px sans-serif';
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(0,0,0,0.65)';
  g.strokeText('KART SAWAH', VIEW_W / 2, 200);
  g.fillStyle = '#ffd21f';
  g.fillText('KART SAWAH', VIEW_W / 2, 200);
  g.font = 'bold 28px sans-serif';
  g.fillStyle = '#fff7e0';
  g.fillText('Balap Kart di Terasering Ubud, Bali — 8 kart, 3 lap, 12 tikungan, 2 jalan pintas', VIEW_W / 2, 268);
  g.font = '20px sans-serif';
  g.fillText('Panah / WASD = gas & belok   •   Spasi = drift (lepas = mini-turbo)', VIEW_W / 2, 330);
  g.fillText('E / Shift = pakai item   •   R = kembali ke track kalau nyasar', VIEW_W / 2, 362);
  g.font = 'bold 30px sans-serif';
  g.fillStyle = '#2fae4e';
  roundRect(g, VIEW_W / 2 - 170, 410, 340, 64, 12);
  g.fill();
  g.fillStyle = '#fff';
  g.fillText('▶  MULAI BALAPAN', VIEW_W / 2, 443);
  g.font = '17px sans-serif';
  g.fillStyle = '#cfe3b0';
  g.fillText('Klik tombol atau tekan Enter — shortcut: Jalan Pemalang Sawah & Jembatan Bambu', VIEW_W / 2, 520);
}

// --- frame utama ---
export function renderRace(g, race, time) {
  const player = race.karts[race.playerIndex];
  if (backgroundKey !== 'kart-sawah-v2') {
    backgroundCache = buildBackground(race.track);
    backgroundKey = 'kart-sawah-v2';
  }
  // Kamera mengikuti pemain, dijepit di batas dunia.
  const camX = Math.max(VIEW_W / 2 / CAMERA_ZOOM, Math.min(3600 - VIEW_W / 2 / CAMERA_ZOOM, player.x));
  const camY = Math.max(VIEW_H / 2 / CAMERA_ZOOM, Math.min(2600 - VIEW_H / 2 / CAMERA_ZOOM, player.y));
  g.save();
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  g.translate(VIEW_W / 2, VIEW_H / 2);
  g.scale(CAMERA_ZOOM, CAMERA_ZOOM);
  g.translate(-camX, -camY);
  g.drawImage(backgroundCache, 0, 0);
  drawTrack(g, race.track);
  drawItemBoxes(g, race.track, time);
  drawItemWorld(g, race.itemWorld);
  // Kart diurutkan: yang jauh dari kamera dulu (tidak tumpang tindih aneh).
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(g, k, time);
  g.restore();

  drawHUD(g, race);
  if (race.state === 'title') drawTitle(g, race);
  if (race.state === 'countdown') drawCountdown(g, race);
  if (race.state === 'finished' || race.karts.every((k) => k.finished)) drawFinishBanner(g, race);
}
