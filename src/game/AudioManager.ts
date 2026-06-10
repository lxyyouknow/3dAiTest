import type { GameDataManager, s_audio_item } from "../game_data/GameDataManager";

type PlayingBgm = {
  key: string;
  source?: AudioBufferSourceNode;
  gain?: GainNode;
  element?: HTMLAudioElement;
  oscillator?: OscillatorNode;
};

const AUDIO_CONTEXT =
  window.AudioContext ??
  (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

export class AudioManager {
  private context?: AudioContext;
  private masterGain?: GainNode;
  private bgmGain?: GainNode;
  private sfxGain?: GainNode;
  private currentBgm?: PlayingBgm;
  private readonly bufferCache = new Map<string, Promise<AudioBuffer>>();
  private enabled = true;

  constructor(private readonly gameData: GameDataManager) {}

  start() {
    if (!this.enabled || !AUDIO_CONTEXT) {
      return;
    }
    this.context ??= new AUDIO_CONTEXT();
    if (!this.masterGain) {
      this.masterGain = this.context.createGain();
      this.bgmGain = this.context.createGain();
      this.sfxGain = this.context.createGain();
      this.masterGain.gain.value = 0.9;
      this.bgmGain.gain.value = 1;
      this.sfxGain.gain.value = 1;
      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);
    }
    void this.context.resume();
  }

  pauseAll() {
    if (this.context?.state === "running") {
      void this.context.suspend();
    }
  }

  resumeAll() {
    if (this.context?.state === "suspended") {
      void this.context.resume();
    }
  }

  playBgm(key: string) {
    const audio = this.gameData.getAudio(key);
    if (!audio) {
      return;
    }
    this.start();
    if (!this.context || this.currentBgm?.key === key) {
      return;
    }
    this.stopBgm(audio.fade_ms);
    if (audio.url) {
      void this.playBufferBgm(audio).catch(() => this.playFallbackBgm(audio));
      return;
    }
    this.playFallbackBgm(audio);
  }

  stopBgm(fadeMs = 350) {
    const current = this.currentBgm;
    if (!current || !this.context) {
      return;
    }
    const fadeSeconds = Math.max(0.05, fadeMs / 1000);
    if (current.gain) {
      current.gain.gain.cancelScheduledValues(this.context.currentTime);
      current.gain.gain.setValueAtTime(current.gain.gain.value, this.context.currentTime);
      current.gain.gain.linearRampToValueAtTime(0.0001, this.context.currentTime + fadeSeconds);
    }
    window.setTimeout(() => {
      current.source?.stop();
      current.oscillator?.stop();
      current.element?.pause();
    }, fadeSeconds * 1000 + 30);
    this.currentBgm = undefined;
  }

  playSfx(key: string, volumeMultiplier = 1) {
    const audio = this.gameData.getAudio(key);
    if (!audio) {
      return;
    }
    this.start();
    if (!this.context) {
      return;
    }
    if (audio.url) {
      void this.playBufferSfx(audio, volumeMultiplier).catch(() =>
        this.playFallbackSfx(audio, volumeMultiplier)
      );
      return;
    }
    this.playFallbackSfx(audio, volumeMultiplier);
  }

  private async playBufferBgm(audio: s_audio_item) {
    if (!this.context || !this.bgmGain) {
      return;
    }
    const buffer = await this.loadBuffer(audio.url);
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = audio.loop;
    gain.gain.value = audio.volume;
    source.connect(gain);
    gain.connect(this.bgmGain);
    source.start();
    this.currentBgm = { key: audio.key, source, gain };
  }

  private async playBufferSfx(audio: s_audio_item, volumeMultiplier: number) {
    if (!this.context || !this.sfxGain) {
      return;
    }
    const buffer = await this.loadBuffer(audio.url);
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = audio.volume * volumeMultiplier;
    source.connect(gain);
    gain.connect(this.sfxGain);
    source.start();
  }

  private loadBuffer(url: string) {
    const cached = this.bufferCache.get(url);
    if (cached) {
      return cached;
    }
    const pending = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to load audio ${url}`);
        }
        return response.arrayBuffer();
      })
      .then((buffer) => this.context!.decodeAudioData(buffer));
    this.bufferCache.set(url, pending);
    return pending;
  }

  private playFallbackBgm(audio: s_audio_item) {
    if (!this.context || !this.bgmGain) {
      return;
    }
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const isBoss = audio.fallback === "boss";
    oscillator.type = isBoss ? "sawtooth" : "sine";
    oscillator.frequency.value = isBoss ? 82 : 146;
    gain.gain.value = audio.volume * (isBoss ? 0.18 : 0.12);
    oscillator.connect(gain);
    gain.connect(this.bgmGain);
    oscillator.start();
    this.currentBgm = { key: audio.key, oscillator, gain };
  }

  private playFallbackSfx(audio: s_audio_item, volumeMultiplier: number) {
    if (!this.context || !this.sfxGain) {
      return;
    }
    const spec = this.getFallbackSpec(audio.fallback);
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = spec.type;
    oscillator.frequency.setValueAtTime(spec.from, this.context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(spec.to, this.context.currentTime + spec.duration);
    gain.gain.setValueAtTime(audio.volume * volumeMultiplier, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + spec.duration);
    oscillator.connect(gain);
    gain.connect(this.sfxGain!);
    oscillator.start();
    oscillator.stop(this.context.currentTime + spec.duration + 0.02);
  }

  private getFallbackSpec(name: string) {
    const specs: Record<string, { from: number; to: number; duration: number; type: OscillatorType }> = {
      shoot_light: { from: 640, to: 420, duration: 0.055, type: "square" },
      shoot_mid: { from: 760, to: 360, duration: 0.07, type: "sawtooth" },
      shoot_heavy: { from: 900, to: 260, duration: 0.09, type: "sawtooth" },
      shoot_crystal: { from: 1180, to: 520, duration: 0.08, type: "triangle" },
      hero_hit: { from: 220, to: 120, duration: 0.13, type: "sawtooth" },
      hit_small: { from: 420, to: 180, duration: 0.07, type: "square" },
      hit_heavy: { from: 320, to: 92, duration: 0.11, type: "sawtooth" },
      pop_death: { from: 520, to: 180, duration: 0.16, type: "triangle" },
      heavy_death: { from: 240, to: 60, duration: 0.2, type: "sawtooth" },
      contact: { from: 180, to: 110, duration: 0.08, type: "square" },
      boss_intro: { from: 92, to: 188, duration: 0.42, type: "sawtooth" },
      boss_fire: { from: 180, to: 72, duration: 0.22, type: "sawtooth" },
      boss_hit: { from: 160, to: 82, duration: 0.14, type: "sawtooth" },
      boss_death: { from: 160, to: 40, duration: 0.58, type: "sawtooth" },
      skill_jump: { from: 520, to: 980, duration: 0.18, type: "triangle" },
      skill_bomb_cast: { from: 360, to: 240, duration: 0.16, type: "triangle" },
      skill_bomb_impact: { from: 140, to: 48, duration: 0.28, type: "sawtooth" },
      skill_blink: { from: 980, to: 420, duration: 0.16, type: "triangle" },
      win: { from: 440, to: 880, duration: 0.36, type: "triangle" },
      lose: { from: 260, to: 90, duration: 0.4, type: "sawtooth" }
    };
    return specs[name] ?? { from: 440, to: 220, duration: 0.1, type: "triangle" as OscillatorType };
  }
}
