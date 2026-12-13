(function (root) {
  "use strict";

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.ensure();
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(freq, duration, type, volume, delay = 0) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playCard(quality, combo = 0) {
      if (quality === "perfect") {
        const pitchShift = Math.min(combo, 6) * 28;
        this.playTone(587.33 + pitchShift, 0.14, "triangle", 0.14, 0);
        this.playTone(880.0 + pitchShift * 1.4, 0.22, "sine", 0.14, 0.05);
      } else if (quality === "good") {
        this.playTone(340, 0.09, "triangle", 0.11, 0);
      } else {
        this.playTone(185, 0.16, "sawtooth", 0.09, 0);
      }
    }

    playFloorComplete() {
      this.playTone(523.25, 0.12, "triangle", 0.12, 0);
      this.playTone(659.25, 0.12, "triangle", 0.12, 0.07);
      this.playTone(783.99, 0.22, "triangle", 0.14, 0.14);
    }

    playCollapse() {
      for (let i = 0; i < 6; i++) {
        this.playTone(220 - i * 24, 0.18, "sawtooth", 0.08, i * 0.045);
      }
    }
  }

  root.TrumpTowerAudio = SoundFX;
})(window);
