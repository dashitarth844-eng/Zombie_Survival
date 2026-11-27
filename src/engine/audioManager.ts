export type MusicTrackKey = 'menu' | 'gameplay' | 'boss';

export type SfxKey =
  | 'gunshot'
  | 'zombie_growl'
  | 'zombie_attack'
  | 'zombie_death'
  | 'player_damage'
  | 'player_death'
  | 'reload'
  | 'pickup_medkit'
  | 'pickup_ammo'
  | 'pickup_shield'
  | 'pickup_rapid_fire'
  | 'pickup_spread_shot'
  | 'menu_click'
  | 'wave_complete';

const SFX_COOLDOWNS_MS: Record<SfxKey, number> = {
  gunshot: 40,
  zombie_growl: 1800,
  zombie_attack: 120,
  zombie_death: 60,
  player_damage: 120,
  player_death: 300,
  reload: 200,
  pickup_medkit: 80,
  pickup_ammo: 80,
  pickup_shield: 80,
  pickup_rapid_fire: 80,
  pickup_spread_shot: 80,
  menu_click: 50,
  wave_complete: 300,
};

export class WebAudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private musicVolume = 0.65;
  private sfxVolume = 0.8;
  private muted = false;

  private currentTrack: MusicTrackKey | null = null;
  private paused = false;
  private musicTimer: number | null = null;
  private musicNodes: AudioNode[] = [];
  private lastSfxTime: Partial<Record<SfxKey, number>> = {};

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
    if (this.currentTrack && !this.paused && this.musicNodes.length === 0) {
      const track = this.currentTrack;
      this.currentTrack = null;
      this.playMusic(track);
    }
  }

  getMusicVolume() {
    return this.musicVolume;
  }

  getSfxVolume() {
    return this.sfxVolume;
  }

  isMuted() {
    return this.muted;
  }

  setMusicVolume(v: number) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  setSfxVolume(v: number) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyVolumes();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private applyVolumes() {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(
      this.muted || this.paused ? 0 : this.musicVolume * 0.45,
      now,
      0.04
    );
    this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.65, now, 0.02);
  }

  private clearMusicNodes() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const node of this.musicNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.musicNodes = [];
  }

  playMusic(track: MusicTrackKey) {
    if (this.currentTrack === track && !this.paused && this.musicNodes.length > 0) {
      return;
    }
    this.currentTrack = track;
    this.paused = false;

    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    this.clearMusicNodes();
    this.applyVolumes();

    if (track === 'menu') {
      // Dark, slow horror ambience drone
      this.startDrone(ctx, [55, 65.41, 82.41], 190, 'sawtooth', 0.25);
      this.musicTimer = window.setInterval(() => {
        if (this.paused || this.currentTrack !== 'menu') return;
        this.triggerPulse(ctx, 46.25, 2.2, 0.14, 'sine');
      }, 3200);
    } else if (track === 'gameplay') {
      // Dark suspenseful survival pulse
      this.startDrone(ctx, [65.41, 98.0], 260, 'triangle', 0.2);
      let step = 0;
      const notes = [65.41, 69.3, 65.41, 77.78];
      this.musicTimer = window.setInterval(() => {
        if (this.paused || this.currentTrack !== 'gameplay') return;
        this.triggerPulse(ctx, notes[step % notes.length], 0.45, 0.22, 'triangle');
        step++;
      }, 650);
    } else if (track === 'boss') {
      // Intense horror boss encounter
      this.startDrone(ctx, [49.0, 51.91, 98.0], 420, 'sawtooth', 0.28);
      let step = 0;
      const notes = [55.0, 58.27, 55.0, 73.42, 65.41, 58.27];
      this.musicTimer = window.setInterval(() => {
        if (this.paused || this.currentTrack !== 'boss') return;
        this.triggerPulse(ctx, notes[step % notes.length], 0.24, 0.34, 'sawtooth');
        step++;
      }, 280);
    }
  }

  private startDrone(
    ctx: AudioContext,
    freqs: number[],
    cutoff: number,
    type: OscillatorType,
    gainVal: number
  ) {
    if (!this.musicGain) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;

    const droneGain = ctx.createGain();
    droneGain.gain.value = gainVal;
    filter.connect(droneGain);
    droneGain.connect(this.musicGain);
    this.musicNodes.push(filter, droneGain);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      this.musicNodes.push(osc);
    }
  }

  private triggerPulse(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    peakGain: number,
    type: OscillatorType
  ) {
    if (!this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakGain, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  }

  pauseMusic() {
    this.paused = true;
    this.applyVolumes();
  }

  resumeMusic() {
    this.paused = false;
    this.applyVolumes();
  }

  stopMusic() {
    this.currentTrack = null;
    this.paused = false;
    this.clearMusicNodes();
  }

  playSfx(key: SfxKey) {
    const nowMs = performance.now();
    const last = this.lastSfxTime[key] ?? -100000;
    if (nowMs - last < SFX_COOLDOWNS_MS[key]) return;
    this.lastSfxTime[key] = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted) return;

    const now = ctx.currentTime;
    switch (key) {
      case 'gunshot':
        this.playNoiseBurst(ctx, now, 0.09, 1400, 0.35);
        this.playTone(ctx, now, 190, 65, 0.08, 'square', 0.25);
        break;
      case 'zombie_growl':
        this.playTone(ctx, now, 95, 58, 0.45, 'sawtooth', 0.22);
        break;
      case 'zombie_attack':
        this.playNoiseBurst(ctx, now, 0.12, 700, 0.3);
        this.playTone(ctx, now, 140, 75, 0.12, 'sawtooth', 0.25);
        break;
      case 'zombie_death':
        this.playTone(ctx, now, 210, 52, 0.22, 'sawtooth', 0.28);
        break;
      case 'player_damage':
        this.playTone(ctx, now, 160, 70, 0.18, 'triangle', 0.42);
        break;
      case 'player_death':
        this.playTone(ctx, now, 220, 42, 0.7, 'sawtooth', 0.42);
        break;
      case 'pickup_medkit':
        this.playTone(ctx, now, 440, 660, 0.16, 'sine', 0.28);
        break;
      case 'pickup_rapid_fire':
        this.playTone(ctx, now, 520, 880, 0.16, 'triangle', 0.28);
        break;
      case 'pickup_spread_shot':
        this.playTone(ctx, now, 380, 760, 0.18, 'triangle', 0.28);
        break;
      case 'pickup_shield':
        this.playTone(ctx, now, 330, 554, 0.18, 'sine', 0.3);
        break;
      case 'menu_click':
        this.playTone(ctx, now, 520, 400, 0.05, 'triangle', 0.2);
        break;
      case 'wave_complete':
        this.playTone(ctx, now, 330, 440, 0.16, 'triangle', 0.3);
        this.playTone(ctx, now + 0.12, 440, 660, 0.24, 'triangle', 0.3);
        break;
      case 'reload':
      case 'pickup_ammo':
        this.playTone(ctx, now, 400, 520, 0.1, 'triangle', 0.2);
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ) {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    cutoff: number,
    peakGain: number
  ) {
    if (!this.sfxGain) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    const g = ctx.createGain();
    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}
