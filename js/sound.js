(function (global) {
  'use strict';

  const SiSePai = (global.SiSePai = global.SiSePai || {});

  let ctx = null;
  let enabled = true; // SFX enabled
  let musicEnabled = true; // BGM enabled
  let musicVolume = 0.5; // 0..1 user setting

  // BGM audio graph nodes
  let bgmMaster = null;
  let bgmComp = null;
  let bgmDry = null;
  let bgmDelay = null;
  let bgmDelayFilter = null;
  let bgmDelayGain = null;
  let bgmFeedback = null;

  // BGM scheduler state
  let bgmTimer = null;
  let bgmRunning = false;
  let bgmStep = 0;
  let nextStepTime = 0;
  let userUnlocked = false;
  let tabHidden = false;
  let duckTimer = null;
  let isDucked = false;

  // Relaxed Taiwanese tea-house tempo (~78 BPM)
  const STEP_DUR = 60 / 78 / 2; // 8th note (~0.3846s)
  const LOOKAHEAD_SEC = 0.28;
  const SCHED_INTERVAL_MS = 100;

  // Frequencies (D Major Pentatonic + warm G/C# passing support in bass)
  const N = {
    D2: 73.42, E2: 82.41, Fs2: 92.50, G2: 98.00, A2: 110.00, B2: 123.47,
    D3: 146.83, E3: 164.81, Fs3: 185.00, G3: 196.00, A3: 220.00, B3: 246.94,
    D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.00, A4: 440.00, B4: 493.88,
    D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880.00,
  };

  // 16 bars × 8 eighth-note steps = 128 steps (~49s seamless loop)
  // Melody notes: [noteKey, durInSteps, velocity, graceNoteKey?]
  const MELODY = [
    // --- Section A: Peaceful Opening (D | Bm | G | A) ---
    ['Fs4', 2, 0.72], null, ['A4', 2, 0.68], null, ['B4', 1, 0.62], ['A4', 1, 0.56], ['Fs4', 2, 0.66], null,
    ['D5', 3, 0.76, 'B4'], null, null, ['B4', 1, 0.6], ['A4', 2, 0.66], null, ['Fs4', 2, 0.58], null,
    ['E4', 2, 0.64], null, ['Fs4', 1, 0.56], ['A4', 1, 0.66], ['B4', 2, 0.72], null, ['D5', 2, 0.68], null,
    ['A4', 4, 0.74, 'B4'], null, null, null, ['Fs4', 2, 0.6], null, ['E4', 2, 0.56], null,

    // --- Section B: Lively Parlor Sway (Em | A | D | Bm) ---
    ['E4', 1, 0.62], ['G4', 1, 0.64], ['A4', 2, 0.7], null, ['B4', 2, 0.68], null, ['D5', 2, 0.74], null,
    ['E5', 3, 0.74, 'D5'], null, null, ['D5', 1, 0.6], ['B4', 2, 0.66], null, ['A4', 2, 0.62], null,
    ['Fs4', 1, 0.62], ['A4', 1, 0.66], ['D5', 2, 0.78], null, ['E5', 1, 0.62], ['D5', 1, 0.58], ['B4', 2, 0.68], null,
    ['B4', 2, 0.66], null, ['A4', 2, 0.68], null, ['Fs4', 3, 0.72, 'E4'], null, null, null,

    // --- Section C: Nostalgic Bridge (G | D | Em | A) ---
    ['B4', 3, 0.76, 'A4'], null, null, ['D5', 1, 0.66], ['E5', 2, 0.72], null, ['D5', 2, 0.64], null,
    ['A4', 2, 0.72], null, ['Fs4', 2, 0.64], null, ['A4', 2, 0.66], null, ['D4', 2, 0.58], null,
    ['E4', 2, 0.64], null, ['G4', 2, 0.68], null, ['B4', 2, 0.7], null, ['A4', 2, 0.66], null,
    ['A4', 3, 0.72, 'Fs4'], null, null, ['E4', 1, 0.58], ['Fs4', 2, 0.62], null, ['A4', 2, 0.64], null,

    // --- Section D: Gentle Resolution (Bm | G | A | D) ---
    ['D5', 2, 0.74], null, ['B4', 2, 0.66], null, ['A4', 2, 0.64], null, ['Fs4', 2, 0.6], null,
    ['G4', 2, 0.66], null, ['B4', 1, 0.6], ['D5', 1, 0.7], ['B4', 2, 0.68], null, ['A4', 2, 0.6], null,
    ['Fs4', 2, 0.64], null, ['E4', 2, 0.62], null, ['D4', 1, 0.56], ['E4', 1, 0.6], ['Fs4', 2, 0.64], null,
    ['D4', 4, 0.76, 'E4'], null, null, null, null, null, ['A3', 2, 0.5], null,
  ];

  // Bar chord progression matching the 16 bars above
  // Each chord: { bass, fifth, arp: [n1, n2, n3], flute }
  const CHORDS = [
    // Section A
    { bass: 'D2', fifth: 'A2', arp: ['D3', 'A3', 'Fs4'], flute: 'A4' },
    { bass: 'B2', fifth: 'Fs3', arp: ['B2', 'Fs3', 'D4'], flute: 'Fs4' },
    { bass: 'G2', fifth: 'D3', arp: ['G2', 'D3', 'B3'], flute: 'B4' },
    { bass: 'A2', fifth: 'E3', arp: ['A2', 'E3', 'A3'], flute: 'E4' },
    // Section B
    { bass: 'E2', fifth: 'B2', arp: ['E3', 'B3', 'G4'], flute: 'B4' },
    { bass: 'A2', fifth: 'E3', arp: ['A2', 'E3', 'B3'], flute: 'A4' },
    { bass: 'D2', fifth: 'A2', arp: ['D3', 'A3', 'Fs4'], flute: 'D5' },
    { bass: 'B2', fifth: 'Fs3', arp: ['B2', 'Fs3', 'D4'], flute: 'Fs4' },
    // Section C
    { bass: 'G2', fifth: 'D3', arp: ['G2', 'D3', 'B3'], flute: 'G4' },
    { bass: 'D2', fifth: 'A2', arp: ['D3', 'A3', 'Fs4'], flute: 'Fs4' },
    { bass: 'E2', fifth: 'B2', arp: ['E3', 'B3', 'G4'], flute: 'G4' },
    { bass: 'A2', fifth: 'E3', arp: ['A2', 'E3', 'A3'], flute: 'E4' },
    // Section D
    { bass: 'B2', fifth: 'Fs3', arp: ['B2', 'Fs3', 'D4'], flute: 'A4' },
    { bass: 'G2', fifth: 'D3', arp: ['G2', 'D3', 'B3'], flute: 'G4' },
    { bass: 'A2', fifth: 'E3', arp: ['A2', 'E3', 'A3'], flute: 'E4' },
    { bass: 'D2', fifth: 'A2', arp: ['D3', 'A3', 'D4'], flute: 'Fs4' },
  ];

  function createRawContext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      setupBgmGraph(ctx);
    }
    return ctx;
  }

  function setupBgmGraph(ac) {
    bgmMaster = ac.createGain();
    bgmMaster.gain.value = 0.0001;

    // Gentle compressor so the music sounds warm, clear, and never clips
    if (ac.createDynamicsCompressor) {
      bgmComp = ac.createDynamicsCompressor();
      bgmComp.threshold.value = -12;
      bgmComp.knee.value = 14;
      bgmComp.ratio.value = 4;
      bgmComp.attack.value = 0.01;
      bgmComp.release.value = 0.18;
      bgmMaster.connect(bgmComp);
      bgmComp.connect(ac.destination);
    } else {
      bgmMaster.connect(ac.destination);
    }

    // Dry bus
    bgmDry = ac.createGain();
    bgmDry.gain.value = 0.94;
    bgmDry.connect(bgmMaster);

    // Soft wooden tea-house echo
    bgmDelay = ac.createDelay(1.0);
    bgmDelay.delayTime.value = 0.285;

    bgmDelayFilter = ac.createBiquadFilter();
    bgmDelayFilter.type = 'lowpass';
    bgmDelayFilter.frequency.value = 1950;

    bgmFeedback = ac.createGain();
    bgmFeedback.gain.value = 0.26;

    bgmDelayGain = ac.createGain();
    bgmDelayGain.gain.value = 0.3;

    bgmDry.connect(bgmDelay);
    bgmDelay.connect(bgmDelayFilter);
    bgmDelayFilter.connect(bgmFeedback);
    bgmFeedback.connect(bgmDelay);
    bgmDelayFilter.connect(bgmDelayGain);
    bgmDelayGain.connect(bgmMaster);
  }

  function targetBgmGain() {
    if (!musicEnabled || tabHidden) return 0.0001;
    const base = Math.max(0, Math.min(1, musicVolume)) * 0.68;
    const scaled = isDucked ? base * 0.24 : base;
    return Math.max(0.0001, scaled);
  }

  function updateBgmGain(rampSec) {
    if (!ctx || !bgmMaster) return;
    const now = ctx.currentTime;
    const target = targetBgmGain();
    const dur = rampSec != null ? rampSec : 0.22;
    bgmMaster.gain.cancelScheduledValues(now);
    const cur = bgmMaster.gain.value;
    bgmMaster.gain.setValueAtTime(Math.max(0.0001, Number.isFinite(cur) ? cur : 0.0001), now);
    bgmMaster.gain.linearRampToValueAtTime(target, now + dur);
  }

  function ensureContext() {
    if (!enabled) return null;
    const ac = createRawContext();
    if (!ac) return null;
    if (ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    return ac;
  }

  function duckMusic(durationSec) {
    if (!musicEnabled || !bgmRunning || !ctx || !bgmMaster) return;
    isDucked = true;
    updateBgmGain(0.12);
    if (duckTimer) clearTimeout(duckTimer);
    duckTimer = setTimeout(() => {
      isDucked = false;
      updateBgmGain(0.65);
      duckTimer = null;
    }, Math.max(300, (durationSec || 1.2) * 1000));
  }

  // ================= SFX =================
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
    duckMusic(2.0);
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.09, 0.18, 0.27, 0.42, 0.52];
    const durs = [0.16, 0.16, 0.18, 0.24, 0.16, 0.48];
    for (let i = 0; i < notes.length; i++) {
      playTone(notes[i], durs[i], i === notes.length - 1 ? 'sine' : 'triangle', 0.14, times[i]);
    }
  }

  function playDrawGame() {
    duckMusic(1.5);
    playTone(440, 0.2, 'sine', 0.1, 0, 392);
    playTone(392, 0.25, 'sine', 0.1, 0.18, 330);
    playTone(330, 0.35, 'sine', 0.09, 0.36, 294);
  }

  function playFlower() {
    duckMusic(1.8);
    playTone(784, 0.14, 'sine', 0.13, 0);
    playTone(987.77, 0.14, 'sine', 0.13, 0.08);
    playTone(1174.66, 0.22, 'sine', 0.14, 0.16);
    playTone(1567.98, 0.36, 'sine', 0.12, 0.24);
  }

  // ================= BGM INSTRUMENTS =================
  function playGuzheng(freq, time, dur, velocity, graceFreq) {
    if (!ctx || !bgmDry) return;
    const vol = (velocity || 0.7) * 0.44;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, time);
    filter.frequency.exponentialRampToValueAtTime(860, time + Math.max(0.28, dur * 0.85));
    filter.Q.value = 1.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.012);
    env.gain.exponentialRampToValueAtTime(vol * 0.46, time + 0.16);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.5);

    // Main string (warm triangle)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    if (graceFreq) {
      osc1.frequency.setValueAtTime(graceFreq, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.075);
    } else {
      osc1.frequency.setValueAtTime(freq, time);
    }

    // Subtle octave shimmer (sine overtone)
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.18;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    env.connect(bgmDry);

    const stopAt = time + dur + 0.52;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  function playArp(freq, time, velocity) {
    if (!ctx || !bgmDry) return;
    const vol = (velocity || 0.35) * 0.26;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1250, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + 0.65);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.95);

    osc.connect(filter);
    filter.connect(env);
    env.connect(bgmDry);

    osc.start(time);
    osc.stop(time + 1.0);
  }

  function playBass(freq, time, dur) {
    if (!ctx || !bgmDry) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.value = 380;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.3);

    osc.connect(filter);
    filter.connect(env);
    env.connect(bgmDry);

    osc.start(time);
    osc.stop(time + dur + 0.35);
  }

  function playFlutePad(freq, time, dur) {
    if (!ctx || !bgmDry) return;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    // Gentle breath vibrato
    lfo.type = 'sine';
    lfo.frequency.value = 4.9;
    lfoGain.gain.value = 2.6;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 1400;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.16, time + 0.45);
    env.gain.setValueAtTime(0.16, time + Math.max(0.5, dur - 0.55));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.25);

    osc.connect(filter);
    filter.connect(env);
    env.connect(bgmDry);

    const stopAt = time + dur + 0.3;
    osc.start(time);
    lfo.start(time);
    osc.stop(stopAt);
    lfo.stop(stopAt);
  }

  function playWoodTick(time, accent) {
    if (!ctx || !bgmDry) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 690 : 540, time);
    osc.frequency.exponentialRampToValueAtTime(accent ? 440 : 350, time + 0.038);

    const vol = accent ? 0.11 : 0.07;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    osc.connect(env);
    env.connect(bgmDry);

    osc.start(time);
    osc.stop(time + 0.065);
  }

  function scheduleStep(stepIndex, time) {
    const barIndex = Math.floor(stepIndex / 8) % CHORDS.length;
    const beatInBar = stepIndex % 8;
    const chord = CHORDS[barIndex];

    // Main Guzheng melody
    const m = MELODY[stepIndex % MELODY.length];
    if (m) {
      const [noteKey, durSteps, vel, graceKey] = m;
      const freq = N[noteKey];
      const grace = graceKey ? N[graceKey] : null;
      if (freq) {
        playGuzheng(freq, time, durSteps * STEP_DUR, vel, grace);
      }
    }

    // Bass root on beat 1, soft fifth on beat 3
    if (beatInBar === 0) {
      playBass(N[chord.bass], time, STEP_DUR * 3.8);
    } else if (beatInBar === 4) {
      playBass(N[chord.fifth], time, STEP_DUR * 3.2);
    }

    // Soft arpeggio accompaniment filling space cleanly
    if (beatInBar === 1) {
      playArp(N[chord.arp[0]], time, 0.38);
    } else if (beatInBar === 2) {
      playArp(N[chord.arp[1]], time, 0.32);
    } else if (beatInBar === 5) {
      playArp(N[chord.arp[1]], time, 0.32);
    } else if (beatInBar === 6) {
      playArp(N[chord.arp[2]], time, 0.28);
    }

    // Soft bamboo-flute pad swelling every 2 bars for warmth
    if (beatInBar === 0 && barIndex % 2 === 0) {
      playFlutePad(N[chord.flute], time, STEP_DUR * 14.5);
    }

    // Very subtle wooden tabletop pulse (gentle tea-house rhythm)
    if (beatInBar === 0) {
      playWoodTick(time, true);
    } else if (beatInBar === 4) {
      playWoodTick(time, false);
    } else if (beatInBar === 6 && barIndex % 2 === 1) {
      playWoodTick(time, false);
    }
  }

  function schedulerTick() {
    if (!ctx || !bgmRunning || !musicEnabled || tabHidden) return;
    if (ctx.state === 'suspended') return;

    // If tab slept or resumed after a long stall, resync smoothly
    if (nextStepTime < ctx.currentTime - 0.5) {
      nextStepTime = ctx.currentTime + 0.08;
    }

    while (nextStepTime < ctx.currentTime + LOOKAHEAD_SEC) {
      scheduleStep(bgmStep, nextStepTime);
      bgmStep = (bgmStep + 1) % MELODY.length;
      nextStepTime += STEP_DUR;
    }
  }

  function startMusic() {
    if (!musicEnabled || tabHidden) return;
    const ac = createRawContext();
    if (!ac) return;

    startMusicLoop(ac);
    if (ac.state === 'suspended') {
      ac.resume().then(() => {
        if (musicEnabled && !tabHidden) {
          startMusicLoop(ac);
          nextStepTime = ac.currentTime + 0.05;
          updateBgmGain(0.45);
          schedulerTick();
        }
      }).catch(() => {});
    }
  }

  function startMusicLoop(ac) {
    if (bgmRunning) {
      updateBgmGain(0.35);
      return;
    }
    bgmRunning = true;
    nextStepTime = ac.currentTime + 0.05;
    updateBgmGain(0.45);
    if (bgmTimer) clearInterval(bgmTimer);
    bgmTimer = setInterval(schedulerTick, SCHED_INTERVAL_MS);
    schedulerTick();
  }

  function isMusicPlaying() {
    return bgmRunning && !!ctx && ctx.state === 'running' && musicEnabled && !tabHidden;
  }

  function stopMusic() {
    bgmRunning = false;
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    updateBgmGain(0.28);
  }

  function unlock() {
    userUnlocked = true;
    if (musicEnabled && !tabHidden) {
      startMusic();
    }
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function isEnabled() {
    return enabled;
  }

  function setMusicEnabled(val) {
    musicEnabled = !!val;
    if (musicEnabled) {
      if (userUnlocked && !tabHidden) {
        startMusic();
      }
    } else {
      stopMusic();
    }
  }

  function isMusicEnabled() {
    return musicEnabled;
  }

  function setMusicVolume(val) {
    const num = Number(val);
    musicVolume = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0.5;
    updateBgmGain(0.12);
  }

  function getMusicVolume() {
    return musicVolume;
  }

  // Pause/resume gently when browser tab visibility changes
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      tabHidden = !!document.hidden;
      if (!bgmRunning) {
        if (!tabHidden && musicEnabled && userUnlocked) startMusic();
        return;
      }
      if (tabHidden) {
        updateBgmGain(0.2);
      } else if (musicEnabled && ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        nextStepTime = ctx.currentTime + 0.1;
        updateBgmGain(0.5);
      }
    });
  }

  SiSePai.Sound = {
    setEnabled,
    isEnabled,
    setMusicEnabled,
    isMusicEnabled,
    isMusicPlaying,
    setMusicVolume,
    getMusicVolume,
    unlock,
    startMusic,
    stopMusic,
    duckMusic,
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
