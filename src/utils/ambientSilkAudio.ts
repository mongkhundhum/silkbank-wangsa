import { ShowcaseMusicMode } from '../types/silkBank';

/**
 * Pure Web Audio API Thai/Isan Pentatonic Ambient Silk Synthesizer
 * + Optional Custom Audio Player (HTTPS MP3/WAV or local booth file).
 * Plays gentle warm khim/phin-inspired pentatonic notes with soft echo,
 * requiring zero external audio files or internet access.
 */
class AmbientSilkAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOsc1: OscillatorNode | null = null;
  private padOsc2: OscillatorNode | null = null;
  private noteTimer: number | null = null;
  private harmonyTimers: Set<number> = new Set();
  private customAudioEl: HTMLAudioElement | null = null;

  private playing = false;
  private sessionToken = 0;
  private currentMode: ShowcaseMusicMode = 'MUTED';
  private volume = 0.35;
  private stepIndex = 0;

  // D major pentatonic frequencies (D4 -> A5) for soothing, warm exhibition ambiance
  private readonly scaleHz = [
    293.66, // D4
    329.63, // E4
    369.99, // F#4
    440.0, // A4
    493.88, // B4
    587.33, // D5
    659.25, // E5
    739.99, // F#5
    880.0, // A5
  ];

  // Gentle flowing melodic sequence (indices into scaleHz, -1 = soft breath rest)
  private readonly melodyPattern = [
    0, 2, 3, 5, 4, 3, 2, -1,
    3, 5, 6, 7, 5, 4, 3, -1,
    1, 3, 4, 6, 5, 3, 2, -1,
    0, 3, 5, 8, 6, 5, 3, -1,
  ];

  public isPlaying(): boolean {
    return this.playing;
  }

  public getMode(): ShowcaseMusicMode {
    return this.currentMode;
  }

  public async start(
    mode: ShowcaseMusicMode,
    volume: number,
    customAudioUrl?: string
  ): Promise<boolean> {
    this.stop();
    const token = this.sessionToken;
    this.volume = Math.min(1, Math.max(0, volume));
    this.currentMode = mode;

    if (mode === 'MUTED') {
      return false;
    }

    if (mode === 'CUSTOM_AUDIO' && customAudioUrl) {
      const ok = await this.startCustomAudio(customAudioUrl, token);
      if (token !== this.sessionToken) return false;
      if (ok) return true;
      // Fallback gracefully to built-in ambient synthesizer if custom URL fails
      this.currentMode = 'BUILTIN_SILK';
    }

    return this.startBuiltInSynth(token);
  }

  private async startCustomAudio(url: string, token: number): Promise<boolean> {
    try {
      const audio = new Audio(url);
      audio.loop = true;
      audio.volume = Math.min(1, Math.max(0, this.volume));
      audio.crossOrigin = 'anonymous';
      await audio.play();
      if (token !== this.sessionToken) {
        audio.pause();
        audio.src = '';
        return false;
      }
      this.customAudioEl = audio;
      this.playing = true;
      return true;
    } catch {
      return false;
    }
  }

  private async startBuiltInSynth(token: number): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (token !== this.sessionToken || ctx.state !== 'running') {
        await ctx.close().catch(() => undefined);
        return false;
      }

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(
        Math.max(0.001, this.volume * 0.45),
        ctx.currentTime + 1.4
      );
      master.connect(ctx.destination);

      // Gentle stereo-like echo delay bus
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1400;

      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(master);

      // Very soft background drone pad (D3 + A3)
      const padGain = ctx.createGain();
      padGain.gain.value = 0.08;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 460;
      padGain.connect(padFilter);
      padFilter.connect(master);

      const padOsc1 = ctx.createOscillator();
      padOsc1.type = 'sine';
      padOsc1.frequency.value = 146.83; // D3
      padOsc1.connect(padGain);
      padOsc1.start();

      const padOsc2 = ctx.createOscillator();
      padOsc2.type = 'triangle';
      padOsc2.frequency.value = 220.0; // A3
      padOsc2.connect(padGain);
      padOsc2.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.padOsc1 = padOsc1;
      this.padOsc2 = padOsc2;
      this.playing = true;
      this.stepIndex = 0;

      const playNextPluck = () => {
        if (!this.playing || token !== this.sessionToken || this.ctx !== ctx) {
          return;
        }
        const idx = this.melodyPattern[this.stepIndex % this.melodyPattern.length];
        this.stepIndex += 1;

        if (idx >= 0) {
          this.triggerSilkNote(this.scaleHz[idx], ctx, master, delay);
          // Occasional soft octave harmony
          if (this.stepIndex % 4 === 1 && idx + 2 < this.scaleHz.length) {
            const harmonyId = window.setTimeout(() => {
              this.harmonyTimers.delete(harmonyId);
              if (
                this.playing &&
                token === this.sessionToken &&
                this.ctx === ctx
              ) {
                this.triggerSilkNote(
                  this.scaleHz[idx + 2],
                  ctx,
                  master,
                  delay,
                  0.14
                );
              }
            }, 260);
            this.harmonyTimers.add(harmonyId);
          }
        }
      };

      playNextPluck();
      this.noteTimer = window.setInterval(playNextPluck, 1050);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  private triggerSilkNote(
    freq: number,
    ctx: AudioContext,
    master: GainNode,
    delay: DelayNode,
    amp = 0.28
  ): void {
    if (
      ctx.state !== 'running' ||
      master.context !== ctx ||
      delay.context !== ctx
    ) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq * 2, now);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.16;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(680, now + 2.2);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    osc.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    gain.connect(delay);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + 2.7);
    subOsc.stop(now + 2.7);
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.min(1, Math.max(0, nextVolume));
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.volume;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.45),
        this.ctx.currentTime,
        0.12
      );
    }
  }

  public stop(): void {
    this.sessionToken += 1;
    this.playing = false;
    if (this.noteTimer !== null) {
      window.clearInterval(this.noteTimer);
      this.noteTimer = null;
    }
    this.harmonyTimers.forEach((tid) => window.clearTimeout(tid));
    this.harmonyTimers.clear();
    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.src = '';
      } catch {
        // ignore
      }
      this.customAudioEl = null;
    }
    if (this.padOsc1) {
      try {
        this.padOsc1.stop();
      } catch {
        // ignore
      }
      this.padOsc1 = null;
    }
    if (this.padOsc2) {
      try {
        this.padOsc2.stop();
      } catch {
        // ignore
      }
      this.padOsc2 = null;
    }
    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      toClose.close().catch(() => undefined);
    }
  }
}

export const ambientSilkAudio = new AmbientSilkAudioEngine();
