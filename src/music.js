/**
 * src/music.js
 * 纯离线 Web Audio 梦幻圣诞八音盒合成器 (水晶钟琴音色 + 柔和泛音延音 + 幂等平滑淡入启停)
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerMusicModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initMusicModule(App) {
  "use strict";

  class HolidayMusicBox {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.delayNode = null;
      this.isPlaying = false;
      this.timer = null;
      this.noteIndex = 0;
      this.targetMasterVolume = 0.85;

      // "We Wish You a Merry Christmas" + "Jingle Bells" dreamy celesta arrangement
      this.melody = [
        [60, 1.0, 48], [65, 1.0, 53], [65, 0.5, null], [67, 0.5, null], [65, 0.5, null], [64, 0.5, null],
        [62, 1.0, 50], [62, 1.0, 55], [62, 1.0, null],
        [67, 1.0, 52], [67, 0.5, null], [69, 0.5, null], [67, 0.5, null], [65, 0.5, null],
        [64, 1.0, 53], [60, 1.0, 48], [60, 1.0, null],
        [69, 1.0, 53], [69, 0.5, null], [70, 0.5, null], [69, 0.5, null], [67, 0.5, null],
        [65, 1.0, 50], [62, 1.0, 55], [60, 0.5, null], [60, 0.5, null],
        [62, 1.0, 55], [67, 1.0, 48], [64, 1.0, 52], [65, 2.2, 53], [0, 0.8, null],

        [64, 0.75, 48], [64, 0.75, null], [64, 1.5, 52],
        [64, 0.75, 48], [64, 0.75, null], [64, 1.5, 52],
        [64, 0.75, 48], [67, 0.75, 55], [60, 1.1, 52], [62, 0.4, null], [64, 2.2, 48], [0, 0.8, null],
        [65, 0.75, 53], [65, 0.75, null], [65, 1.1, 57], [65, 0.4, null],
        [65, 0.75, 53], [64, 0.75, 48], [64, 0.75, null], [64, 0.4, null], [64, 0.4, null],
        [67, 0.75, 55], [67, 0.75, null], [65, 0.75, 50], [62, 0.75, 55], [60, 2.4, 48], [0, 1.0, null]
      ];
    }

    midiToFreq(m) {
      return 440 * Math.pow(2, (m - 69) / 12);
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.targetMasterVolume;
        this.masterGain.connect(this.ctx.destination);

        // Soft dreamy echo feedback loop
        this.delayNode = this.ctx.createDelay(1.0);
        this.delayNode.delayTime.value = 0.28;
        const feedback = this.ctx.createGain();
        feedback.gain.value = 0.26;
        const wet = this.ctx.createGain();
        wet.gain.value = 0.24;

        this.delayNode.connect(feedback);
        feedback.connect(this.delayNode);
        this.delayNode.connect(wet);
        wet.connect(this.masterGain);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    playChime(midi, durationSec, volume = 0.13) {
      if (!this.ctx || !midi) return;
      const now = this.ctx.currentTime;
      const freq = this.midiToFreq(midi);

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const osc3 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq * 2.0, now);
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.16, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      // Subtle crystalline bell chime partial
      osc3.type = "sine";
      osc3.frequency.setValueAtTime(freq * 3.0, now);
      const g3 = this.ctx.createGain();
      g3.gain.setValueAtTime(0.06, now);
      g3.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(durationSec * 1.65, 1.05));

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      osc3.connect(g3);
      g3.connect(gain);

      gain.connect(this.masterGain);
      if (this.delayNode) gain.connect(this.delayNode);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      const stopAt = now + Math.max(durationSec * 1.75, 1.15);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);
    }

    step() {
      if (!this.isPlaying) return;
      const [leadMidi, beats, bassMidi] = this.melody[this.noteIndex];
      const beatSec = 0.43;
      if (leadMidi > 0) this.playChime(leadMidi + 12, beats * beatSec, 0.12);
      if (bassMidi) this.playChime(bassMidi + 12, beats * beatSec * 1.9, 0.052);

      this.noteIndex = (this.noteIndex + 1) % this.melody.length;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.step(), beats * beatSec * 1000);
    }

    // 幂等平滑淡入启动：启幕点击与重播调用时绝不误反转播放状态
    startWithFadeIn(fadeSec = 1.6) {
      this.init();
      if (!this.ctx) return false;
      if (this.isPlaying) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return true;
      }
      this.isPlaying = true;
      if (this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0.001, now);
        this.masterGain.gain.linearRampToValueAtTime(
          this.targetMasterVolume,
          now + Math.max(0.15, fadeSec)
        );
      }
      clearTimeout(this.timer);
      this.step();
      return true;
    }

    start(fadeSec = 1.6) {
      return this.startWithFadeIn(fadeSec);
    }

    stop() {
      this.isPlaying = false;
      clearTimeout(this.timer);
      this.timer = null;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
      }
      return false;
    }

    toggle() {
      if (this.isPlaying) {
        return this.stop();
      }
      return this.startWithFadeIn(0.45);
    }
  }

  App.musicBox = new HolidayMusicBox();
});
