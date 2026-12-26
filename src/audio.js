/**
 * Procedural Web Audio synthesizer for V10 supercar engine,
 * tire screech, nitro boost, collisions, and race countdown cues.
 */
export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.engineGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.osc3 = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.nitroGain = null;
    this.nitroFilter = null;
    this.lastGear = 1;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.ctx.destination);

    // Subtle waveshaper for exhaust rasp
    const shaper = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    shaper.curve = curve;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 3.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.001;

    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.osc3 = this.ctx.createOscillator();
    this.osc3.type = 'sawtooth';

    const g1 = this.ctx.createGain(); g1.gain.value = 0.42;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.36;
    const g3 = this.ctx.createGain(); g3.gain.value = 0.22;

    this.osc1.connect(g1).connect(shaper);
    this.osc2.connect(g2).connect(shaper);
    this.osc3.connect(g3).connect(shaper);
    shaper.connect(this.engineFilter).connect(this.engineGain).connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    // Shared noise buffer for tires & nitro
    const noiseLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      nd[i] = Math.random() * 2 - 1;
    }

    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1450;
    this.screechFilter.Q.value = 7.5;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(this.screechFilter).connect(this.screechGain).connect(this.master);
    screechSrc.start();

    const nitroSrc = this.ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;
    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 480;
    this.nitroFilter.Q.value = 1.6;
    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(this.nitroFilter).connect(this.nitroGain).connect(this.master);
    nitroSrc.start();

    this.initialized = true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  update(rpmNorm, throttle, gear, slip, nitroActive, active) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.06, now, 0.1);
      this.osc1.frequency.setTargetAtTime(58, now, 0.08);
      this.osc2.frequency.setTargetAtTime(116, now, 0.08);
      this.osc3.frequency.setTargetAtTime(174, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(240, now, 0.1);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      this.nitroGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // V10 pitch sweep
    const baseFreq = 56 + rpmNorm * 165 + (nitroActive ? 22 : 0);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.03);
    this.osc3.frequency.setTargetAtTime(baseFreq * 2.51, now, 0.03);

    const cut = 260 + rpmNorm * 1850 + throttle * 900 + (nitroActive ? 900 : 0);
    this.engineFilter.frequency.setTargetAtTime(cut, now, 0.04);
    const eVol = 0.11 + throttle * 0.16 + rpmNorm * 0.08;
    this.engineGain.gain.setTargetAtTime(eVol, now, 0.04);

    if (gear > this.lastGear && throttle > 0.3) {
      this.playShiftPop();
    }
    this.lastGear = gear;

    const sAmt = Math.min(1, Math.max(0, (slip - 0.25) * 1.35));
    this.screechGain.gain.setTargetAtTime(sAmt * 0.13, now, 0.05);
    this.screechFilter.frequency.setTargetAtTime(1180 + sAmt * 680, now, 0.06);

    this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.22 : 0, now, 0.06);
    this.nitroFilter.frequency.setTargetAtTime(nitroActive ? 680 + rpmNorm * 500 : 320, now, 0.06);
  }

  playShiftPop() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playCrash(intensity = 0.6) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    g.gain.setValueAtTime(Math.min(0.45, intensity * 0.42), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playCountdown(go = false) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = go ? [523.25, 659.25, 1046.5] : [440];
    freqs.forEach((f) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = go ? 'triangle' : 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(go ? 0.16 : 0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.55 : 0.22));
      osc.connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + (go ? 0.58 : 0.25));
    });
  }
}
