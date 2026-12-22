// KART SAWAH — config.js
// Satu-satunya tempat konstanta tuning, palet golden hour, dan daftar item.
// Semua modul lain mengimpor dari sini supaya angka balapan konsisten.

export const GAME_TITLE = 'KART SAWAH';
export const GAME_SUBTITLE = 'Balap Kart di Terasering Ubud, Bali';
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;
export const PLAYER_INDEX = 7; // "KAMU", kart kuning, start paling belakang (8/8)

// --- fisika kart (px, detik) ---
export const KART_TOP_SPEED = 430; // kecepatan lurus maksimal
export const KART_ACCEL = 340; // px/detik^2 saat gas
export const KART_BRAKE = 520;
export const KART_REVERSE_SPEED = 140;
export const KART_TURN_RATE = 2.9; // rad/detik pada kecepatan penuh
export const KART_DRAG = 0.55; // gesekan saat lepas gas
export const KART_OFFTRACK_SPEED = 175; // rumput / sawah
export const KART_MUD_SPEED = 215; // jalan pematang berlumpur
export const KART_BOOST_MULTIPLIER = 1.38; // pengali kecepatan saat boost
export const KART_MINI_TURBO_FILL_TIME = 1.15; // detik drift sampai meter penuh
export const KART_MINI_TURBO_MIN = 0.35; // meter minimum supaya lepas drift = boost
export const KART_SPIN_TIME = 0.75; // durasi berputar tepat 1x (360 derajat)
export const KART_RADIUS = 17; // radius tabrakan kart

// --- track ---
export const TRACK_HALF_WIDTH = 62; // setengah lebar aspal
export const TRACK_CURB_WIDTH = 12; // lebar curb merah-putih di tepi aspal
export const BRIDGE_HALF_WIDTH = 26; // jembatan bambu sempit
export const ITEM_BOX_RESPAWN = 4.5; // detik sampai besek "?" muncul lagi
export const ITEM_BOX_RADIUS = 26;

// --- palet golden hour Ubud ---
export const PALETTE = {
  sky: '#ffe9b8',
  terraceFar: '#7fae4e',
  terraceMid: '#5f9c3f',
  terraceNear: '#4c8a33',
  terraceDark: '#3a6e28',
  water: '#5fb3d9',
  waterDeep: '#3d8fb8',
  mud: '#8a6b45',
  mudDark: '#6e5233',
  asphalt: '#3c3f4a',
  asphaltEdge: '#2c2f38',
  curbRed: '#d93b3b',
  curbWhite: '#f5f2e8',
  bamboo: '#c89a5b',
  bambooDark: '#9c743a',
  straw: '#e0b95c',
  strawDark: '#b98f3a',
  hudPanel: 'rgba(20, 26, 18, 0.72)',
  hudText: '#fff7e0',
  hudAccent: '#ffd94a',
  playerYellow: '#ffd21f',
};

// --- daftar item khas Indonesia (urutan = urutan tampil di HUD) ---
export const ITEMS = {
  sambal: { name: 'Sambal Mercon', color: '#e5322b', emoji: '🌶️', desc: 'Tembak ke depan, rival berputar 1x' },
  durian: { name: 'Durian', color: '#c9a227', emoji: '🟡', desc: 'Jatuhkan di belakang, yang kena berputar 1x' },
  esTeh: { name: 'Es Teh Manis', color: '#e88a2a', emoji: '🧋', desc: 'Boost kecepatan 2 detik' },
  kerupuk: { name: 'Kerupuk', color: '#f2e3c6', emoji: '🛡️', desc: 'Shield: menahan 1 hit' },
  kecap: { name: 'Kecap Manis', color: '#4a2c14', emoji: '🍶', desc: 'Slick di belakang, rival melintir' },
};

// Peluang roll item berbobot posisi: belakang lebih sering dapat item serang.
export const ITEM_ROLL_TABLE = {
  front: [ // posisi 1-3
    { item: 'esTeh', w: 30 }, { item: 'kerupuk', w: 30 }, { item: 'kecap', w: 20 },
    { item: 'durian', w: 12 }, { item: 'sambal', w: 8 },
  ],
  mid: [ // posisi 4-6
    { item: 'sambal', w: 25 }, { item: 'durian', w: 25 }, { item: 'esTeh', w: 20 },
    { item: 'kerupuk', w: 15 }, { item: 'kecap', w: 15 },
  ],
  back: [ // posisi 7-8
    { item: 'sambal', w: 35 }, { item: 'durian', w: 30 }, { item: 'esTeh', w: 20 },
    { item: 'kerupuk', w: 8 }, { item: 'kecap', w: 7 },
  ],
};

// --- 8 pembalap: nama, warna, posisi start (formasi grid 3-2-3-2) ---
export const RACERS = [
  { name: 'Bimo', color: '#e5322b', gridRow: 0, gridCol: 0 },
  { name: 'Sari', color: '#ff7ab8', gridRow: 0, gridCol: 1 },
  { name: 'Agus', color: '#2b7de5', gridRow: 0, gridCol: 2 },
  { name: 'Dewi', color: '#8a4fd0', gridRow: 1, gridCol: 0 },
  { name: 'Joko', color: '#2fae4e', gridRow: 1, gridCol: 1 },
  { name: 'Putri', color: '#ff7f2a', gridRow: 2, gridCol: 0 },
  { name: 'Maya', color: '#f2f2f2', gridRow: 2, gridCol: 1 },
  { name: 'KAMU', color: '#ffd21f', gridRow: 3, gridCol: 0, isPlayer: true },
];
