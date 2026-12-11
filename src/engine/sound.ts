/**
 * STRATA Generative Web Audio Synth
 * Minimal, warm, Mini Metro / Mini Motorways-inspired pentatonic audio engine.
 * Zero external audio assets; gracefully no-ops in SSR, Node, and headless browsers.
 */

export interface SoundEngine {
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  playPlace: () => void;
  playConnect: () => void;
  playDelete: () => void;
  playSplit: () => void;
  playRepair: () => void;
  playFault: () => void;
  playMissionComplete: () => void;
}

interface AudioContextHost {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

interface ToneOptions {
  frequency: number;
  endFrequency?: number;
  type: OscillatorType;
  startTime: number;
  attackSec: number;
  durationSec: number;
  peakGain: number;
  filterCutoffHz?: number;
  filterEndCutoffHz?: number;
  detuneCents?: number;
}

// D Major Pentatonic palette — warm, luminous, architectural
const PLACE_MELODY_HZ: readonly number[] = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0,  // A4
  493.88, // B4
  587.33, // D5
  440.0,  // A4
  369.99, // F#4
];

const CONNECT_INTERVALS_HZ: readonly (readonly [number, number])[] = [
  [293.66, 440.0],  // D4 -> A4 (P5)
  [329.63, 493.88], // E4 -> B4 (P5)
  [369.99, 587.33], // F#4 -> D5 (m6)
  [440.0, 659.25],  // A4 -> E5 (P5)
];

const SPLIT_CRYSTAL_HZ: readonly number[] = [
  739.99, // F#5
  880.0,  // A5
  987.77, // B5
  1174.66, // D6
];

// Clean G Major triad within D Major harmonic field (IV chord — bright, healing emerald bloom)
const EMERALD_REPAIR_TRIAD_HZ: readonly number[] = [
  392.0,  // G4
  493.88, // B4
  587.33, // D5
];

// 4-note uplifting futuristic pentatonic arpeggio (D4 -> F#4 -> A4 -> D5)
const MISSION_COMPLETE_ARPEGGIO_HZ: readonly number[] = [
  293.66, // D4
  369.99, // F#4
  440.0,  // A4
  587.33, // D5
];

const MASTER_GAIN_LEVEL = 0.34;
const MIN_EXP_GAIN = 0.0001;

// Rate-limit windows (milliseconds) to keep audio serene even at 4x speed
const PLACE_COOLDOWN_MS = 45;
const CONNECT_COOLDOWN_MS = 55;
const DELETE_COOLDOWN_MS = 60;
const SPLIT_COOLDOWN_MS = 185;
const REPAIR_COOLDOWN_MS = 160;
const FAULT_COOLDOWN_MS = 380;
const MISSION_COMPLETE_COOLDOWN_MS = 600;

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function createSoundEngine(): SoundEngine {
  let enabled = true;
  let audioCtx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let masterFilter: BiquadFilterNode | null = null;

  let placeStep = 0;
  let connectStep = 0;
  let splitStep = 0;

  let lastPlaceMs = -Infinity;
  let lastConnectMs = -Infinity;
  let lastDeleteMs = -Infinity;
  let lastSplitMs = -Infinity;
  let lastRepairMs = -Infinity;
  let lastFaultMs = -Infinity;
  let lastCompleteMs = -Infinity;

  function ensureContext(): { ctx: AudioContext; destination: AudioNode } | null {
    if (!enabled) {
      return null;
    }
    if (typeof window === 'undefined') {
      return null;
    }

    try {
      if (!audioCtx) {
        const host = window as unknown as AudioContextHost;
        const AudioCtxCtor = host.AudioContext ?? host.webkitAudioContext;
        if (typeof AudioCtxCtor !== 'function') {
          return null;
        }

        const ctx = new AudioCtxCtor();
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(MASTER_GAIN_LEVEL, ctx.currentTime);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(4800, ctx.currentTime);
        filter.Q.setValueAtTime(0.65, ctx.currentTime);

        filter.connect(gain);
        gain.connect(ctx.destination);

        audioCtx = ctx;
        masterGain = gain;
        masterFilter = filter;
      }

      if (audioCtx.state === 'closed') {
        audioCtx = null;
        masterGain = null;
        masterFilter = null;
        return null;
      }

      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => undefined);
      }

      if (!masterFilter) {
        return null;
      }

      return { ctx: audioCtx, destination: masterFilter };
    } catch {
      return null;
    }
  }

  function scheduleTone(
    ctx: AudioContext,
    destination: AudioNode,
    options: ToneOptions,
  ): void {
    try {
      const {
        frequency,
        endFrequency,
        type,
        startTime,
        attackSec,
        durationSec,
        peakGain,
        filterCutoffHz,
        filterEndCutoffHz,
        detuneCents,
      } = options;

      const safePeak = Math.max(peakGain, MIN_EXP_GAIN * 2);
      const attackEnd = startTime + Math.max(attackSec, 0.003);
      const decayEnd = Math.max(attackEnd + 0.02, startTime + durationSec);
      const stopTime = decayEnd + 0.025;

      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, startTime);
      if (typeof endFrequency === 'number' && endFrequency > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFrequency, decayEnd);
      }
      if (typeof detuneCents === 'number') {
        osc.detune.setValueAtTime(detuneCents, startTime);
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(MIN_EXP_GAIN, startTime);
      env.gain.exponentialRampToValueAtTime(safePeak, attackEnd);
      env.gain.exponentialRampToValueAtTime(MIN_EXP_GAIN, decayEnd);
      env.gain.linearRampToValueAtTime(0, stopTime);

      let voiceFilter: BiquadFilterNode | null = null;
      if (typeof filterCutoffHz === 'number') {
        voiceFilter = ctx.createBiquadFilter();
        voiceFilter.type = 'lowpass';
        voiceFilter.frequency.setValueAtTime(filterCutoffHz, startTime);
        voiceFilter.Q.setValueAtTime(0.8, startTime);
        if (typeof filterEndCutoffHz === 'number' && filterEndCutoffHz > 0) {
          voiceFilter.frequency.exponentialRampToValueAtTime(filterEndCutoffHz, decayEnd);
        }
        osc.connect(voiceFilter);
        voiceFilter.connect(env);
      } else {
        osc.connect(env);
      }

      env.connect(destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          voiceFilter?.disconnect();
          env.disconnect();
        } catch {
          // Ignore teardown errors on closed contexts
        }
      };

      osc.start(startTime);
      osc.stop(stopTime);
    } catch {
      // Gracefully ignore scheduling failures in constrained audio environments
    }
  }

  function setEnabled(nextEnabled: boolean): void {
    enabled = nextEnabled;
    if (audioCtx && masterGain && audioCtx.state !== 'closed') {
      try {
        const t = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(t);
        masterGain.gain.setTargetAtTime(
          nextEnabled ? MASTER_GAIN_LEVEL : 0,
          t,
          0.025,
        );
      } catch {
        // Ignore ramp errors
      }
    }
  }

  function isEnabled(): boolean {
    return enabled;
  }

  function playPlace(): void {
    const tMs = nowMs();
    if (tMs - lastPlaceMs < PLACE_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastPlaceMs = tMs;

    const freq = PLACE_MELODY_HZ[placeStep % PLACE_MELODY_HZ.length];
    placeStep += 1;

    const t = audio.ctx.currentTime + 0.004;
    // Warm kalimba-like sine fundamental
    scheduleTone(audio.ctx, audio.destination, {
      frequency: freq,
      type: 'sine',
      startTime: t,
      attackSec: 0.009,
      durationSec: 0.29,
      peakGain: 0.34,
      filterCutoffHz: 2600,
      filterEndCutoffHz: 950,
    });
    // Subtle glassy octave shimmer
    scheduleTone(audio.ctx, audio.destination, {
      frequency: freq * 2,
      type: 'triangle',
      startTime: t,
      attackSec: 0.006,
      durationSec: 0.14,
      peakGain: 0.075,
      filterCutoffHz: 2400,
    });
  }

  function playConnect(): void {
    const tMs = nowMs();
    if (tMs - lastConnectMs < CONNECT_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastConnectMs = tMs;

    const [rootHz, upperHz] = CONNECT_INTERVALS_HZ[connectStep % CONNECT_INTERVALS_HZ.length];
    connectStep += 1;

    const t = audio.ctx.currentTime + 0.004;
    // First note: crisp click-free pluck
    scheduleTone(audio.ctx, audio.destination, {
      frequency: rootHz,
      type: 'triangle',
      startTime: t,
      attackSec: 0.006,
      durationSec: 0.16,
      peakGain: 0.22,
      filterCutoffHz: 2400,
    });
    // Ascending harmonic snap
    scheduleTone(audio.ctx, audio.destination, {
      frequency: upperHz,
      type: 'sine',
      startTime: t + 0.062,
      attackSec: 0.006,
      durationSec: 0.24,
      peakGain: 0.28,
      filterCutoffHz: 3200,
    });
  }

  function playDelete(): void {
    const tMs = nowMs();
    if (tMs - lastDeleteMs < DELETE_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastDeleteMs = tMs;

    const t = audio.ctx.currentTime + 0.003;
    // Subtle muted descending low pluck
    scheduleTone(audio.ctx, audio.destination, {
      frequency: 215,
      endFrequency: 128,
      type: 'triangle',
      startTime: t,
      attackSec: 0.007,
      durationSec: 0.135,
      peakGain: 0.24,
      filterCutoffHz: 620,
      filterEndCutoffHz: 240,
    });
    scheduleTone(audio.ctx, audio.destination, {
      frequency: 146.83, // D3 soft body
      endFrequency: 110.0,
      type: 'sine',
      startTime: t,
      attackSec: 0.008,
      durationSec: 0.15,
      peakGain: 0.16,
    });
  }

  function playSplit(): void {
    const tMs = nowMs();
    // Strict rate-limit so heavy freight waves at 4x speed stay crystalline, never spammy
    if (tMs - lastSplitMs < SPLIT_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastSplitMs = tMs;

    const freq = SPLIT_CRYSTAL_HZ[splitStep % SPLIT_CRYSTAL_HZ.length];
    splitStep += 1;

    const t = audio.ctx.currentTime + 0.003;
    scheduleTone(audio.ctx, audio.destination, {
      frequency: freq,
      endFrequency: freq * 1.015,
      type: 'sine',
      startTime: t,
      attackSec: 0.004,
      durationSec: 0.095,
      peakGain: 0.115,
      filterCutoffHz: 4200,
    });
    // Tiny micro-harmonic ping 28ms later evoking cargo splitting into neat packets
    scheduleTone(audio.ctx, audio.destination, {
      frequency: freq * 1.25,
      type: 'sine',
      startTime: t + 0.028,
      attackSec: 0.003,
      durationSec: 0.07,
      peakGain: 0.06,
      filterCutoffHz: 4400,
    });
  }

  function playRepair(): void {
    const tMs = nowMs();
    if (tMs - lastRepairMs < REPAIR_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastRepairMs = tMs;

    const t = audio.ctx.currentTime + 0.004;
    // Warm ascending emerald triad (G4 -> B4 -> D5)
    EMERALD_REPAIR_TRIAD_HZ.forEach((freq, idx) => {
      const noteStart = t + idx * 0.072;
      scheduleTone(audio.ctx, audio.destination, {
        frequency: freq,
        type: 'sine',
        startTime: noteStart,
        attackSec: 0.014,
        durationSec: 0.34 + idx * 0.05,
        peakGain: 0.22 + idx * 0.025,
        filterCutoffHz: 1500 + idx * 450,
        filterEndCutoffHz: 2800,
      });
      scheduleTone(audio.ctx, audio.destination, {
        frequency: freq,
        type: 'triangle',
        startTime: noteStart,
        attackSec: 0.016,
        durationSec: 0.26 + idx * 0.04,
        peakGain: 0.075,
        detuneCents: 3,
        filterCutoffHz: 1800,
      });
    });
  }

  function playFault(): void {
    const tMs = nowMs();
    if (tMs - lastFaultMs < FAULT_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastFaultMs = tMs;

    const t = audio.ctx.currentTime + 0.005;
    // Low muted bass double-pulse — serious yet never harsh or grating
    scheduleTone(audio.ctx, audio.destination, {
      frequency: 98.0, // G2
      endFrequency: 73.42, // D2
      type: 'sine',
      startTime: t,
      attackSec: 0.018,
      durationSec: 0.26,
      peakGain: 0.34,
      filterCutoffHz: 280,
    });
    scheduleTone(audio.ctx, audio.destination, {
      frequency: 82.41, // E2
      endFrequency: 65.41, // C2
      type: 'triangle',
      startTime: t + 0.135,
      attackSec: 0.02,
      durationSec: 0.32,
      peakGain: 0.26,
      filterCutoffHz: 240,
      filterEndCutoffHz: 140,
    });
  }

  function playMissionComplete(): void {
    const tMs = nowMs();
    if (tMs - lastCompleteMs < MISSION_COMPLETE_COOLDOWN_MS) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }
    lastCompleteMs = tMs;

    const t = audio.ctx.currentTime + 0.008;
    // Uplifting 4-note futuristic pentatonic arpeggio with gentle shimmer tail
    MISSION_COMPLETE_ARPEGGIO_HZ.forEach((freq, idx) => {
      const noteStart = t + idx * 0.095;
      const isFinal = idx === MISSION_COMPLETE_ARPEGGIO_HZ.length - 1;
      const duration = isFinal ? 0.72 : 0.44;

      scheduleTone(audio.ctx, audio.destination, {
        frequency: freq,
        type: 'sine',
        startTime: noteStart,
        attackSec: 0.012,
        durationSec: duration,
        peakGain: isFinal ? 0.32 : 0.24,
        filterCutoffHz: 3400,
      });

      scheduleTone(audio.ctx, audio.destination, {
        frequency: freq,
        type: 'triangle',
        startTime: noteStart,
        attackSec: 0.015,
        durationSec: duration * 0.82,
        peakGain: isFinal ? 0.12 : 0.09,
        detuneCents: idx % 2 === 0 ? 2.5 : -2.5,
        filterCutoffHz: 2800,
        filterEndCutoffHz: 1400,
      });
    });

    // Airy high-fifth harmonic halo on the final resolution note
    const finalNoteStart = t + (MISSION_COMPLETE_ARPEGGIO_HZ.length - 1) * 0.095 + 0.02;
    scheduleTone(audio.ctx, audio.destination, {
      frequency: 880.0, // A5
      type: 'sine',
      startTime: finalNoteStart,
      attackSec: 0.03,
      durationSec: 0.65,
      peakGain: 0.09,
      filterCutoffHz: 3600,
    });
  }

  return {
    setEnabled,
    isEnabled,
    playPlace,
    playConnect,
    playDelete,
    playSplit,
    playRepair,
    playFault,
    playMissionComplete,
  };
}

export const soundEngine: SoundEngine = createSoundEngine();
export default soundEngine;
