// KART SAWAH — audio.js
// Suara sintetis WebAudio — tanpa file audio, tanpa network.
// Mesin (oscillator mengikuti kecepatan), pickup, boost, tabrakan,
// dan jingle gamelan pentatonik saat finish.

export function createAudio() {
  const audio = {
    ctx: null,
    engineOsc: null,
    engineGain: null,
    master: null,
    muted: false,
    ensure() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        // Mesin: sawtooth rendah + lowpass, frekuensi ikut kecepatan.
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.master);
        this.engineOsc.start();
      } catch {
        this.ctx = null;
      }
    },
    setEngine(speedNorm, racing) {
      if (!this.ctx || !this.engineOsc) return;
      const target = racing ? 0.05 + speedNorm * 0.11 : 0;
      this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      this.engineOsc.frequency.setTargetAtTime(55 + speedNorm * 130, this.ctx.currentTime, 0.08);
    },
    blip(freq, dur, type, vol) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol || 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    play(name) {
      if (!this.ctx || this.muted) return;
      switch (name) {
        case 'count':
          this.blip(440, 0.14, 'square', 0.2);
          break;
        case 'go':
          this.blip(880, 0.3, 'square', 0.25);
          this.blip(1320, 0.3, 'sine', 0.15);
          break;
        case 'pickup':
          this.blip(660, 0.08, 'sine', 0.25);
          setTimeout(() => this.blip(990, 0.12, 'sine', 0.25), 70);
          break;
        case 'shoot':
          this.blip(300, 0.16, 'sawtooth', 0.2);
          break;
        case 'drop':
          this.blip(220, 0.12, 'triangle', 0.2);
          break;
        case 'boost': {
          // Semburan: noise naik.
          const t = this.ctx.currentTime;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(180, t);
          o.frequency.exponentialRampToValueAtTime(900, t + 0.4);
          g.gain.setValueAtTime(0.18, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
          o.connect(g);
          g.connect(this.master);
          o.start(t);
          o.stop(t + 0.5);
          break;
        }
        case 'hit':
          this.blip(90, 0.25, 'square', 0.35);
          break;
        case 'slide':
          this.blip(500, 0.2, 'sine', 0.15);
          break;
        case 'shield':
          this.blip(520, 0.1, 'triangle', 0.2);
          setTimeout(() => this.blip(780, 0.14, 'triangle', 0.2), 90);
          break;
        case 'win':
        case 'finish':
          // Jingle gamelan: pentatonik pelog (C D E G A) naik.
          [523, 587, 659, 784, 880, 1047].forEach((f, i) => {
            setTimeout(() => this.blip(f, 0.5, 'triangle', 0.22), i * 130);
          });
          break;
        default:
          break;
      }
    },
  };
  return audio;
}
