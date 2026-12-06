import {
  BGM_PRESETS,
  DEFAULT_BGM_PRESET,
  type AudioManifest,
  type AudioModeKind,
  type BgmPresetId,
  type BgmTrackId,
} from '../types';

export interface PlayWordOptions {
  /** Playback speed multiplier (e.g. 0.85 for slow clear dictation/listening, 1.0 for normal). */
  playbackRate?: number;
}

export type SfxKind =
  | 'desk_slam'
  | 'objection'
  | 'take_that'
  | 'clue_lock'
  | 'miss_shock'
  | 'bond_up'
  | 'case_solved'
  | 'text_blip'
  | 'relic'
  | 'hit'
  | 'crit'
  | 'miss'
  | 'shield_break'
  | 'boss_hit'
  | 'boss_clear'
  | 'tick';

// Pentatonic C-major intervals for pleasing ascending combo chimes
const COMBO_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
const SLICE_FADE_SEC = 0.005; // 5 ms envelope prevents slice-boundary clicks
const BGM_FADE_SEC = 0.35; // 350 ms silky fade-in/out when switching tracks or tab visibility
const BGM_DUCK_GAIN = 0.22; // gentle background ducking while UK English word plays

const BGM_FILE_BY_PRESET: Record<BgmPresetId, string | null> = Object.fromEntries(
  BGM_PRESETS.map((p) => [p.id, p.file]),
) as Record<BgmPresetId, string | null>;

const VALID_BGM_PRESET_IDS = new Set<string>(BGM_PRESETS.map((p) => p.id));

function isValidBgmPreset(val: unknown): val is BgmPresetId {
  return typeof val === 'string' && VALID_BGM_PRESET_IDS.has(val);
}

/**
 * Dual-mode British English Audio + Procedural Courtroom SFX + Studio Memory-Aid MP3 BGM Engine.
 * - Priority 1: Pre-baked mono MP3 sprite slices (<20 ms latency, 5 ms fade, max 2 sprites pre-warmed/episode).
 * - Priority 2: Browser Web Speech API locked to en-GB (also handles Diagnostic items).
 * - BGM: Lazy-loaded seamless studio MP3 loops (6 brand-new v2.3 light music tracks + 'off')
 *   with 0.35 s crossfades, `visibilitychange` auto-pause, and smooth 0.22x ducking during UK pronunciation!
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private manifest: AudioManifest = { version: 1, sprites: {}, clips: {} };
  private readonly rawSpriteBytes = new Map<string, ArrayBuffer>();
  private readonly rawSpriteFetching = new Map<string, Promise<ArrayBuffer | null>>();
  private readonly spriteBuffers = new Map<string, AudioBuffer>();
  private readonly spriteDecoding = new Map<string, Promise<AudioBuffer | null>>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceGain: GainNode | null = null;
  private activeVoiceResolve: (() => void) | null = null;
  private activeVoiceTimer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;
  private bgmMuted = false;
  private cachedUkVoice: SpeechSynthesisVoice | null = null;

  // Studio Memory-Aid MP3 BGM state (lazy-loaded per preset, seamless AudioBufferSourceNode loop)
  private bgmMasterGain: GainNode | null = null;
  private bgmTrack: BgmTrackId | null = null;
  private bgmPreset: BgmPresetId = DEFAULT_BGM_PRESET;
  private lastActiveBgmPreset: Exclude<BgmPresetId, 'off'> = DEFAULT_BGM_PRESET;
  private bgmWanted = false;
  private readonly bgmBuffers = new Map<BgmPresetId, AudioBuffer>();
  private readonly bgmLoading = new Map<BgmPresetId, Promise<AudioBuffer | null>>();
  private activeBgmSource: AudioBufferSourceNode | null = null;
  private activeBgmTrackGain: GainNode | null = null;
  private activeBgmPlayingPreset: BgmPresetId | null = null;
  private bgmSwitchToken = 0;
  private duckRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private visibilityBound = false;

  init(
    manifest: AudioManifest,
    muted = false,
    bgmMuted = false,
    bgmPreset?: BgmPresetId,
  ): void {
    this.manifest = manifest;
    this.muted = muted;
    if (bgmPreset && isValidBgmPreset(bgmPreset)) {
      this.bgmPreset = bgmPreset;
      this.bgmMuted = bgmPreset === 'off';
      if (bgmPreset !== 'off') this.lastActiveBgmPreset = bgmPreset;
    } else {
      this.bgmMuted = bgmMuted;
      this.bgmPreset = bgmMuted ? 'off' : DEFAULT_BGM_PRESET;
    }
    this.refreshUkVoice();
    this.bindVisibilityListener();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = () => {
          this.refreshUkVoice();
        };
      }
    } catch {
      // Safe no-op in headless/sandbox contexts
    }
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.bgmMasterGain) return;
      try {
        const now = this.ctx.currentTime;
        if (document.visibilityState === 'hidden') {
          this.bgmMasterGain.gain.cancelScheduledValues(now);
          this.bgmMasterGain.gain.setTargetAtTime(0.0001, now, BGM_FADE_SEC / 3);
        } else if (!this.muted && !this.bgmMuted && this.bgmPreset !== 'off') {
          if (this.ctx.state === 'suspended') {
            void this.ctx.resume().catch(() => {});
          }
          this.bgmMasterGain.gain.cancelScheduledValues(now);
          this.bgmMasterGain.gain.setTargetAtTime(1.0, now, BGM_FADE_SEC / 3);
        }
      } catch {
        // Safe no-op
      }
    });
  }

  getAudioMode(): AudioModeKind {
    const hasClips = Object.keys(this.manifest.clips ?? {}).length > 0;
    const hasSprites = Object.keys(this.manifest.sprites ?? {}).length > 0;
    return hasClips && hasSprites ? 'mp3-sprites' : 'web-speech';
  }

  getMappedClipCount(): number {
    return Object.keys(this.manifest.clips ?? {}).length;
  }

  getLoadedSpriteCount(): number {
    return this.spriteBuffers.size;
  }

  getLoadedBgmPresetCount(): number {
    return this.bgmBuffers.size;
  }

  getBgmTrack(): BgmTrackId | null {
    return this.bgmTrack;
  }

  getBgmPreset(): BgmPresetId {
    return this.bgmPreset;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isBgmMuted(): boolean {
    return this.bgmMuted || this.bgmPreset === 'off';
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.bgmMasterGain = this.ctx.createGain();
          this.bgmMasterGain.gain.value = this.isBgmMuted() ? 0.0001 : 1.0;
          this.bgmMasterGain.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (
      ctx &&
      this.bgmWanted &&
      !this.muted &&
      !this.isBgmMuted() &&
      this.bgmPreset !== 'off' &&
      this.activeBgmPlayingPreset !== this.bgmPreset
    ) {
      void this.playBgmPresetInternal(this.bgmPreset);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
      this.fadeOutCurrentBgm();
    } else if (this.bgmWanted && !this.isBgmMuted() && this.bgmPreset !== 'off') {
      void this.playBgmPresetInternal(this.bgmPreset);
    }
  }

  setBgmMuted(bgmMuted: boolean): void {
    if (bgmMuted) {
      this.setBgmPreset('off');
    } else {
      this.setBgmPreset(this.lastActiveBgmPreset);
    }
  }

  setBgmPreset(preset: BgmPresetId, opts?: { autoplay?: boolean }): void {
    if (!isValidBgmPreset(preset)) return;
    this.bgmPreset = preset;
    this.bgmMuted = preset === 'off';
    if (preset !== 'off') {
      this.lastActiveBgmPreset = preset;
    }

    if (preset === 'off' || this.muted) {
      this.bgmSwitchToken += 1;
      this.fadeOutCurrentBgm();
      return;
    }

    if (opts?.autoplay === false) {
      return;
    }

    this.bgmWanted = true;
    if (this.ctx && this.bgmMasterGain) {
      try {
        this.bgmMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.bgmMasterGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.05);
      } catch {
        // ignore
      }
    }
    void this.playBgmPresetInternal(preset);
  }

  // ---------- Studio Memory-Aid MP3 BGM (Lazy-Loaded Seamless Loops) ----------

  startBgm(track?: BgmTrackId): void {
    if (track) this.bgmTrack = track;
    this.bgmWanted = true;
    // Defer initial network fetch until first user gesture (`unlock()` / `setBgmPreset()`)
    if (!this.ctx || this.muted || this.isBgmMuted() || this.bgmPreset === 'off') {
      return;
    }
    if (this.activeBgmPlayingPreset !== this.bgmPreset) {
      void this.playBgmPresetInternal(this.bgmPreset);
    }
  }

  stopBgm(): void {
    this.bgmWanted = false;
    this.bgmSwitchToken += 1;
    this.fadeOutCurrentBgm();
  }

  private fadeOutCurrentBgm(): void {
    const prevSource = this.activeBgmSource;
    const prevGain = this.activeBgmTrackGain;
    this.activeBgmSource = null;
    this.activeBgmTrackGain = null;
    this.activeBgmPlayingPreset = null;

    if (!prevSource || !prevGain) return;
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        prevGain.gain.cancelScheduledValues(now);
        prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value), now);
        prevGain.gain.linearRampToValueAtTime(0.0001, now + BGM_FADE_SEC);
        setTimeout(() => {
          try {
            prevSource.stop();
            prevSource.disconnect();
            prevGain.disconnect();
          } catch {
            // already stopped
          }
        }, Math.ceil(BGM_FADE_SEC * 1000) + 40);
      } else {
        prevSource.stop();
        prevSource.disconnect();
        prevGain.disconnect();
      }
    } catch {
      // Safe no-op
    }
  }

  private loadBgmBuffer(preset: BgmPresetId): Promise<AudioBuffer | null> {
    const cached = this.bgmBuffers.get(preset);
    if (cached) return Promise.resolve(cached);

    const pending = this.bgmLoading.get(preset);
    if (pending) return pending;

    const url = BGM_FILE_BY_PRESET[preset];
    const ctx = this.ensureContext();
    if (!url || !ctx || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    const req = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((raw) => (raw ? ctx.decodeAudioData(raw.slice(0)) : null))
      .then((decoded) => {
        if (decoded) {
          this.bgmBuffers.set(preset, decoded);
        }
        this.bgmLoading.delete(preset);
        return decoded;
      })
      .catch(() => {
        this.bgmLoading.delete(preset);
        return null;
      });

    this.bgmLoading.set(preset, req);
    return req;
  }

  private async playBgmPresetInternal(preset: BgmPresetId): Promise<void> {
    if (preset === 'off' || this.muted || this.isBgmMuted()) return;
    if (this.activeBgmPlayingPreset === preset && this.activeBgmSource) return;

    const token = ++this.bgmSwitchToken;
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmMasterGain) return;

    const buffer = await this.loadBgmBuffer(preset);
    // Abort silently if user switched preset, muted, or stopped while loading
    if (
      !buffer ||
      token !== this.bgmSwitchToken ||
      this.muted ||
      this.isBgmMuted() ||
      this.bgmPreset !== preset
    ) {
      return;
    }

    this.fadeOutCurrentBgm();

    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      const trackGain = ctx.createGain();
      src.buffer = buffer;
      src.loop = true;

      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(1.0, now + BGM_FADE_SEC);

      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      this.bgmMasterGain.gain.setTargetAtTime(hidden ? 0.0001 : 1.0, now, 0.04);

      src.connect(trackGain);
      trackGain.connect(this.bgmMasterGain);
      src.start(now);

      this.activeBgmSource = src;
      this.activeBgmTrackGain = trackGain;
      this.activeBgmPlayingPreset = preset;
    } catch {
      // Degrade silently in headless/sandbox environments with 0 console errors
    }
  }

  private duckBgmBriefly(durationMs: number): void {
    if (!this.ctx || !this.bgmMasterGain || this.isBgmMuted() || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setTargetAtTime(BGM_DUCK_GAIN, now, 0.03);
      if (this.duckRestoreTimer) clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = setTimeout(() => {
        const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        if (this.ctx && this.bgmMasterGain && !this.isBgmMuted() && !this.muted && !hidden) {
          this.bgmMasterGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.14);
        }
      }, Math.max(300, durationMs + 160));
    } catch {
      // ignore
    }
  }

  // ---------- UK English Pronunciation (MP3 Sprites + en-GB Fallback) ----------

  private refreshUkVoice(): void {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
        return;
      }
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;

      const gbVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en-gb'));
      if (gbVoices.length > 0) {
        const preferred =
          gbVoices.find((v) => /sonia|ryan|libby|daniel|martha|hazel|george|google uk/i.test(v.name)) ??
          gbVoices[0];
        this.cachedUkVoice = preferred;
        return;
      }
      const sgOrAu = voices.find((v) => /^en-(sg|au|nz|ie)/i.test(v.lang));
      if (sgOrAu) {
        this.cachedUkVoice = sgOrAu;
        return;
      }
      this.cachedUkVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;
    } catch {
      this.cachedUkVoice = null;
    }
  }

  hasUkVoice(): boolean {
    if (!this.cachedUkVoice) this.refreshUkVoice();
    return Boolean(this.cachedUkVoice && this.cachedUkVoice.lang.toLowerCase().startsWith('en-gb'));
  }

  stopSpeech(): void {
    if (this.activeVoiceTimer) {
      clearTimeout(this.activeVoiceTimer);
      this.activeVoiceTimer = null;
    }
    const pendingResolve = this.activeVoiceResolve;
    this.activeVoiceResolve = null;

    try {
      if (this.activeVoiceSource) {
        this.activeVoiceSource.onended = null;
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
        this.activeVoiceSource = null;
      }
      if (this.activeVoiceGain) {
        this.activeVoiceGain.disconnect();
        this.activeVoiceGain = null;
      }
    } catch {
      this.activeVoiceSource = null;
      this.activeVoiceGain = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }

    if (pendingResolve) {
      pendingResolve();
    }
  }

  private fetchSpriteBytes(spriteId: string): Promise<ArrayBuffer | null> {
    const cached = this.rawSpriteBytes.get(spriteId);
    if (cached) return Promise.resolve(cached);

    const pending = this.rawSpriteFetching.get(spriteId);
    if (pending) return pending;

    const url = this.manifest.sprites[spriteId];
    if (!url || typeof fetch !== 'function') return Promise.resolve(null);

    const req = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (buf) this.rawSpriteBytes.set(spriteId, buf);
        this.rawSpriteFetching.delete(spriteId);
        return buf;
      })
      .catch(() => {
        this.rawSpriteFetching.delete(spriteId);
        return null;
      });

    this.rawSpriteFetching.set(spriteId, req);
    return req;
  }

  private async loadSpriteBuffer(spriteId: string): Promise<AudioBuffer | null> {
    const cached = this.spriteBuffers.get(spriteId);
    if (cached) return cached;

    const pending = this.spriteDecoding.get(spriteId);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const loader = this.fetchSpriteBytes(spriteId)
      .then((raw) => (raw ? ctx.decodeAudioData(raw.slice(0)) : null))
      .then((decoded) => {
        if (decoded) {
          this.spriteBuffers.set(spriteId, decoded);
          this.rawSpriteBytes.delete(spriteId);
        }
        this.spriteDecoding.delete(spriteId);
        return decoded;
      })
      .catch(() => {
        this.spriteDecoding.delete(spriteId);
        return null;
      });

    this.spriteDecoding.set(spriteId, loader);
    return loader;
  }

  /**
   * Silently pre-warms at most 2 MP3 sprites for the current episode (never fetches all 28 on boot).
   */
  async preloadWords(wordIds: string[]): Promise<void> {
    if (this.getAudioMode() !== 'mp3-sprites' || wordIds.length === 0) return;

    const spriteIds = new Set<string>();
    for (const id of wordIds) {
      const clip = this.manifest.clips[id];
      if (clip && this.manifest.sprites[clip.sprite]) {
        spriteIds.add(clip.sprite);
      }
      if (spriteIds.size >= 2) break;
    }

    if (spriteIds.size === 0) return;
    const tasks = Array.from(spriteIds).map(async (sid) => {
      if (this.ctx && !this.muted) {
        await this.loadSpriteBuffer(sid);
      } else {
        await this.fetchSpriteBytes(sid);
      }
    });
    await Promise.allSettled(tasks);
  }

  private normalizePlaybackRate(rate?: number): number {
    if (typeof rate !== 'number' || !Number.isFinite(rate)) return 1.0;
    return Math.max(0.5, Math.min(1.5, rate));
  }

  private async playWordInternal(
    wordId: string,
    fallbackText: string,
    opts: PlayWordOptions | undefined,
    waitForEnd: boolean,
  ): Promise<void> {
    if (this.muted) return;
    const rate = this.normalizePlaybackRate(opts?.playbackRate);

    const clip = this.manifest.clips[wordId];
    if (clip && this.manifest.sprites[clip.sprite]) {
      const ctx = this.ensureContext();
      if (ctx) {
        const buffer = await this.loadSpriteBuffer(clip.sprite);
        if (buffer) {
          this.stopSpeech();
          try {
            const startSec = Math.max(0, Math.min(clip.start, Math.max(0, buffer.duration - 0.05)));
            const maxDur = Math.max(0.05, buffer.duration - startSec);
            const durSec = Math.min(maxDur, Math.max(0.08, clip.dur));
            const realDurSec = durSec / rate;
            const fade = Math.min(SLICE_FADE_SEC, realDurSec * 0.2);

            this.duckBgmBriefly(Math.round(realDurSec * 1000));

            const src = ctx.createBufferSource();
            const gain = ctx.createGain();
            const t0 = ctx.currentTime;

            src.buffer = buffer;
            src.playbackRate.value = rate;
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.linearRampToValueAtTime(1.0, t0 + fade);
            gain.gain.setValueAtTime(1.0, Math.max(t0 + fade, t0 + realDurSec - fade));
            gain.gain.linearRampToValueAtTime(0.0001, t0 + realDurSec);

            src.connect(gain);
            gain.connect(ctx.destination);

            this.activeVoiceSource = src;
            this.activeVoiceGain = gain;

            if (!waitForEnd) {
              src.onended = () => {
                if (this.activeVoiceSource === src) {
                  this.activeVoiceSource = null;
                  this.activeVoiceGain = null;
                }
              };
              src.start(t0, startSec, durSec);
              return;
            }

            await new Promise<void>((resolve) => {
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                if (this.activeVoiceTimer) {
                  clearTimeout(this.activeVoiceTimer);
                  this.activeVoiceTimer = null;
                }
                if (this.activeVoiceResolve === finish) {
                  this.activeVoiceResolve = null;
                }
                if (this.activeVoiceSource === src) {
                  this.activeVoiceSource = null;
                  this.activeVoiceGain = null;
                }
                resolve();
              };
              this.activeVoiceResolve = finish;
              src.onended = finish;
              this.activeVoiceTimer = setTimeout(finish, Math.ceil(realDurSec * 1000) + 450);
              src.start(t0, startSec, durSec);
            });
            return;
          } catch {
            // Fall through cleanly to en-GB Web Speech
          }
        }
      }
    }

    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
        if (waitForEnd) {
          const estMs = Math.min(300, Math.max(40, Math.round((fallbackText.length * 15) / rate)));
          await new Promise<void>((resolve) => {
            const finish = () => {
              if (this.activeVoiceResolve === finish) this.activeVoiceResolve = null;
              if (this.activeVoiceTimer) {
                clearTimeout(this.activeVoiceTimer);
                this.activeVoiceTimer = null;
              }
              resolve();
            };
            this.activeVoiceResolve = finish;
            this.activeVoiceTimer = setTimeout(finish, estMs);
          });
        }
        return;
      }
      if (!this.cachedUkVoice) this.refreshUkVoice();
      const approxMs = Math.max(900, Math.round((fallbackText.length * 105 + 450) / rate));
      this.duckBgmBriefly(approxMs);
      this.stopSpeech();

      const utter = new SpeechSynthesisUtterance(fallbackText);
      utter.lang = 'en-GB';
      utter.rate = Math.max(0.5, Math.min(1.5, 0.96 * rate));
      utter.pitch = 1.0;
      if (this.cachedUkVoice) {
        utter.voice = this.cachedUkVoice;
      }

      if (!waitForEnd) {
        window.speechSynthesis.speak(utter);
        return;
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (this.activeVoiceTimer) {
            clearTimeout(this.activeVoiceTimer);
            this.activeVoiceTimer = null;
          }
          if (this.activeVoiceResolve === finish) {
            this.activeVoiceResolve = null;
          }
          resolve();
        };
        this.activeVoiceResolve = finish;
        utter.onend = finish;
        utter.onerror = finish;
        this.activeVoiceTimer = setTimeout(finish, approxMs + 1400);
        window.speechSynthesis.speak(utter);
      });
    } catch {
      // Silent no-op
    }
  }

  async playWord(wordId: string, fallbackText: string, opts?: PlayWordOptions): Promise<void> {
    await this.playWordInternal(wordId, fallbackText, opts, false);
  }

  async playWordAsync(wordId: string, fallbackText: string, opts?: PlayWordOptions): Promise<void> {
    await this.playWordInternal(wordId, fallbackText, opts, true);
  }

  // ---------- Dramatic Ace-Attorney & Campus SFX ----------

  playSfx(kind: SfxKind, combo = 1): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const tone = (
        freq: number,
        startOffset: number,
        dur: number,
        type: OscillatorType,
        peakGain: number,
        endFreq?: number,
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        if (endFreq !== undefined) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + startOffset + dur);
        }
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.025);
      };

      const comboIdx = Math.min(COMBO_FREQS.length - 1, Math.max(0, combo - 1));
      const baseFreq = COMBO_FREQS[comboIdx];

      switch (kind) {
        case 'desk_slam':
          tone(135, 0, 0.14, 'triangle', 0.22, 48);
          tone(290, 0, 0.05, 'square', 0.08, 95);
          break;
        case 'objection':
        case 'shield_break':
          tone(150, 0, 0.09, 'triangle', 0.18, 65);
          tone(440, 0.02, 0.11, 'sawtooth', 0.10, 659.25);
          tone(880, 0.06, 0.17, 'triangle', 0.14);
          break;
        case 'take_that':
        case 'boss_hit':
          tone(180, 0, 0.10, 'square', 0.11, 75);
          tone(587.33, 0.02, 0.12, 'sawtooth', 0.10);
          tone(880, 0.09, 0.20, 'triangle', 0.15, 1174.66);
          break;
        case 'clue_lock':
        case 'hit':
          tone(baseFreq, 0, 0.11, 'triangle', 0.12);
          break;
        case 'crit':
          tone(baseFreq, 0, 0.10, 'triangle', 0.14);
          tone(baseFreq * 1.5, 0.05, 0.15, 'sine', 0.13);
          break;
        case 'miss_shock':
        case 'miss':
          tone(240, 0, 0.12, 'sawtooth', 0.08, 150);
          tone(165, 0.06, 0.18, 'sine', 0.13, 110);
          break;
        case 'bond_up':
          tone(523.25, 0, 0.12, 'sine', 0.12);
          tone(659.25, 0.08, 0.12, 'sine', 0.12);
          tone(783.99, 0.16, 0.14, 'sine', 0.12);
          tone(987.77, 0.24, 0.22, 'triangle', 0.14);
          break;
        case 'case_solved':
        case 'boss_clear':
          tone(523.25, 0, 0.13, 'triangle', 0.14);
          tone(659.25, 0.09, 0.13, 'triangle', 0.14);
          tone(783.99, 0.18, 0.15, 'triangle', 0.14);
          tone(1046.5, 0.28, 0.30, 'sine', 0.16);
          break;
        case 'relic':
          tone(440, 0, 0.09, 'sine', 0.10);
          tone(659.25, 0.07, 0.15, 'sine', 0.11);
          break;
        case 'text_blip':
          tone(540 + (combo % 5) * 45, 0, 0.028, 'sine', 0.035);
          break;
        case 'tick':
          tone(920, 0, 0.03, 'sine', 0.04);
          break;
      }
    } catch {
      // Safe no-op
    }
  }
}
