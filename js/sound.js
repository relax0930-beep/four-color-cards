(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay, endFreq) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playClick() {
    playTone(680, 0.045, 'triangle', 0.07, 0, 420);
  }

  function playDraw() {
    playTone(360, 0.06, 'sine', 0.08, 0, 520);
  }

  function playDiscard() {
    playTone(290, 0.07, 'triangle', 0.12, 0, 145);
    playTone(880, 0.03, 'sine', 0.04, 0.005, 520);
  }

  function playChi() {
    playTone(523.25, 0.12, 'triangle', 0.13, 0);
    playTone(659.25, 0.16, 'triangle', 0.13, 0.07);
  }

  function playPong() {
    playTone(392.0, 0.1, 'triangle', 0.16, 0, 320);
    playTone(587.33, 0.18, 'triangle', 0.15, 0.06, 520);
  }

  function playKai() {
    playTone(440, 0.12, 'sawtooth', 0.07, 0);
    playTone(554.37, 0.14, 'triangle', 0.12, 0.06);
    playTone(659.25, 0.18, 'triangle', 0.14, 0.12);
    playTone(880, 0.28, 'sine', 0.14, 0.18);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.09, 0.18, 0.27, 0.42, 0.52];
    const durs = [0.16, 0.16, 0.18, 0.24, 0.16, 0.48];
    for (let i = 0; i < notes.length; i++) {
      playTone(notes[i], durs[i], i === notes.length - 1 ? 'sine' : 'triangle', 0.14, times[i]);
    }
  }

  function playDrawGame() {
    playTone(440, 0.2, 'sine', 0.1, 0, 392);
    playTone(392, 0.25, 'sine', 0.1, 0.18, 330);
    playTone(330, 0.35, 'sine', 0.09, 0.36, 294);
  }

  function playFlower() {
    playTone(784, 0.14, 'sine', 0.13, 0);
    playTone(987.77, 0.14, 'sine', 0.13, 0.08);
    playTone(1174.66, 0.22, 'sine', 0.14, 0.16);
    playTone(1567.98, 0.36, 'sine', 0.12, 0.24);
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function isEnabled() {
    return enabled;
  }

  SiSePai.Sound = {
    setEnabled,
    isEnabled,
    playClick,
    playDraw,
    playDiscard,
    playChi,
    playPong,
    playKai,
    playWin,
    playDrawGame,
    playFlower,
  };
})(typeof window !== 'undefined' ? window : globalThis);
