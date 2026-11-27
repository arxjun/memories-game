import type { GroundSurface } from './surfaces';
import { Difficulty, HidingSpotKind, WeatherType } from './types';

export type TrailerBgmTrackId = 'monsoon-epic' | 'midnight-pulse' | 'heritage-veena';

export const TRAILER_BGM_TRACKS: { id: TrailerBgmTrackId; label: string }[] = [
  { id: 'monsoon-epic', label: 'Monsoon Brass & Chenda' },
  { id: 'midnight-pulse', label: 'Midnight Stealth Synth' },
  { id: 'heritage-veena', label: 'Kuttanad Sunset Veena' },
];

class KeralaAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private masterVolume: number = 0.85;
  private ambienceVolume: number = 0.8;
  private sfxVolume: number = 0.9;
  private sfxMasterGain: GainNode | null = null;
  private lastFootstepAt = 0;
  private stepToggle = false;
  private whiteNoiseBuffer: AudioBuffer | null = null;

  // Ambient soundscape state
  private ambientMapId: string | null = null;
  private ambientDifficulty: Difficulty = 'DUSK';
  private currentWeather: WeatherType = 'CLEAR';
  private ambientPaused = false;
  private ambientTimerId: number | null = null;
  private ambientMasterGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private weatherGain: GainNode | null = null;
  private cicadaGain: GainNode | null = null;
  private cicadaFilter: BiquadFilterNode | null = null;
  private cicadaPanner: StereoPannerNode | null = null;
  private bedNodes: AudioNode[] = [];
  private bedSources: AudioScheduledSourceNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;

  // Cinematic Trailer BGM & Recording stream routing
  private trailerSpeakerGain: GainNode | null = null;
  private trailerRecordGain: GainNode | null = null;
  private trailerDest: MediaStreamAudioDestinationNode | null = null;
  private trailerNodes: AudioNode[] = [];
  private trailerSources: AudioScheduledSourceNode[] = [];
  private trailerTimerId: number | null = null;
  private trailerRunning = false;
  private trailerPaused = false;
  private trailerActIndex = 0;
  private trailerStep = 0;
  private trailerTrack: TrailerBgmTrackId = 'monsoon-epic';
  private trailerRainGain: GainNode | null = null;
  private trailerDroneOscs: { osc: OscillatorNode; baseFreq: number }[] = [];

  private ensureRawContext(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    this.ensureRawContext();
    if (this.ctx && this.ambientMapId && !this.ambientPaused && this.bedSources.length === 0) {
      this.startAmbientBed();
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brown-tinted noise for warmer natural ambience
      lastOut = (lastOut + 0.06 * white) / 1.06;
      data[i] = lastOut * 2.8;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteNoiseBuffer && this.whiteNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.whiteNoiseBuffer;
    }
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = buffer;
    return buffer;
  }

  private createPanner(ctx: AudioContext, pan: number): AudioNode | null {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), ctx.currentTime);
      return panner;
    }
    return null;
  }

  private getSfxOut(ctx: AudioContext): AudioNode {
    if (!this.sfxMasterGain) {
      this.sfxMasterGain = ctx.createGain();
      this.sfxMasterGain.gain.setValueAtTime(
        this.muted ? 0 : this.masterVolume * this.sfxVolume,
        ctx.currentTime,
      );
      this.sfxMasterGain.connect(ctx.destination);
    }
    return this.sfxMasterGain;
  }

  private getEffectiveAmbienceGain(): number {
    return this.muted || this.ambientPaused ? 0 : this.masterVolume * this.ambienceVolume;
  }

  private getEffectiveSfxGain(): number {
    return this.muted ? 0 : this.masterVolume * this.sfxVolume;
  }

  private applyAudioBusGains() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.ambientMasterGain) {
      this.ambientMasterGain.gain.cancelScheduledValues(t);
      this.ambientMasterGain.gain.setTargetAtTime(this.getEffectiveAmbienceGain(), t, 0.08);
    }
    if (this.sfxMasterGain) {
      this.sfxMasterGain.gain.cancelScheduledValues(t);
      this.sfxMasterGain.gain.setTargetAtTime(this.getEffectiveSfxGain(), t, 0.05);
    }
    if (this.trailerSpeakerGain) {
      this.trailerSpeakerGain.gain.cancelScheduledValues(t);
      this.trailerSpeakerGain.gain.setTargetAtTime(
        this.muted || this.trailerPaused ? 0 : 0.9 * this.masterVolume,
        t,
        0.06,
      );
    }
  }

  private connectToAmbience(ctx: AudioContext, node: AudioNode, pan = 0) {
    if (!this.ambientMasterGain) {
      this.ambientMasterGain = ctx.createGain();
      this.ambientMasterGain.gain.setValueAtTime(
        this.getEffectiveAmbienceGain(),
        ctx.currentTime,
      );
      this.ambientMasterGain.connect(ctx.destination);
    }
    const panner = this.createPanner(ctx, pan);
    if (panner) {
      node.connect(panner);
      panner.connect(this.ambientMasterGain);
    } else {
      node.connect(this.ambientMasterGain);
    }
  }

  public setVolumes(vols: {
    masterVolume?: number;
    ambienceVolume?: number;
    sfxVolume?: number;
  }) {
    if (typeof vols.masterVolume === 'number') {
      this.masterVolume = Math.max(0, Math.min(1, vols.masterVolume));
    }
    if (typeof vols.ambienceVolume === 'number') {
      this.ambienceVolume = Math.max(0, Math.min(1, vols.ambienceVolume));
    }
    if (typeof vols.sfxVolume === 'number') {
      this.sfxVolume = Math.max(0, Math.min(1, vols.sfxVolume));
    }
    this.applyAudioBusGains();
  }

  public getVolumes() {
    return {
      masterVolume: this.masterVolume,
      ambienceVolume: this.ambienceVolume,
      sfxVolume: this.sfxVolume,
      muted: this.muted,
    };
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyAudioBusGains();
    if (!muted && this.ambientMapId && !this.ambientPaused) {
      this.ensureContext();
      if (this.ambientTimerId === null) {
        this.scheduleNextAmbientCue();
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    if (!this.muted) {
      this.ensureContext();
    }
  }

  // ==================== AMBIENT SOUNDSCAPES ====================

  public startAmbience(mapId: string, difficulty: Difficulty = 'DUSK') {
    this.stopAmbience();
    this.ambientMapId = mapId;
    this.ambientDifficulty = difficulty;
    this.ambientPaused = false;

    if (!this.muted) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.startAmbientBed();
      }
    }
    this.scheduleNextAmbientCue();
  }

  public setAmbiencePaused(paused: boolean) {
    this.ambientPaused = paused;
    this.applyAudioBusGains();
    if (paused) {
      if (this.ambientTimerId !== null) {
        window.clearTimeout(this.ambientTimerId);
        this.ambientTimerId = null;
      }
    } else if (this.ambientMapId && this.ambientTimerId === null) {
      this.scheduleNextAmbientCue();
    }
  }

  public stopAmbience() {
    this.ambientMapId = null;
    this.ambientPaused = false;

    if (this.ambientTimerId !== null) {
      window.clearTimeout(this.ambientTimerId);
      this.ambientTimerId = null;
    }
    this.stopAmbientBed();
  }

  public setWeather(weather: WeatherType) {
    this.currentWeather = weather;
    if (!this.ctx || !this.weatherGain || !this.weatherFilter) return;
    const t = this.ctx.currentTime;
    this.weatherGain.gain.cancelScheduledValues(t);
    if (weather === 'MONSOON_RAIN') {
      this.weatherFilter.type = 'bandpass';
      this.weatherFilter.frequency.setTargetAtTime(1450, t, 0.35);
      this.weatherFilter.Q.setTargetAtTime(0.65, t, 0.35);
      this.weatherGain.gain.setTargetAtTime(0.036, t, 0.45);
    } else if (weather === 'THICK_MIST') {
      this.weatherFilter.type = 'lowpass';
      this.weatherFilter.frequency.setTargetAtTime(250, t, 0.45);
      this.weatherFilter.Q.setTargetAtTime(0.9, t, 0.45);
      this.weatherGain.gain.setTargetAtTime(0.022, t, 0.55);
    } else {
      this.weatherGain.gain.setTargetAtTime(
        this.ambientDifficulty === 'MONSOON' ? 0.008 : 0.0001,
        t,
        0.5,
      );
    }
  }

  private stopAmbientBed() {
    for (const src of this.bedSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
      src.disconnect();
    }
    for (const node of this.bedNodes) {
      node.disconnect();
    }
    this.bedSources = [];
    this.bedNodes = [];
    this.weatherFilter = null;
    this.weatherGain = null;
    this.cicadaGain = null;
    this.cicadaFilter = null;
    this.cicadaPanner = null;
  }

  private startAmbientBed() {
    const ctx = this.ctx;
    if (!ctx || !this.ambientMapId || this.bedSources.length > 0) return;

    const t = ctx.currentTime;
    if (!this.ambientMasterGain) {
      this.ambientMasterGain = ctx.createGain();
      this.ambientMasterGain.connect(ctx.destination);
    }
    this.ambientMasterGain.gain.cancelScheduledValues(t);
    this.ambientMasterGain.gain.setValueAtTime(
      this.getEffectiveAmbienceGain(),
      t,
    );

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    const bedGain = ctx.createGain();

    // Gentle LFO to breathe natural swell into wind/water
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';

    if (this.ambientMapId === 'backwater-kadavu') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, t);
      filter.Q.setValueAtTime(0.9, t);
      bedGain.gain.setValueAtTime(0.028, t);
      lfo.frequency.setValueAtTime(0.18, t);
      lfoGain.gain.setValueAtTime(0.012, t);
    } else if (this.ambientMapId === 'temple-agraharam') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, t);
      bedGain.gain.setValueAtTime(0.02, t);
      lfo.frequency.setValueAtTime(0.11, t);
      lfoGain.gain.setValueAtTime(0.007, t);
    } else {
      // kollam-ashtamudi: coastal harbour tide & sea breeze
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(390, t);
      bedGain.gain.setValueAtTime(0.025, t);
      lfo.frequency.setValueAtTime(0.16, t);
      lfoGain.gain.setValueAtTime(0.011, t);
    }

    lfo.connect(lfoGain);
    lfoGain.connect(bedGain.gain);
    noise.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(this.ambientMasterGain);

    noise.start(t);
    lfo.start(t);
    this.bedSources.push(noise, lfo);
    this.bedNodes.push(filter, bedGain, lfoGain);

    // Dynamic weather audio layer (Monsoon rain / Thick mist wind)
    const weatherNoise = ctx.createBufferSource();
    weatherNoise.buffer = this.getNoiseBuffer(ctx);
    weatherNoise.loop = true;

    const weatherFilter = ctx.createBiquadFilter();
    weatherFilter.type = this.currentWeather === 'THICK_MIST' ? 'lowpass' : 'bandpass';
    weatherFilter.frequency.setValueAtTime(
      this.currentWeather === 'THICK_MIST' ? 250 : 1450,
      t,
    );
    weatherFilter.Q.setValueAtTime(0.7, t);

    const weatherGain = ctx.createGain();
    const initWeatherGain =
      this.currentWeather === 'MONSOON_RAIN'
        ? 0.036
        : this.currentWeather === 'THICK_MIST'
          ? 0.022
          : this.ambientDifficulty === 'MONSOON'
            ? 0.008
            : 0.0001;
    weatherGain.gain.setValueAtTime(initWeatherGain, t);

    weatherNoise.connect(weatherFilter);
    weatherFilter.connect(weatherGain);
    weatherGain.connect(this.ambientMasterGain);
    weatherNoise.start(t);

    this.weatherFilter = weatherFilter;
    this.weatherGain = weatherGain;
    this.bedSources.push(weatherNoise);
    this.bedNodes.push(weatherFilter, weatherGain);

    // Nighttime lush vegetation cicada chorus (volume & tone scale with foliage proximity)
    const cicadaNoise = ctx.createBufferSource();
    cicadaNoise.buffer = this.getWhiteNoiseBuffer(ctx);
    cicadaNoise.loop = true;

    const cicadaFilter = ctx.createBiquadFilter();
    cicadaFilter.type = 'bandpass';
    cicadaFilter.frequency.setValueAtTime(4750, t);
    cicadaFilter.Q.setValueAtTime(4.8, t);

    const cicadaLfo = ctx.createOscillator();
    const cicadaLfoGain = ctx.createGain();
    cicadaLfo.type = 'triangle';
    cicadaLfo.frequency.setValueAtTime(11.5, t);
    cicadaLfoGain.gain.setValueAtTime(0.012, t);

    const cicadaGain = ctx.createGain();
    cicadaGain.gain.setValueAtTime(0.0004, t);

    let cicadaOut: AudioNode = cicadaGain;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0, t);
      cicadaGain.connect(panner);
      panner.connect(this.ambientMasterGain);
      this.cicadaPanner = panner;
      this.bedNodes.push(panner);
      cicadaOut = panner;
    } else {
      cicadaGain.connect(this.ambientMasterGain);
      this.cicadaPanner = null;
    }
    void cicadaOut;

    cicadaLfo.connect(cicadaLfoGain);
    cicadaLfoGain.connect(cicadaGain.gain);
    cicadaNoise.connect(cicadaFilter);
    cicadaFilter.connect(cicadaGain);

    cicadaNoise.start(t);
    cicadaLfo.start(t);

    this.cicadaGain = cicadaGain;
    this.cicadaFilter = cicadaFilter;
    this.bedSources.push(cicadaNoise, cicadaLfo);
    this.bedNodes.push(cicadaFilter, cicadaGain, cicadaLfoGain);
  }

  public updateCicadaProximity(proximity01: number, pan = 0) {
    if (!this.ctx || !this.cicadaGain || !this.cicadaFilter) return;
    const clamped = Math.max(0, Math.min(1, proximity01));
    const t = this.ctx.currentTime;
    const targetGain =
      this.muted || this.ambientPaused ? 0.0001 : 0.0008 + clamped * clamped * 0.036;
    const targetFreq = 4400 + clamped * 950;
    this.cicadaGain.gain.setTargetAtTime(targetGain, t, 0.14);
    this.cicadaFilter.frequency.setTargetAtTime(targetFreq, t, 0.16);
    if (this.cicadaPanner) {
      this.cicadaPanner.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, pan)), t, 0.14);
    }
  }

  private scheduleNextAmbientCue() {
    if (!this.ambientMapId || this.ambientPaused) return;
    if (this.ambientTimerId !== null) {
      window.clearTimeout(this.ambientTimerId);
    }

    let minMs = 2400;
    let maxMs = 5400;
    if (this.ambientMapId === 'backwater-kadavu') {
      minMs = 1500;
      maxMs = 4000;
    } else if (this.ambientMapId === 'temple-agraharam') {
      minMs = 2200;
      maxMs = 5200;
    }

    const delay = minMs + Math.random() * (maxMs - minMs);
    this.ambientTimerId = window.setTimeout(() => {
      this.ambientTimerId = null;
      if (!this.ambientMapId || this.ambientPaused) return;

      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        this.triggerRandomAmbientCue(this.ambientMapId);
      }
      this.scheduleNextAmbientCue();
    }, delay);
  }

  private triggerRandomAmbientCue(mapId: string) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const pan = (Math.random() - 0.5) * 1.5;

    if (mapId === 'backwater-kadavu') {
      const roll = Math.random();
      if (roll < 0.56) {
        this.playAmbientWaterLap(ctx, pan);
      } else if (roll < 0.82) {
        this.playAmbientWaterPlop(ctx, pan);
      } else {
        this.playAmbientBoatCreak(ctx, pan);
      }
    } else if (mapId === 'temple-agraharam') {
      const roll = Math.random();
      if (roll < 0.42) {
        this.playAmbientCricketTrill(ctx, pan);
      } else if (roll < 0.72) {
        this.playAmbientPalmRustle(ctx, pan);
      } else if (roll < 0.88) {
        this.playAmbientDuskCall(ctx, pan);
      } else {
        this.playAmbientAlleyBreeze(ctx, pan);
      }
    } else {
      // kollam-ashtamudi harbour & coastal town soundscape
      const roll = Math.random();
      if (roll < 0.35) {
        this.playAmbientWaterLap(ctx, pan);
      } else if (roll < 0.65) {
        this.playAmbientPalmRustle(ctx, pan);
      } else if (roll < 0.85) {
        this.playAmbientBoatCreak(ctx, pan);
      } else {
        this.playAmbientDistantBell(ctx, pan);
      }
    }
  }

  private playAmbientCricketTrill(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const baseFreq = 3400 + Math.random() * 900;
    const pulses = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pulses; i++) {
      const start = t + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq + (i % 2) * 80, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.011, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + 0.065);
      osc.connect(gain);
      this.connectToAmbience(ctx, gain, pan);
      osc.start(start);
      osc.stop(start + 0.07);
    }
  }

  private playAmbientPalmRustle(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const dur = 0.7 + Math.random() * 0.7;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + Math.random() * 500, t);
    filter.Q.setValueAtTime(1.8, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.022, t + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    this.connectToAmbience(ctx, gain, pan);
    noise.start(t, Math.random() * 0.8, dur);
  }

  private playAmbientDuskCall(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    if (Math.random() < 0.55) {
      // Soft two-note dusk Koel call
      const f1 = 760 + Math.random() * 140;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f1 * 1.24, t + 0.16);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.015, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.24);
      osc.connect(gain);
      this.connectToAmbience(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.26);
    } else {
      // Distant pond frog croak
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145 + Math.random() * 40, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.14);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.016, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.16);
      osc.connect(filter);
      filter.connect(gain);
      this.connectToAmbience(ctx, gain, pan);
      osc.start(t);
      osc.stop(t + 0.17);
    }
  }

  private playAmbientWaterLap(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const dur = 0.65 + Math.random() * 0.65;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startFreq = 260 + Math.random() * 140;
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(startFreq * 1.65, t + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(startFreq * 0.75, t + dur);
    filter.Q.setValueAtTime(2.6, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.032, t + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    this.connectToAmbience(ctx, gain, pan);
    noise.start(t, Math.random() * 0.9, dur);
  }

  private playAmbientWaterPlop(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startF = 440 + Math.random() * 180;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.9, t + 0.07);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.018, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0003, t + 0.09);
    osc.connect(gain);
    this.connectToAmbience(ctx, gain, pan);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  private playAmbientBoatCreak(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const f = 115 + Math.random() * 35;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.linearRampToValueAtTime(f * 0.84, t + 0.32);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.018, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.34);
    osc.connect(filter);
    filter.connect(gain);
    this.connectToAmbience(ctx, gain, pan);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  private playAmbientDistantBell(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const base = 520 + Math.random() * 260;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1450, t);
    this.connectToAmbience(ctx, lowpass, pan);

    const ratios = [1, 2.0, 2.76];
    ratios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, t);
      const peak = 0.022 / (idx + 1);
      const decay = 1.6 + Math.random() * 0.8;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0002, t + decay);
      osc.connect(gain);
      gain.connect(lowpass);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    });
  }

  private playAmbientDistantChenda(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const beats = Math.random() < 0.5 ? [0, 0.22] : [0, 0.18, 0.42];
    beats.forEach((offset, idx) => {
      const start = t + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const pitch = idx % 2 === 0 ? 105 : 132;
      osc.frequency.setValueAtTime(pitch, start);
      osc.frequency.exponentialRampToValueAtTime(62, start + 0.12);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, start);
      gain.gain.setValueAtTime(0.022, start);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + 0.16);
      osc.connect(filter);
      filter.connect(gain);
      this.connectToAmbience(ctx, gain, pan);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  private playAmbientAlleyBreeze(ctx: AudioContext, pan: number) {
    const t = ctx.currentTime;
    const dur = 0.8 + Math.random() * 0.6;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(580 + Math.random() * 260, t);
    filter.Q.setValueAtTime(1.4, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.018, t + dur * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0004, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    this.connectToAmbience(ctx, gain, pan);
    noise.start(t, Math.random() * 0.7, dur);
  }

  // ==================== GAMEPLAY SFX ====================

  public playFootstep(sneaking: boolean, surface: GroundSurface) {
    const nowMs = performance.now();
    // Slight organic stride cadence variation (+/- 18ms)
    const jitter = (Math.random() - 0.5) * 36;
    const baseInterval = sneaking ? 345 : 212;
    if (nowMs - this.lastFootstepAt < baseInterval + jitter) return;
    this.lastFootstepAt = nowMs;
    this.stepToggle = !this.stepToggle;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const sfxOut = this.getSfxOut(ctx);
    const stridePan = (this.stepToggle ? -0.14 : 0.14) + (Math.random() - 0.5) * 0.06;
    const panner = this.createPanner(ctx, stridePan);
    const outputNode: AudioNode = panner ?? sfxOut;
    if (panner) panner.connect(sfxOut);

    const pitchRand = 0.86 + Math.random() * 0.28;
    const volRand = 0.85 + Math.random() * 0.3;
    const stealthScale = sneaking ? 0.36 : 1.0;

    if (surface === 'STONE') {
      // STONE COURTYARD: crisp mineral tap + sharp granite transient click
      const clickNoise = ctx.createBufferSource();
      clickNoise.buffer = this.getWhiteNoiseBuffer(ctx);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime((1350 + Math.random() * 550) * pitchRand, t);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((2250 + Math.random() * 950) * pitchRand, t);
      bp.Q.setValueAtTime(1.6 + Math.random() * 0.9, t);

      const clickGain = ctx.createGain();
      const clickAmp = (sneaking ? 0.022 : 0.068) * volRand;
      clickGain.gain.setValueAtTime(0.0001, t);
      clickGain.gain.linearRampToValueAtTime(clickAmp, t + 0.003);
      clickGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.026 + Math.random() * 0.012);

      clickNoise.connect(hp);
      hp.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(outputNode);
      clickNoise.start(t, Math.random() * 0.6, 0.05);

      // Short resonant stone slab body knock
      const slabOsc = ctx.createOscillator();
      const slabGain = ctx.createGain();
      slabOsc.type = 'triangle';
      const baseHz = (this.stepToggle ? 215 : 245) * pitchRand;
      slabOsc.frequency.setValueAtTime(baseHz, t);
      slabOsc.frequency.exponentialRampToValueAtTime(baseHz * 0.56, t + 0.032);
      slabGain.gain.setValueAtTime(0.048 * stealthScale * volRand, t);
      slabGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.036);
      slabOsc.connect(slabGain);
      slabGain.connect(outputNode);
      slabOsc.start(t);
      slabOsc.stop(t + 0.045);
      return;
    }

    if (surface === 'MUD') {
      // MUD PATH: damp organic heel thud + wet randomized squelch burst + suction pop
      const thudOsc = ctx.createOscillator();
      const thudFilter = ctx.createBiquadFilter();
      const thudGain = ctx.createGain();
      thudOsc.type = 'sine';
      const thudStart = (88 + Math.random() * 34) * pitchRand;
      thudOsc.frequency.setValueAtTime(thudStart, t);
      thudOsc.frequency.exponentialRampToValueAtTime(38 + Math.random() * 14, t + 0.085);
      thudFilter.type = 'lowpass';
      thudFilter.frequency.setValueAtTime(320, t);
      thudGain.gain.setValueAtTime(0.062 * stealthScale * volRand, t);
      thudGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.092);
      thudOsc.connect(thudFilter);
      thudFilter.connect(thudGain);
      thudGain.connect(outputNode);
      thudOsc.start(t);
      thudOsc.stop(t + 0.1);

      // Wet mud squelch noise sweeping resonant bandpass
      const squelchNoise = ctx.createBufferSource();
      squelchNoise.buffer = this.getNoiseBuffer(ctx);
      const squelchFilter = ctx.createBiquadFilter();
      squelchFilter.type = 'bandpass';
      const sqStart = (440 + Math.random() * 260) * pitchRand;
      const sqEnd = (880 + Math.random() * 420) * pitchRand;
      squelchFilter.frequency.setValueAtTime(sqStart, t);
      squelchFilter.frequency.exponentialRampToValueAtTime(sqEnd, t + 0.065);
      squelchFilter.Q.setValueAtTime(2.6 + Math.random() * 1.6, t);

      const squelchGain = ctx.createGain();
      const squelchAmp = (sneaking ? 0.024 : 0.072) * volRand;
      const squelchDur = 0.072 + Math.random() * 0.032;
      squelchGain.gain.setValueAtTime(0.0001, t);
      squelchGain.gain.linearRampToValueAtTime(squelchAmp, t + 0.012);
      squelchGain.gain.exponentialRampToValueAtTime(0.0005, t + squelchDur);
      squelchNoise.connect(squelchFilter);
      squelchFilter.connect(squelchGain);
      squelchGain.connect(outputNode);
      squelchNoise.start(t, Math.random() * 0.8, squelchDur + 0.02);

      // Subtle trailing mud suction pop (un-sneaking steps)
      if (!sneaking || Math.random() < 0.45) {
        const popDelay = 0.024 + Math.random() * 0.024;
        const popOsc = ctx.createOscillator();
        const popGain = ctx.createGain();
        popOsc.type = 'sine';
        const popFreq = (480 + Math.random() * 340) * pitchRand;
        popOsc.frequency.setValueAtTime(popFreq, t + popDelay);
        popOsc.frequency.exponentialRampToValueAtTime(popFreq * 1.38, t + popDelay + 0.024);
        popGain.gain.setValueAtTime(0.0001, t + popDelay);
        popGain.gain.linearRampToValueAtTime(0.022 * stealthScale * volRand, t + popDelay + 0.004);
        popGain.gain.exponentialRampToValueAtTime(0.0004, t + popDelay + 0.03);
        popOsc.connect(popGain);
        popGain.connect(outputNode);
        popOsc.start(t + popDelay);
        popOsc.stop(t + popDelay + 0.034);
      }
      return;
    }

    if (surface === 'FROND') {
      // DRY PALM FRONDS: multi-grain dry leafy crunch
      for (let gIdx = 0; gIdx < 2; gIdx++) {
        const offset = gIdx * (0.018 + Math.random() * 0.016);
        const frondNoise = ctx.createBufferSource();
        frondNoise.buffer = this.getWhiteNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((1450 + Math.random() * 1150) * pitchRand, t + offset);
        bp.Q.setValueAtTime(1.5 + Math.random() * 0.8, t + offset);
        const fGain = ctx.createGain();
        fGain.gain.setValueAtTime(0.0001, t + offset);
        fGain.gain.linearRampToValueAtTime((sneaking ? 0.028 : 0.088) * volRand, t + offset + 0.005);
        fGain.gain.exponentialRampToValueAtTime(0.0006, t + offset + 0.058 + Math.random() * 0.024);
        frondNoise.connect(bp);
        bp.connect(fGain);
        fGain.connect(outputNode);
        frondNoise.start(t + offset, Math.random() * 0.7, 0.09);
      }
      return;
    }

    if (surface === 'WOOD') {
      // WOOD BRIDGE / JETTY: hollow teak plank thump
      const plankOsc = ctx.createOscillator();
      const plankGain = ctx.createGain();
      plankOsc.type = 'triangle';
      const wPitch = (this.stepToggle ? 175 : 198) * pitchRand;
      plankOsc.frequency.setValueAtTime(wPitch, t);
      plankOsc.frequency.exponentialRampToValueAtTime(wPitch * 0.48, t + 0.068);
      plankGain.gain.setValueAtTime(0.055 * stealthScale * volRand, t);
      plankGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.075);
      plankOsc.connect(plankGain);
      plankGain.connect(outputNode);
      plankOsc.start(t);
      plankOsc.stop(t + 0.082);

      const tap = ctx.createBufferSource();
      tap.buffer = this.getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780 * pitchRand, t);
      bp.Q.setValueAtTime(2.0, t);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.026 * stealthScale * volRand, t);
      tg.gain.exponentialRampToValueAtTime(0.0005, t + 0.032);
      tap.connect(bp);
      bp.connect(tg);
      tg.connect(outputNode);
      tap.start(t, Math.random() * 0.5, 0.045);
      return;
    }

    // SAND: soft granular coastal shuffle
    const sandNoise = ctx.createBufferSource();
    sandNoise.buffer = this.getWhiteNoiseBuffer(ctx);
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.setValueAtTime((1100 + Math.random() * 650) * pitchRand, t);
    sFilter.Q.setValueAtTime(0.95, t);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, t);
    sGain.gain.linearRampToValueAtTime((sneaking ? 0.016 : 0.048) * volRand, t + 0.014);
    sGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.088);
    sandNoise.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(outputNode);
    sandNoise.start(t, Math.random() * 0.7, 0.1);

    const sandThud = ctx.createOscillator();
    const sandThudGain = ctx.createGain();
    sandThud.type = 'sine';
    sandThud.frequency.setValueAtTime(115 * pitchRand, t);
    sandThud.frequency.exponentialRampToValueAtTime(58, t + 0.052);
    sandThudGain.gain.setValueAtTime(0.028 * stealthScale * volRand, t);
    sandThudGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.056);
    sandThud.connect(sandThudGain);
    sandThudGain.connect(outputNode);
    sandThud.start(t);
    sandThud.stop(t + 0.062);
  }

  public playHideToggle(entering: boolean, spotKind?: HidingSpotKind) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (spotKind === 'CHEST') {
      // Wooden trunk lid thud + brass latch click
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(entering ? 175 : 210, t);
      thud.frequency.exponentialRampToValueAtTime(entering ? 75 : 120, t + 0.14);
      thudGain.gain.setValueAtTime(0.095, t);
      thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      thud.connect(thudGain);
      thudGain.connect(this.getSfxOut(ctx));
      thud.start(t);
      thud.stop(t + 0.17);

      const latch = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latch.type = 'sine';
      latch.frequency.setValueAtTime(entering ? 920 : 680, t + 0.05);
      latch.frequency.exponentialRampToValueAtTime(entering ? 1280 : 480, t + 0.11);
      latchGain.gain.setValueAtTime(0.045, t + 0.05);
      latchGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      latch.connect(latchGain);
      latchGain.connect(this.getSfxOut(ctx));
      latch.start(t + 0.05);
      latch.stop(t + 0.13);
      return;
    }

    if (spotKind === 'NALUKETTU_PILLAR') {
      // Soft teakwood brush + hush tone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(entering ? 390 : 280, t);
      osc.frequency.exponentialRampToValueAtTime(entering ? 240 : 440, t + 0.14);
      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.16);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 320 : 220, t);
    osc.frequency.exponentialRampToValueAtTime(entering ? 190 : 380, t + 0.12);
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playKeyCollect(isBonus = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = isBonus ? [587.33, 739.99, 880, 1174.66] : [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  public playPebbleClink() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.09);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playTempleBell() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [660, 1320, 1985].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.92);
    });
  }

  public playAlertSting() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.14);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.23);
  }

  public playTagHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.22);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.08;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.46);
    });
  }

  public playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [293.66, 261.63, 220.0, 174.61].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  public playRoosterAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [
      { off: 0, f1: 720, f2: 1120, dur: 0.1 },
      { off: 0.11, f1: 980, f2: 640, dur: 0.14 },
    ].forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f1, t + n.off);
      osc.frequency.exponentialRampToValueAtTime(n.f2, t + n.off + n.dur);
      gain.gain.setValueAtTime(0.055, t + n.off);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.off + n.dur);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t + n.off);
      osc.stop(t + n.off + n.dur + 0.02);
    });
  }

  public playSpeedBoost() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.045;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.07, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  public playCountdownTick(go = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(go ? 784 : 440, t);
    gain.gain.setValueAtTime(go ? 0.09 : 0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (go ? 0.26 : 0.11));
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + (go ? 0.28 : 0.12));
  }

  public playTeamPing(role: 'HIDER' | 'SEEKER') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = role === 'SEEKER' ? 'triangle' : 'sine';
    const f1 = role === 'SEEKER' ? 540 : 680;
    const f2 = role === 'SEEKER' ? 410 : 880;
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(f2, t + 0.09);
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playFlagPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.06;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.075, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  public playFlagHoist() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [440.0, 554.37, 659.25, 880.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.075;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.4);
    });
  }

  public playFlagTakenAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [
      { off: 0, f1: 587.33, f2: 783.99, dur: 0.14 },
      { off: 0.16, f1: 783.99, f2: 523.25, dur: 0.18 },
    ].forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f1, t + n.off);
      osc.frequency.exponentialRampToValueAtTime(n.f2, t + n.off + n.dur);
      gain.gain.setValueAtTime(0.06, t + n.off);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.off + n.dur);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t + n.off);
      osc.stop(t + n.off + n.dur + 0.02);
    });
  }

  public playBoxPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.11);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playBoxFound() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public playFreezeHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [1320, 987.77, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.035;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.075, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  public playUnfreezeChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.045;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  public playPuddleSplash(soft = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const vol = soft ? 0.042 : 0.115;

    // Bandpass noise splash
    const noise = ctx.createBufferSource();
    noise.buffer = this.getWhiteNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(soft ? 1050 : 1480, t);
    filter.frequency.exponentialRampToValueAtTime(480, t + 0.22);
    filter.Q.setValueAtTime(1.5, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + (soft ? 0.16 : 0.26));
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(t, Math.random() * 0.2, 0.28);

    // Liquid droplet plop resonance
    const drop = ctx.createOscillator();
    const dropGain = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(soft ? 320 : 390, t + 0.02);
    drop.frequency.exponentialRampToValueAtTime(soft ? 620 : 790, t + 0.11);
    dropGain.gain.setValueAtTime(vol * 0.55, t + 0.02);
    dropGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    drop.connect(dropGain);
    dropGain.connect(this.getSfxOut(ctx));
    drop.start(t + 0.02);
    drop.stop(t + 0.16);
  }

  public playPuddleSoundAlert(forSeeker = true) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (forSeeker) {
      // Crisp two-tone acoustic sonar ping alerting Seekers to a revealed puddle splash
      [880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = t + idx * 0.075;
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, start + 0.12);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24);
        osc.connect(gain);
        gain.connect(this.getSfxOut(ctx));
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } else {
      // Subtle warning chime for Hiders when a loud puddle splash reveals their position
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(290, t + 0.18);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  public playVilakkuToggle(lit: boolean, blinded = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (!lit) {
      // Soft snuffing breath + warm wick hiss down
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(780, t);
      filter.frequency.exponentialRampToValueAtTime(240, t + 0.18);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      noise.start(t, 0.1, 0.22);
      return;
    }

    // Relight chime (plus golden flash shimmer when Seekers are blinded)
    const notes = blinded ? [523.25, 783.99, 1046.5, 1318.5] : [440, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 && blinded ? 'triangle' : 'sine';
      const start = t + idx * 0.04;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(blinded ? 0.085 : 0.06, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + (blinded ? 0.34 : 0.18));
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playThunderRoll() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Sharp electric crack followed by deep rolling monsoon thunder
    const crack = ctx.createBufferSource();
    crack.buffer = this.getWhiteNoiseBuffer(ctx);
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'highpass';
    crackFilter.frequency.setValueAtTime(950, t);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.09, t);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.getSfxOut(ctx));
    crack.start(t, 0, 0.16);

    const rumble = ctx.createBufferSource();
    rumble.buffer = this.getNoiseBuffer(ctx);
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(220, t + 0.06);
    rumbleFilter.frequency.exponentialRampToValueAtTime(68, t + 1.55);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, t);
    rumbleGain.gain.linearRampToValueAtTime(0.16, t + 0.14);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + 1.65);
    rumble.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.getSfxOut(ctx));
    rumble.start(t, 0, 1.72);
  }

  public playMemoryUnlockChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const start = t + idx * 0.065;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.55);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  // ==================== CINEMATIC TRAILER BGM & SFX SCORE ====================

  private ensureTrailerBuses(ctx: AudioContext) {
    if (!this.trailerSpeakerGain) {
      this.trailerSpeakerGain = ctx.createGain();
      this.trailerSpeakerGain.gain.setValueAtTime(
        this.muted || this.trailerPaused ? 0 : 0.9,
        ctx.currentTime,
      );
      this.trailerSpeakerGain.connect(ctx.destination);
    }
    if (!this.trailerRecordGain) {
      this.trailerRecordGain = ctx.createGain();
      this.trailerRecordGain.gain.setValueAtTime(0.95, ctx.currentTime);
      if (typeof ctx.createMediaStreamDestination === 'function') {
        this.trailerDest = ctx.createMediaStreamDestination();
        this.trailerRecordGain.connect(this.trailerDest);
      }
    }
  }

  private connectTrailerNode(node: AudioNode) {
    if (this.trailerSpeakerGain) node.connect(this.trailerSpeakerGain);
    if (this.trailerRecordGain) node.connect(this.trailerRecordGain);
  }

  public getTrailerAudioStream(): MediaStream | null {
    const ctx = this.ensureRawContext();
    if (!ctx) return null;
    this.ensureTrailerBuses(ctx);
    return this.trailerDest ? this.trailerDest.stream : null;
  }

  public getTrailerTrack(): TrailerBgmTrackId {
    return this.trailerTrack;
  }

  public setTrailerTrack(trackId: TrailerBgmTrackId) {
    this.trailerTrack = trackId;
    if (this.trailerRunning) {
      const act = this.trailerActIndex;
      const wasPaused = this.trailerPaused;
      this.startTrailerBGM(act, trackId);
      if (wasPaused) {
        this.setTrailerPaused(true);
      }
    }
  }

  public startTrailerBGM(actIndex = 0, trackId?: TrailerBgmTrackId) {
    if (trackId) {
      this.trailerTrack = trackId;
    }
    this.stopTrailerBGM();
    const ctx = this.ensureRawContext();
    if (!ctx) return;

    this.ensureTrailerBuses(ctx);
    this.trailerRunning = true;
    this.trailerPaused = false;
    this.trailerActIndex = actIndex;
    this.trailerStep = 0;

    const t = ctx.currentTime;
    if (this.trailerSpeakerGain) {
      this.trailerSpeakerGain.gain.cancelScheduledValues(t);
      this.trailerSpeakerGain.gain.setValueAtTime(this.muted ? 0 : 0.9 * this.masterVolume, t);
    }

    // 1. Track-specific deep harmonic drone foundation
    const droneFreqs =
      this.trailerTrack === 'monsoon-epic'
        ? [
            // E1 + B1 + E2 cinematic brass/cello foundation
            { f: 41.2, type: 'sawtooth' as OscillatorType, vol: 0.045 },
            { f: 82.41, type: 'triangle' as OscillatorType, vol: 0.07 },
            { f: 123.47, type: 'sine' as OscillatorType, vol: 0.04 },
          ]
        : this.trailerTrack === 'midnight-pulse'
          ? [
              // C2 + G2 dark stealth sub foundation
              { f: 65.41, type: 'triangle' as OscillatorType, vol: 0.08 },
              { f: 98.0, type: 'sine' as OscillatorType, vol: 0.045 },
              { f: 130.81, type: 'sine' as OscillatorType, vol: 0.028 },
            ]
          : [
              // D2 + A2 warm heritage tanpura foundation
              { f: 73.42, type: 'triangle' as OscillatorType, vol: 0.075 },
              { f: 110.0, type: 'sine' as OscillatorType, vol: 0.048 },
              { f: 146.83, type: 'sine' as OscillatorType, vol: 0.03 },
            ];

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(this.trailerTrack === 'monsoon-epic' ? 340 : 420, t);
    this.connectTrailerNode(droneFilter);
    this.trailerNodes.push(droneFilter);

    for (const d of droneFreqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = d.type;
      osc.frequency.setValueAtTime(d.f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(d.vol, t + 0.65);
      osc.connect(g);
      g.connect(droneFilter);
      osc.start(t);
      this.trailerSources.push(osc);
      this.trailerDroneOscs.push({ osc, baseFreq: d.f });
      this.trailerNodes.push(osc, g);
    }

    // 2. Subtle monsoon rain bed modulated by act intensity
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.getNoiseBuffer(ctx);
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(940, t);
    rainFilter.Q.setValueAtTime(0.55, t);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.014, t);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    this.connectTrailerNode(rainGain);
    rainSrc.start(t);
    this.trailerRainGain = rainGain;
    this.trailerSources.push(rainSrc);
    this.trailerNodes.push(rainSrc, rainFilter, rainGain);

    // 3. Rhythmic score step scheduler (~125 BPM 16th feel for Monsoon Epic, 118/112 BPM for alternates)
    const stepMs =
      this.trailerTrack === 'monsoon-epic' ? 120 : this.trailerTrack === 'midnight-pulse' ? 128 : 138;
    this.trailerTimerId = window.setInterval(() => {
      if (!this.trailerRunning || this.trailerPaused) return;
      this.tickTrailerScore();
    }, stepMs);
  }

  public setTrailerPaused(paused: boolean) {
    this.trailerPaused = paused;
    if (this.ctx && this.trailerSpeakerGain) {
      const t = this.ctx.currentTime;
      this.trailerSpeakerGain.gain.cancelScheduledValues(t);
      this.trailerSpeakerGain.gain.setTargetAtTime(
        paused || this.muted ? 0 : 0.9 * this.masterVolume,
        t,
        0.06,
      );
    }
  }

  public setTrailerAct(actIndex: number) {
    if (this.trailerActIndex === actIndex) return;
    this.trailerActIndex = actIndex;
    const ctx = this.ctx;
    if (ctx && this.trailerRainGain) {
      const t = ctx.currentTime;
      const targetRain = actIndex === 4 ? 0.095 : actIndex === 2 ? 0.05 : 0.015;
      this.trailerRainGain.gain.setTargetAtTime(targetRain, t, 0.35);
    }
  }

  private tickTrailerScore() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const step = this.trailerStep++;
    const act = this.trailerActIndex; // 0..5
    const beat = step % 16;

    if (this.trailerTrack === 'monsoon-epic') {
      // BRAND-NEW DEFAULT BGM: E-Minor / Raga Charukesi Heroic Brass & Chenda Score (Em - C - D - Bm)
      const epicMelodyPools: number[][] = [
        // Act 0 Prologue: Cinematic horn & bell call
        [329.63, 0, 0, 392.0, 493.88, 0, 0, 0, 440.0, 0, 392.0, 0, 369.99, 0, 329.63, 0],
        // Act 1 Kollam Port: Driving stealth ostinato
        [164.81, 0, 246.94, 329.63, 196.0, 0, 246.94, 392.0, 164.81, 0, 246.94, 329.63, 369.99, 329.63, 293.66, 0],
        // Act 2 Venice Freeze Tag: Energetic brass + percussion chase
        [329.63, 392.0, 493.88, 0, 523.25, 493.88, 392.0, 440.0, 493.88, 0, 587.33, 523.25, 493.88, 392.0, 369.99, 0],
        // Act 3 Box Hunt: Suspenseful staccato strings
        [246.94, 0, 329.63, 0, 392.0, 0, 493.88, 440.0, 392.0, 0, 329.63, 293.66, 246.94, 0, 329.63, 0],
        // Act 4 Trivandrum Climax: Soaring double-octave orchestral finale!
        [329.63, 493.88, 659.25, 0, 783.99, 739.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 987.77, 0, 783.99, 659.25],
        // Act 5 Finale: Triumphant warm resolution
        [659.25, 0, 587.33, 0, 493.88, 0, 392.0, 0, 440.0, 0, 493.88, 0, 659.25, 0, 0, 0],
      ];

      const pool = epicMelodyPools[Math.max(0, Math.min(epicMelodyPools.length - 1, act))];
      const note = pool[beat];

      // 1. Heroic Brass / Bowed Strings Voice
      if (note > 0) {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc1.type = act === 0 || act === 5 ? 'triangle' : 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(note, t);
        osc2.frequency.setValueAtTime(note * 1.004, t);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(act === 4 ? 2900 : 1850, t);
        filter.frequency.exponentialRampToValueAtTime(act === 4 ? 1200 : 750, t + 0.28);

        const peak = act === 4 ? 0.072 : 0.052;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + (act === 0 || act === 5 ? 0.52 : 0.26));

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        this.connectTrailerNode(gain);
        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + 0.56);
        osc2.stop(t + 0.56);
      }

      // 2. Driving Bass Ostinato Pulse on Em -> C -> D -> Bm
      const barIndex = Math.floor(step / 16) % 4;
      const bassRoots = [82.41, 65.41, 73.42, 61.74]; // E2, C2, D2, B1
      const bassFreq = bassRoots[barIndex];
      if (beat % 2 === 0 && (act >= 1 || beat % 4 === 0)) {
        const bass = ctx.createOscillator();
        const bf = ctx.createBiquadFilter();
        const bg = ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(beat === 14 ? bassFreq * 1.5 : bassFreq, t);
        bf.type = 'lowpass';
        bf.frequency.setValueAtTime(320, t);
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(act === 4 ? 0.09 : 0.06, t + 0.01);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        bass.connect(bf);
        bf.connect(bg);
        this.connectTrailerNode(bg);
        bass.start(t);
        bass.stop(t + 0.16);
      }

      // 3. Heavy Taiko / Chenda Drums + Ilathalam Cymbal
      const heavyKick =
        beat === 0 ||
        beat === 8 ||
        (act >= 1 && (beat === 6 || beat === 12)) ||
        (act >= 2 && beat === 10) ||
        (act === 4 && (beat === 3 || beat === 14));
      if (heavyKick) {
        const drum = ctx.createOscillator();
        const dg = ctx.createGain();
        drum.type = 'sine';
        drum.frequency.setValueAtTime(act === 4 ? 148 : 124, t);
        drum.frequency.exponentialRampToValueAtTime(38, t + 0.16);
        dg.gain.setValueAtTime(act === 4 ? 0.22 : 0.16, t);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        drum.connect(dg);
        this.connectTrailerNode(dg);
        drum.start(t);
        drum.stop(t + 0.22);
      }

      const chendaSnap =
        (act >= 1 && (beat === 4 || beat === 12)) ||
        (act >= 3 && (beat === 2 || beat === 10)) ||
        (act === 4 && beat % 2 === 1);
      if (chendaSnap) {
        const stick = ctx.createBufferSource();
        stick.buffer = this.getWhiteNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(act === 4 ? 2800 : 2100, t);
        hp.Q.setValueAtTime(2.2, t);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(act === 4 ? 0.085 : 0.048, t);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
        stick.connect(hp);
        hp.connect(sg);
        this.connectTrailerNode(sg);
        stick.start(t, 0, 0.08);
      }

      // 4. Sweeping Cinematic Chord Pad on downbeats
      if (beat === 0) {
        [bassFreq * 2, bassFreq * 3, bassFreq * 2 * 1.1892].forEach((cf) => {
          const pad = ctx.createOscillator();
          const pf = ctx.createBiquadFilter();
          const pg = ctx.createGain();
          pad.type = 'sawtooth';
          pad.frequency.setValueAtTime(cf, t);
          pf.type = 'lowpass';
          pf.frequency.setValueAtTime(act === 4 ? 1050 : 620, t);
          pg.gain.setValueAtTime(0.001, t);
          pg.gain.linearRampToValueAtTime(act === 4 ? 0.032 : 0.02, t + 0.28);
          pg.gain.exponentialRampToValueAtTime(0.001, t + 1.85);
          pad.connect(pf);
          pf.connect(pg);
          this.connectTrailerNode(pg);
          pad.start(t);
          pad.stop(t + 1.9);
        });
      }
      return;
    }

    if (this.trailerTrack === 'midnight-pulse') {
      // Alternate Track 2: Dark C-Minor Stealth Synth & Bansuri Flute
      const arpNotes = [130.81, 155.56, 196.0, 233.08, 196.0, 155.56, 130.81, 196.0];
      const arp = arpNotes[step % arpNotes.length];
      if (act >= 1 || beat % 2 === 0) {
        const synth = ctx.createOscillator();
        const sf = ctx.createBiquadFilter();
        const sg = ctx.createGain();
        synth.type = 'sawtooth';
        synth.frequency.setValueAtTime(arp * (act === 4 ? 2 : 1), t);
        sf.type = 'lowpass';
        sf.frequency.setValueAtTime(950, t);
        sg.gain.setValueAtTime(0.04, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        synth.connect(sf);
        sf.connect(sg);
        this.connectTrailerNode(sg);
        synth.start(t);
        synth.stop(t + 0.16);
      }

      const flutePhrase = [392.0, 0, 466.16, 0, 523.25, 0, 622.25, 0, 587.33, 0, 523.25, 0, 392.0, 0, 311.13, 0];
      const fn = flutePhrase[beat];
      if (fn > 0) {
        const fl = ctx.createOscillator();
        const fg = ctx.createGain();
        fl.type = 'sine';
        fl.frequency.setValueAtTime(fn, t);
        fg.gain.setValueAtTime(0.001, t);
        fg.gain.linearRampToValueAtTime(0.068, t + 0.03);
        fg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        fl.connect(fg);
        this.connectTrailerNode(fg);
        fl.start(t);
        fl.stop(t + 0.45);
      }

      if (beat === 0 || beat === 6 || beat === 8 || (act >= 3 && beat === 12)) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(96, t);
        kick.frequency.exponentialRampToValueAtTime(36, t + 0.14);
        kg.gain.setValueAtTime(0.18, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        kick.connect(kg);
        this.connectTrailerNode(kg);
        kick.start(t);
        kick.stop(t + 0.19);
      }
      return;
    }

    // Alternate Track 3: Heritage Kalyani Veena & Mizhavu Groove (D Major / Lydian)
    const melodyPools: number[][] = [
      [293.66, 0, 369.99, 0, 440.0, 0, 587.33, 0, 493.88, 0, 440.0, 0, 369.99, 0, 329.63, 0],
      [293.66, 0, 329.63, 369.99, 440.0, 0, 369.99, 0, 293.66, 0, 440.0, 0, 493.88, 440.0, 369.99, 0],
      [440.0, 493.88, 587.33, 0, 493.88, 440.0, 369.99, 440.0, 587.33, 0, 659.25, 587.33, 493.88, 440.0, 369.99, 0],
      [369.99, 0, 440.0, 0, 493.88, 0, 587.33, 493.88, 440.0, 0, 369.99, 329.63, 293.66, 0, 369.99, 0],
      [587.33, 0, 659.25, 739.99, 880.0, 0, 739.99, 659.25, 587.33, 659.25, 739.99, 880.0, 1174.66, 0, 880.0, 0],
      [587.33, 0, 493.88, 0, 440.0, 0, 369.99, 0, 440.0, 0, 587.33, 0, 739.99, 0, 587.33, 0],
    ];
    const pool = melodyPools[Math.max(0, Math.min(melodyPools.length - 1, act))];
    const note = pool[beat];
    if (note > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(act === 4 ? 2600 : 1650, t);
      osc.type = act === 0 || act === 5 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(note, t);
      const peak = act === 4 ? 0.085 : 0.062;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + (act === 0 || act === 5 ? 0.48 : 0.28));
      osc.connect(filter);
      filter.connect(gain);
      this.connectTrailerNode(gain);
      osc.start(t);
      osc.stop(t + 0.52);
    }

    const kickHit =
      act >= 1 && (beat === 0 || beat === 8 || (act >= 2 && beat === 6) || (act === 4 && (beat === 3 || beat === 12)));
    if (kickHit) {
      const drum = ctx.createOscillator();
      const dg = ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(act === 4 ? 132 : 112, t);
      drum.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      dg.gain.setValueAtTime(act === 4 ? 0.19 : 0.13, t);
      dg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      drum.connect(dg);
      this.connectTrailerNode(dg);
      drum.start(t);
      drum.stop(t + 0.2);
    }
  }

  public playTrailerCue(
    cue:
      | 'TITLE_HIT'
      | 'SWOOSH'
      | 'FREEZE'
      | 'UNFREEZE'
      | 'BELL'
      | 'SPLASH'
      | 'VILAKKU_FLASH'
      | 'THUNDER'
      | 'FLAG_HOIST'
      | 'MEMORY_CHIME',
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.trailerRunning) return;
    this.ensureTrailerBuses(ctx);
    const t = ctx.currentTime;

    if (cue === 'TITLE_HIT') {
      // Deep brassy trailer boom + shimmer
      const boom = ctx.createOscillator();
      const bg = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(118, t);
      boom.frequency.exponentialRampToValueAtTime(34, t + 0.85);
      bg.gain.setValueAtTime(0.28, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
      boom.connect(bg);
      this.connectTrailerNode(bg);
      boom.start(t);
      boom.stop(t + 1.0);
    } else if (cue === 'SWOOSH') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(240, t);
      bp.frequency.exponentialRampToValueAtTime(1600, t + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      noise.connect(bp);
      bp.connect(g);
      this.connectTrailerNode(g);
      noise.start(t, 0, 0.36);
    } else if (cue === 'FREEZE') {
      [1318.5, 987.77, 659.25].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + i * 0.04);
        g.gain.setValueAtTime(0.08, t + i * 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.04 + 0.24);
        o.connect(g);
        this.connectTrailerNode(g);
        o.start(t + i * 0.04);
        o.stop(t + i * 0.04 + 0.26);
      });
    } else if (cue === 'UNFREEZE' || cue === 'MEMORY_CHIME') {
      [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        const st = t + i * 0.055;
        o.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.075, st);
        g.gain.exponentialRampToValueAtTime(0.0008, st + 0.45);
        o.connect(g);
        this.connectTrailerNode(g);
        o.start(st);
        o.stop(st + 0.48);
      });
    } else if (cue === 'BELL') {
      [784, 1174.66, 1568].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.075 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
        o.connect(g);
        this.connectTrailerNode(g);
        o.start(t);
        o.stop(t + 0.68);
      });
    } else if (cue === 'SPLASH') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t);
      bp.frequency.exponentialRampToValueAtTime(480, t + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
      noise.connect(bp);
      bp.connect(g);
      this.connectTrailerNode(g);
      noise.start(t, 0, 0.28);
    } else if (cue === 'VILAKKU_FLASH') {
      [587.33, 880, 1174.66, 1479.98].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        const st = t + i * 0.035;
        o.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.08, st);
        g.gain.exponentialRampToValueAtTime(0.0008, st + 0.36);
        o.connect(g);
        this.connectTrailerNode(g);
        o.start(st);
        o.stop(st + 0.38);
      });
    } else if (cue === 'THUNDER') {
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.getNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, t);
      lp.frequency.exponentialRampToValueAtTime(60, t + 1.3);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      rumble.connect(lp);
      lp.connect(g);
      this.connectTrailerNode(g);
      rumble.start(t, 0, 1.45);
    } else if (cue === 'FLAG_HOIST') {
      [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = i < 2 ? 'sawtooth' : 'triangle';
        const st = t + i * 0.06;
        o.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.075, st);
        g.gain.exponentialRampToValueAtTime(0.0008, st + 0.72);
        o.connect(g);
        this.connectTrailerNode(g);
        o.start(st);
        o.stop(st + 0.76);
      });
    }
  }

  public stopTrailerBGM() {
    this.trailerRunning = false;
    this.trailerPaused = false;
    if (this.trailerTimerId !== null) {
      window.clearInterval(this.trailerTimerId);
      this.trailerTimerId = null;
    }
    for (const s of this.trailerSources) {
      try {
        s.stop();
      } catch {
        // Ignore already stopped
      }
    }
    for (const n of this.trailerNodes) {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    }
    this.trailerSources = [];
    this.trailerDroneOscs = [];
    this.trailerNodes = [];
    this.trailerRainGain = null;
  }
}

export const audioEngine = new KeralaAudioEngine();
