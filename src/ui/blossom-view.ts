import { renderCharacterSvg } from '../art/characters-svg';
import { renderSceneSvg } from '../art/scenes-svg';
import type { AudioEngine } from '../engine/audio';
import {
  advanceLionChainToken,
  applyBlossomExamWordLearning,
  buildLionBlossomHint,
  finalizeBlossomSessionLearning,
  getLionInflectionStem,
  LION_BLOSSOM_CHUNKS,
  LION_BLOSSOM_INITIAL_HINTS,
  LION_BLOSSOM_MAX_HEARTS,
  LION_BLOSSOM_THEMES,
  LION_BOSS_PROFILES,
  pickLionBossMove,
  pickLionInitialToken,
  validateLionBlossomSubmission,
  type LionBlossomDictBundle,
  type LionBlossomHintPayload,
  type LionBlossomHistoryEntry,
  type LionBlossomIndex,
  type LionBlossomRuleMode,
  type LionBlossomThemeId,
  type LionBlossomTimeLimitSec,
  type LionBlossomTokenState,
  type LionBlossomUsReminder,
  buildLionBlossomIndex,
} from '../game/blossom-engine';
import { CHARACTER_LIST, CHARACTERS } from '../story/characters';
import type {
  BgmPresetId,
  CharacterId,
  EmotionId,
  PersistedState,
  UkUsVariantsData,
  VocabItem,
} from '../types';
import { getBgmPresetShortLabel } from './overlays';

const KEY_ROWS: string[][] = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE', 'SUBMIT'],
];

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type OpponentMode = 'boss' | 'pass_and_play';
type ViewPhase = 'loading' | 'setup' | 'playing' | 'summary';

interface FighterState {
  id: string;
  name: string;
  isBot: boolean;
  bossId?: CharacterId;
  avatarEmoji?: string;
  hearts: number;
  hintsLeft: number;
  score: number;
  streak: number;
  maxStreak: number;
  examCrits: number;
  wordsPlayed: number;
}

export interface BlossomViewDeps {
  getState: () => PersistedState;
  bank: VocabItem[];
  ukUsVariants: UkUsVariantsData;
  audio: AudioEngine;
  persistState: () => Promise<void>;
  getBgmPreset: () => BgmPresetId;
  callbacks: {
    onReturnHub: () => void;
    onToggleMute: () => void;
    onToggleBgm: () => void;
    onOpenDailyStats: () => void;
    onNotify: (msg: string) => void;
  };
}

let cachedDictBundle: LionBlossomDictBundle | null = null;

export class LionBlossomView {
  public readonly element: HTMLElement;
  private readonly deps: BlossomViewDeps;
  private index: LionBlossomIndex | null = null;
  private phase: ViewPhase = 'loading';
  private destroyed = false;

  // Setup config
  private opponentMode: OpponentMode = 'boss';
  private bossId: CharacterId = 'aisha';
  private ruleMode: LionBlossomRuleMode = 'random';
  private selectedChunkId = 'random';
  private selectedThemeId: LionBlossomThemeId | 'random' = 'random';
  private timeLimitSec: LionBlossomTimeLimitSec = 25;
  private p1Name = '转学生';
  private p2Name = '家长 / 伙伴';

  // Active match state
  private fighters: [FighterState, FighterState] | null = null;
  private activeIdx: 0 | 1 = 0;
  private turnNumber = 1;
  private token: LionBlossomTokenState | null = null;
  private usedWords = new Set<string>();
  private usedStems = new Map<string, string>();
  private history: LionBlossomHistoryEntry[] = [];
  private typed = '';
  private activeHint: LionBlossomHintPayload | null = null;
  private feedback: { text: string; tone: 'info' | 'crit' | 'ok' | 'warn' } | null = null;
  private usReminder: LionBlossomUsReminder | null = null;
  private pendingParentOverride: { word: string; playerIdx: 0 | 1 } | null = null;
  private bossEmotion: EmotionId = 'happy';
  private bossSpeech = '';
  private turnEndsAt = 0;
  private startedAtMs = 0;
  private timerRaf = 0;
  private aiTimer: number | null = null;
  private showSoftKeyboard = false;
  private winnerIdx: 0 | 1 | null = null;
  private fsrsReinforcedCount = 0;
  private newExamWordsCount = 0;
  private summaryRewards: { bondXpGained: number; coinsGained: number; bossName: string | null } | null = null;

  constructor(deps: BlossomViewDeps) {
    this.deps = deps;
    this.element = document.createElement('div');
    this.element.className = 'lion-blossom-root';
    this.showSoftKeyboard =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 860);
    this.render();
    void this.loadDictionary();
  }

  private async loadDictionary(): Promise<void> {
    try {
      if (!cachedDictBundle) {
        const res = await fetch('./data/blossom-dict.json');
        if (!res.ok) throw new Error('Failed to fetch blossom-dict.json');
        cachedDictBundle = (await res.json()) as LionBlossomDictBundle;
      }
      if (this.destroyed) return;
      this.index = buildLionBlossomIndex(
        this.deps.bank,
        this.deps.ukUsVariants,
        cachedDictBundle,
      );
      this.phase = 'setup';
      this.render();
    } catch {
      if (this.destroyed) return;
      this.deps.callbacks.onNotify('词林飞花令词典加载失败，请刷新重试。');
      this.deps.callbacks.onReturnHub();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopTimers();
    this.deps.audio.stopSpeech();
    this.element.innerHTML = '';
  }

  public syncAudioPills(): void {
    const muteBtn = this.element.querySelector<HTMLButtonElement>('[data-lb-nav="mute"]');
    if (muteBtn) {
      const muted = this.deps.audio.isMuted();
      muteBtn.textContent = muted ? '🔇 静音' : '🔊 语音开';
    }
    const bgmBtn = this.element.querySelector<HTMLButtonElement>('[data-lb-nav="bgm"]');
    if (bgmBtn) {
      bgmBtn.textContent = getBgmPresetShortLabel(this.deps.getBgmPreset());
    }
  }

  public handleKey(e: KeyboardEvent): void {
    if (this.phase !== 'playing' || !this.fighters) return;
    if (this.fighters[this.activeIdx].isBot) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      this.backspaceLetter();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.submitWord(this.typed);
    } else if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      this.appendLetter(e.key.toLowerCase());
    }
  }

  private stopTimers(): void {
    if (this.timerRaf) {
      cancelAnimationFrame(this.timerRaf);
      this.timerRaf = 0;
    }
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private startMatch(): void {
    if (!this.index) return;
    this.deps.audio.unlock();
    this.stopTimers();

    const bossDef = CHARACTERS[this.bossId];
    const bossProfile = LION_BOSS_PROFILES[this.bossId];

    const f1: FighterState = {
      id: 'p1',
      name: this.p1Name.trim() || '转学生',
      isBot: false,
      avatarEmoji: '🦁',
      hearts: LION_BLOSSOM_MAX_HEARTS,
      hintsLeft: LION_BLOSSOM_INITIAL_HINTS,
      score: 0,
      streak: 0,
      maxStreak: 0,
      examCrits: 0,
      wordsPlayed: 0,
    };

    const f2: FighterState =
      this.opponentMode === 'boss'
        ? {
            id: 'boss',
            name: `${bossDef.nameCn} · ${bossDef.roleCn}`,
            isBot: true,
            bossId: this.bossId,
            hearts: LION_BLOSSOM_MAX_HEARTS,
            hintsLeft: 0,
            score: 0,
            streak: 0,
            maxStreak: 0,
            examCrits: 0,
            wordsPlayed: 0,
          }
        : {
            id: 'p2',
            name: this.p2Name.trim() || '家长 / 伙伴',
            isBot: false,
            avatarEmoji: '👨‍👩‍👧',
            hearts: LION_BLOSSOM_MAX_HEARTS,
            hintsLeft: LION_BLOSSOM_INITIAL_HINTS,
            score: 0,
            streak: 0,
            maxStreak: 0,
            examCrits: 0,
            wordsPlayed: 0,
          };

    this.fighters = [f1, f2];
    this.activeIdx = 0;
    this.turnNumber = 1;
    this.usedWords.clear();
    this.usedStems.clear();
    this.history = [];
    this.typed = '';
    this.activeHint = null;
    this.usReminder = null;
    this.pendingParentOverride = null;
    this.winnerIdx = null;
    this.fsrsReinforcedCount = 0;
    this.newExamWordsCount = 0;
    this.summaryRewards = null;
    this.startedAtMs = Date.now();
    this.bossEmotion = 'happy';
    this.bossSpeech = bossProfile.introQuote;

    this.token = pickLionInitialToken(this.ruleMode, Math.random, {
      chunkId:
        this.ruleMode === 'chunk' && this.selectedChunkId !== 'random'
          ? this.selectedChunkId
          : undefined,
      themeId:
        this.ruleMode === 'theme' && this.selectedThemeId !== 'random'
          ? this.selectedThemeId
          : undefined,
    });
    this.feedback = {
      text: `🌸 辩论社开令！【${this.token.label}】，请 ${f1.name} 先发制人！`,
      tone: 'info',
    };
    this.phase = 'playing';
    this.deps.audio.playSfx('desk_slam');
    this.beginTurn();
    this.render();
  }

  private beginTurn(): void {
    this.stopTimers();
    this.typed = '';
    this.activeHint = null;
    this.pendingParentOverride = null;
    if (!this.fighters || !this.token) return;

    const current = this.fighters[this.activeIdx];
    this.turnEndsAt = this.timeLimitSec > 0 ? Date.now() + this.timeLimitSec * 1000 : 0;

    if (this.timeLimitSec > 0) {
      this.startTimerLoop();
    }

    if (current.isBot && current.bossId && this.index) {
      const move = pickLionBossMove({
        bossId: current.bossId,
        turnNumber: this.turnNumber,
        token: this.token,
        usedWords: this.usedWords,
        usedStems: this.usedStems,
        index: this.index,
      });
      const maxDelay =
        this.timeLimitSec > 0 ? Math.max(1200, this.timeLimitSec * 1000 - 1500) : 3200;
      const delay = Math.min(move.delayMs, maxDelay);
      this.aiTimer = window.setTimeout(() => {
        this.aiTimer = null;
        if (this.destroyed || this.phase !== 'playing') return;
        if (move.willStumble || !move.word) {
          this.handleForfeit('timeout');
        } else {
          this.submitWord(move.word, true);
        }
      }, delay);
    }
  }

  private startTimerLoop(): void {
    const tick = () => {
      if (this.destroyed || this.phase !== 'playing' || this.turnEndsAt <= 0) return;
      const remainMs = Math.max(0, this.turnEndsAt - Date.now());
      const pct = Math.max(0, Math.min(100, (remainMs / (this.timeLimitSec * 1000)) * 100));
      const fill = this.element.querySelector<HTMLElement>('#lb-timer-fill');
      const txt = this.element.querySelector<HTMLElement>('#lb-timer-text');
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.classList.toggle('is-urgent', remainMs <= 5000);
      }
      if (txt) {
        txt.textContent = `${Math.ceil(remainMs / 1000)}s`;
        txt.classList.toggle('is-urgent', remainMs <= 5000);
      }
      if (remainMs <= 0) {
        this.handleForfeit('timeout');
        return;
      }
      this.timerRaf = requestAnimationFrame(tick);
    };
    this.timerRaf = requestAnimationFrame(tick);
  }

  private submitWord(rawWord: string, isAiMove = false): void {
    if (!this.index || !this.fighters || !this.token || this.phase !== 'playing') return;
    const idx = this.activeIdx;
    const fighter = this.fighters[idx];
    if (fighter.isBot && !isAiMove) return;

    const res = validateLionBlossomSubmission({
      rawInput: rawWord,
      token: this.token,
      usedWords: this.usedWords,
      usedStems: this.usedStems,
      streak: fighter.streak,
      index: this.index,
    });

    if (!res.ok) {
      if (isAiMove) {
        this.handleForfeit('timeout');
        return;
      }
      this.deps.audio.playSfx('miss_shock');
      this.usReminder = null;
      if (res.penalizeHeart) {
        fighter.hearts = Math.max(0, fighter.hearts - 1);
        fighter.streak = 0;
        this.feedback = { text: res.reason || '出词失误（-1 ❤）', tone: 'warn' };
        if (
          this.opponentMode === 'pass_and_play' &&
          res.allowParentOverride &&
          res.word.length >= 2
        ) {
          this.pendingParentOverride = { word: res.word, playerIdx: idx };
        } else {
          this.pendingParentOverride = null;
        }
        this.typed = '';
        if (fighter.hearts <= 0) {
          this.finishMatch(idx === 0 ? 1 : 0);
          return;
        }
      } else {
        this.feedback = { text: res.reason || '请换一个词再试', tone: 'warn' };
        this.pendingParentOverride = null;
      }
      this.render();
      return;
    }

    // Accepted!
    this.pendingParentOverride = null;
    this.usReminder = res.usReminder ?? null;
    const item = res.vocabItem;
    const tier = res.tier ?? 'common_ok';
    this.usedWords.add(res.word);
    this.usedWords.add(res.canonicalWord);
    this.usedStems.set(res.stem, res.canonicalWord);

    fighter.score += res.points;
    fighter.streak += 1;
    fighter.maxStreak = Math.max(fighter.maxStreak, fighter.streak);
    fighter.wordsPlayed += 1;
    if (tier === 'exam_crit') fighter.examCrits += 1;

    // Positive-only FSRS-5 & Daily Stats update when the human learner hits an exam word!
    if (!fighter.isBot && item) {
      const learned = applyBlossomExamWordLearning(this.deps.getState(), item);
      if (learned.fsrsReinforced) this.fsrsReinforcedCount += 1;
      if (learned.isNew) this.newExamWordsCount += 1;
      void this.deps.persistState();
    }

    const entry: LionBlossomHistoryEntry = {
      turnNumber: this.turnNumber,
      playerId: fighter.id,
      playerName: fighter.name,
      playerAvatar: fighter.isBot ? '🎭' : fighter.avatarEmoji || '🦁',
      isBot: fighter.isBot,
      word: res.word,
      displayWord: item ? item.headword : res.canonicalWord,
      tier,
      points: res.points,
      vocabItem: item,
      usReminder: res.usReminder,
      tokenBadge: this.token.badge,
      timestamp: Date.now(),
    };
    this.history.unshift(entry);

    if (item) {
      this.deps.audio.playSfx(fighter.isBot ? 'hit' : 'crit');
      void this.deps.audio.playWord(item.id, item.headword);
      this.feedback = {
        text: `⚡ ${fighter.name} 考纲暴击「${item.headword}」(${item.cn_gloss}) +${res.points} 分！`,
        tone: 'crit',
      };
      if (!fighter.isBot && this.opponentMode === 'boss') {
        this.bossEmotion = 'shocked';
        this.bossSpeech = LION_BOSS_PROFILES[this.bossId].onPlayerCrit;
      } else if (fighter.isBot) {
        this.bossEmotion = 'smug';
        this.bossSpeech = `接招！「${item.headword}」(${item.cn_gloss})`;
      }
    } else {
      this.deps.audio.playSfx('hit');
      this.feedback = {
        text: `🌸 ${fighter.name} 接出常用词「${entry.displayWord}」+${res.points} 分`,
        tone: 'ok',
      };
      if (fighter.isBot) {
        this.bossEmotion = 'happy';
        this.bossSpeech = `我接「${entry.displayWord}」，轮到你了！`;
      }
    }

    if (this.token.rule === 'chain') {
      this.token = advanceLionChainToken(res.canonicalWord, this.usedWords, this.index);
    }

    this.activeIdx = idx === 0 ? 1 : 0;
    this.turnNumber += 1;
    this.beginTurn();
    this.render();
  }

  private applyParentOverride(): void {
    if (!this.pendingParentOverride || !this.fighters || !this.token || !this.index) return;
    const { word, playerIdx } = this.pendingParentOverride;
    const fighter = this.fighters[playerIdx];
    this.pendingParentOverride = null;

    fighter.hearts = Math.min(LION_BLOSSOM_MAX_HEARTS, fighter.hearts + 1);
    const stem = getLionInflectionStem(word, this.index);
    this.usedWords.add(word);
    this.usedStems.set(stem, word);

    const points = 100 + Math.max(0, word.length - 4) * 15;
    fighter.score += points;
    fighter.streak += 1;
    fighter.maxStreak = Math.max(fighter.maxStreak, fighter.streak);
    fighter.wordsPlayed += 1;

    this.history.unshift({
      turnNumber: this.turnNumber,
      playerId: fighter.id,
      playerName: fighter.name,
      playerAvatar: fighter.avatarEmoji || '🦁',
      isBot: false,
      word,
      displayWord: word,
      tier: 'parent_override',
      points,
      tokenBadge: this.token.badge,
      timestamp: Date.now(),
    });

    this.deps.audio.playSfx('hit');
    this.feedback = {
      text: `👨‍👩‍👧 家长放行「${word}」算对！+${points} 分（已恢复红心）`,
      tone: 'ok',
    };
    this.activeIdx = playerIdx === 0 ? 1 : 0;
    this.turnNumber += 1;
    this.beginTurn();
    this.render();
  }

  private handleForfeit(kind: 'timeout' | 'pass'): void {
    if (!this.fighters || this.phase !== 'playing') return;
    const idx = this.activeIdx;
    const fighter = this.fighters[idx];
    this.deps.audio.playSfx('miss');
    fighter.hearts = Math.max(0, fighter.hearts - 1);
    fighter.streak = 0;

    if (fighter.isBot && this.opponentMode === 'boss') {
      this.bossEmotion = 'sweat';
      this.bossSpeech = LION_BOSS_PROFILES[this.bossId].onAiStumble;
    }

    if (fighter.hearts <= 0) {
      this.feedback = {
        text: `${fighter.name} ${kind === 'timeout' ? '回合超时' : '跳过'}耗尽红心！`,
        tone: 'warn',
      };
      this.finishMatch(idx === 0 ? 1 : 0);
      return;
    }

    this.feedback = {
      text: `${fighter.name} ${kind === 'timeout' ? '思考超时' : '选择跳过'}（-1 ❤，余 ${fighter.hearts} 心）`,
      tone: 'warn',
    };
    this.activeIdx = idx === 0 ? 1 : 0;
    this.turnNumber += 1;
    this.beginTurn();
    this.render();
  }

  private useHint(): void {
    if (!this.fighters || !this.token || !this.index || this.phase !== 'playing') return;
    const fighter = this.fighters[this.activeIdx];
    if (fighter.isBot || this.activeHint) return;
    if (fighter.hintsLeft <= 0) {
      this.deps.callbacks.onNotify('本局灵感锦囊已用完！');
      return;
    }
    const hint = buildLionBlossomHint({
      token: this.token,
      usedWords: this.usedWords,
      usedStems: this.usedStems,
      index: this.index,
    });
    if (!hint) {
      this.deps.callbacks.onNotify('当前令牌考纲词几乎用尽，建议点「换令」！');
      return;
    }
    fighter.hintsLeft -= 1;
    this.activeHint = hint;
    this.deps.audio.playSfx('clue_lock');
    this.render();
  }

  private useReroll(): void {
    if (!this.fighters || !this.token || this.phase !== 'playing') return;
    const fighter = this.fighters[this.activeIdx];
    if (fighter.isBot) return;
    if (fighter.hintsLeft <= 0) {
      this.deps.callbacks.onNotify('本局锦囊已用完！');
      return;
    }
    fighter.hintsLeft -= 1;
    this.token = pickLionInitialToken(this.ruleMode, Math.random, undefined, this.token.badge);
    this.activeHint = null;
    this.pendingParentOverride = null;
    this.typed = '';
    if (this.timeLimitSec > 0) {
      this.turnEndsAt = Date.now() + this.timeLimitSec * 1000;
    }
    this.deps.audio.playSfx('clue_lock');
    this.feedback = {
      text: `🔄 ${fighter.name} 使用换令锦囊，新令牌：【${this.token.label}】！`,
      tone: 'info',
    };
    this.render();
  }

  private finishMatch(winnerIdx: 0 | 1): void {
    this.stopTimers();
    this.winnerIdx = winnerIdx;
    this.phase = 'summary';
    const won = winnerIdx === 0;
    this.deps.audio.playSfx(won ? 'case_solved' : 'bond_up');

    if (this.opponentMode === 'boss') {
      const bp = LION_BOSS_PROFILES[this.bossId];
      this.bossEmotion = won ? 'excited' : 'happy';
      this.bossSpeech = won ? bp.onWin : bp.onLose;
    }

    const p1 = this.fighters?.[0];
    this.summaryRewards = finalizeBlossomSessionLearning(this.deps.getState(), {
      bossId: this.opponentMode === 'boss' ? this.bossId : null,
      won,
      examCrits: p1?.examCrits ?? 0,
      durationMs: Math.max(1000, Date.now() - this.startedAtMs),
    });
    void this.deps.persistState();
    this.render();
  }

  private appendLetter(ch: string): void {
    if (this.typed.length >= 22) return;
    this.typed += ch.toLowerCase();
    this.deps.audio.playSfx('text_blip');
    this.patchTypedBox();
  }

  private backspaceLetter(): void {
    if (!this.typed) return;
    this.typed = this.typed.slice(0, -1);
    this.patchTypedBox();
  }

  private patchTypedBox(): void {
    const box = this.element.querySelector<HTMLElement>('#lb-typed-box');
    if (!box) return;
    if (!this.typed) {
      box.innerHTML = `<span class="lb-placeholder">敲击键盘或点击内置 26 键出词…</span>`;
      return;
    }
    box.innerHTML = this.typed
      .split('')
      .map((ch) => `<span class="lb-letter-tile">${escapeHtml(ch.toUpperCase())}</span>`)
      .join('');
  }

  private renderHearts(hearts: number): string {
    return Array.from({ length: LION_BLOSSOM_MAX_HEARTS })
      .map((_, i) => `<span class="lb-heart ${i < hearts ? 'is-full' : 'is-lost'}">${i < hearts ? '❤️' : '🖤'}</span>`)
      .join('');
  }

  private renderTopBar(): string {
    const muted = this.deps.audio.isMuted();
    return `
      <header class="lb-topbar">
        <div class="lb-topbar-left">
          <button type="button" class="hud-pill-btn" data-lb-nav="hub">← 返回校园主页</button>
          <span class="pill pill-gold">🌸 辩论社 · 词林飞花令</span>
        </div>
        <div class="lb-topbar-right">
          <button type="button" class="hud-pill-btn is-stats-cta" data-lb-nav="stats">📊 每日统计</button>
          <button type="button" class="hud-pill-btn" data-lb-nav="bgm">${escapeHtml(getBgmPresetShortLabel(this.deps.getBgmPreset()))}</button>
          <button type="button" class="hud-pill-btn" data-lb-nav="mute">${muted ? '🔇 静音' : '🔊 语音开'}</button>
        </div>
      </header>
    `;
  }

  private bindTopBar(): void {
    this.element.querySelector('[data-lb-nav="hub"]')?.addEventListener('click', () => {
      this.deps.callbacks.onReturnHub();
    });
    this.element.querySelector('[data-lb-nav="stats"]')?.addEventListener('click', () => {
      this.deps.callbacks.onOpenDailyStats();
    });
    this.element.querySelector('[data-lb-nav="bgm"]')?.addEventListener('click', () => {
      this.deps.callbacks.onToggleBgm();
      this.syncAudioPills();
    });
    this.element.querySelector('[data-lb-nav="mute"]')?.addEventListener('click', () => {
      this.deps.callbacks.onToggleMute();
      this.syncAudioPills();
    });
  }

  private render(): void {
    if (this.phase === 'loading') {
      this.element.innerHTML = `
        <div class="lb-screen">
          <div class="lb-backdrop" aria-hidden="true">${renderSceneSvg('debate')}<div class="lb-scrim"></div></div>
          <div class="lb-content">
            ${this.renderTopBar()}
            <section class="lb-card lb-loading">
              <div style="font-size:2.4rem">🌸</div>
              <h2>正在装载 15,900+ 离线英语与 STEM 飞花词林…</h2>
            </section>
          </div>
        </div>
      `;
      this.bindTopBar();
      return;
    }

    if (this.phase === 'setup') {
      this.renderSetup();
      return;
    }

    if (this.phase === 'playing') {
      this.renderPlaying();
      return;
    }

    this.renderSummary();
  }

  private renderSetup(): void {
    const ruleOptions: { id: LionBlossomRuleMode; icon: string; label: string; sub: string }[] = [
      { id: 'random', icon: '🎲', label: '随机抽令', sub: '三类令牌随机开局' },
      { id: 'chain', icon: '🔗', label: '首尾接龙令', sub: '尾字母接首字母' },
      { id: 'chunk', icon: '🔤', label: '词根/字母块令', sub: 're/con/tion/ph 等' },
      { id: 'theme', icon: '🏷️', label: '话题 & STEM 令', sub: '7大英语 + 4大理科' },
    ];
    const pacingOptions: { id: LionBlossomTimeLimitSec; label: string }[] = [
      { id: 25, label: '25 秒休闲' },
      { id: 15, label: '15 秒紧张' },
      { id: 0, label: '∞ 无限时' },
    ];

    const enThemes = LION_BLOSSOM_THEMES.filter((t) => t.group === 'english');
    const stemThemes = LION_BLOSSOM_THEMES.filter((t) => t.group === 'stem');

    this.element.innerHTML = `
      <div class="lb-screen">
        <div class="lb-backdrop" aria-hidden="true">${renderSceneSvg('debate')}<div class="lb-scrim"></div></div>
        <div class="lb-content">
          ${this.renderTopBar()}

          <section class="lb-card lb-setup-card">
            <div class="lb-setup-head">
              <h1>🌸 鱼尾狮辩论社 · 词林飞花令</h1>
              <p>宽进严奖：任何合法英文词均判对不断连；命中 2,750 考纲英语/STEM 词立即触发<strong>双倍暴击</strong>、离线英音播报，并自动记入<strong>每日背诵统计</strong>与 <strong>FSRS-5 正向强化</strong>！</p>
            </div>

            <div class="lb-section">
              <div class="lb-label">1. 选择对局方式</div>
              <div class="lb-opp-grid">
                <button type="button" class="lb-opp-tile ${this.opponentMode === 'boss' ? 'is-active' : ''}" data-lb-opp="boss">
                  <strong>🎭 挑战校园擂主（4 位角色）</strong>
                  <span>林伟 / 艾莎 / 马库斯 / 陈老师 · 赚取角色羁绊 XP</span>
                </button>
                <button type="button" class="lb-opp-tile ${this.opponentMode === 'pass_and_play' ? 'is-active' : ''}" data-lb-opp="pass_and_play">
                  <strong>👨‍👩‍👧 亲子同屏双人轮流</strong>
                  <span>一机传着玩 · 主题令附家长放行兜底</span>
                </button>
              </div>
            </div>

            ${
              this.opponentMode === 'boss'
                ? `
              <div class="lb-section">
                <div class="lb-label">选择辩论社擂主</div>
                <div class="lb-boss-grid">
                  ${CHARACTER_LIST.map((ch) => {
                    const bp = LION_BOSS_PROFILES[ch.id];
                    const active = this.bossId === ch.id;
                    return `
                      <button type="button" class="lb-boss-card ${active ? 'is-active' : ''}" data-lb-boss="${ch.id}">
                        <div class="lb-boss-art">${renderCharacterSvg(ch.id, active ? 'excited' : 'happy', { uid: `lb_pick_${ch.id}` })}</div>
                        <div class="lb-boss-meta">
                          <strong>${escapeHtml(ch.nameCn)}</strong>
                          <span class="lb-boss-diff">${escapeHtml(bp.difficultyLabel)}</span>
                          <span class="lb-boss-tier">${escapeHtml(bp.tierBadge)}</span>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `
                : `
              <div class="lb-pnp-grid">
                <div>
                  <label class="lb-label" for="lb-p1-name">选手 1（孩子）</label>
                  <input id="lb-p1-name" class="lb-text-input" maxlength="14" value="${escapeHtml(this.p1Name)}" />
                </div>
                <div>
                  <label class="lb-label" for="lb-p2-name">选手 2（家长 / 伙伴）</label>
                  <input id="lb-p2-name" class="lb-text-input" maxlength="14" value="${escapeHtml(this.p2Name)}" />
                </div>
              </div>
            `
            }

            <div class="lb-section">
              <div class="lb-label">2. 选择飞花令牌</div>
              <div class="lb-rule-grid">
                ${ruleOptions
                  .map(
                    (r) => `
                  <button type="button" class="lb-rule-btn ${this.ruleMode === r.id ? 'is-active' : ''}" data-lb-rule="${r.id}">
                    <span class="lb-rule-icon">${r.icon}</span>
                    <strong>${r.label}</strong>
                    <small>${r.sub}</small>
                  </button>
                `,
                  )
                  .join('')}
              </div>
            </div>

            ${
              this.ruleMode === 'chunk'
                ? `
              <div class="lb-section">
                <div class="lb-label">指定词根 / 字母块（可选）</div>
                <div class="lb-pill-wrap">
                  <button type="button" class="lb-pill ${this.selectedChunkId === 'random' ? 'is-active' : ''}" data-lb-chunk="random">🎲 随机抽块</button>
                  ${LION_BLOSSOM_CHUNKS.map(
                    (c) => `
                    <button type="button" class="lb-pill ${this.selectedChunkId === c.id ? 'is-active' : ''}" data-lb-chunk="${c.id}">${c.label}</button>
                  `,
                  ).join('')}
                </div>
              </div>
            `
                : ''
            }

            ${
              this.ruleMode === 'theme'
                ? `
              <div class="lb-section">
                <div class="lb-label">指定 O-Level 英语话题 / STEM 学科令</div>
                <div class="lb-pill-wrap">
                  <button type="button" class="lb-pill ${this.selectedThemeId === 'random' ? 'is-active' : ''}" data-lb-theme="random">🎲 随机主题</button>
                  ${enThemes
                    .map(
                      (t) => `
                    <button type="button" class="lb-pill ${this.selectedThemeId === t.id ? 'is-active' : ''}" data-lb-theme="${t.id}">${t.icon} ${t.label}</button>
                  `,
                    )
                    .join('')}
                  ${stemThemes
                    .map(
                      (t) => `
                    <button type="button" class="lb-pill is-stem ${this.selectedThemeId === t.id ? 'is-active' : ''}" data-lb-theme="${t.id}">${t.icon} ${t.label}</button>
                  `,
                    )
                    .join('')}
                </div>
              </div>
            `
                : ''
            }

            <div class="lb-section">
              <div class="lb-label">3. 回合节奏（3 心血条 + 2 次灵感/换令锦囊）</div>
              <div class="lb-pill-wrap">
                ${pacingOptions
                  .map(
                    (p) => `
                  <button type="button" class="lb-pill ${this.timeLimitSec === p.id ? 'is-active' : ''}" data-lb-pace="${p.id}">${p.label}</button>
                `,
                  )
                  .join('')}
              </div>
            </div>

            <div class="lb-start-row">
              <button type="button" id="btn-lb-start" class="btn btn-hero btn-lg">🌸 鸣锣开令 · 开始对擂！</button>
            </div>
          </section>
        </div>
      </div>
    `;

    this.bindTopBar();
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-opp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.opponentMode = btn.dataset.lbOpp as OpponentMode;
        this.render();
      });
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-boss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.bossId = btn.dataset.lbBoss as CharacterId;
        this.render();
      });
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-rule]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ruleMode = btn.dataset.lbRule as LionBlossomRuleMode;
        this.render();
      });
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-chunk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedChunkId = btn.dataset.lbChunk || 'random';
        this.render();
      });
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedThemeId = (btn.dataset.lbTheme as LionBlossomThemeId | 'random') || 'random';
        this.render();
      });
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-pace]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.timeLimitSec = Number(btn.dataset.lbPace) as LionBlossomTimeLimitSec;
        this.render();
      });
    });
    this.element.querySelector<HTMLInputElement>('#lb-p1-name')?.addEventListener('input', (e) => {
      this.p1Name = (e.target as HTMLInputElement).value.slice(0, 14);
    });
    this.element.querySelector<HTMLInputElement>('#lb-p2-name')?.addEventListener('input', (e) => {
      this.p2Name = (e.target as HTMLInputElement).value.slice(0, 14);
    });
    this.element.querySelector('#btn-lb-start')?.addEventListener('click', () => this.startMatch());
  }

  private renderPlaying(): void {
    if (!this.fighters || !this.token) return;
    const [f1, f2] = this.fighters;
    const active = this.fighters[this.activeIdx];
    const isAiTurn = active.isBot;

    this.element.innerHTML = `
      <div class="lb-screen">
        <div class="lb-backdrop" aria-hidden="true">${renderSceneSvg('debate')}<div class="lb-scrim"></div></div>
        <div class="lb-content lb-playing-content">
          ${this.renderTopBar()}

          <div class="lb-stage-bar">
            <div class="lb-stage-meta">
              <span class="pill pill-ink">第 ${this.turnNumber} 回合</span>
              <span class="pill pill-gold">${escapeHtml(this.token.badge)}</span>
              <span class="lb-meta-note">已飞 ${this.history.length} 词 · 考纲强化 ${this.fsrsReinforcedCount}</span>
            </div>
            <div class="lb-timer-box">
              ${
                this.timeLimitSec > 0
                  ? `
                <div class="lb-timer-track"><div class="lb-timer-fill" id="lb-timer-fill" style="width:100%"></div></div>
                <span class="lb-timer-sec" id="lb-timer-text">${this.timeLimitSec}s</span>
              `
                  : `<span class="pill pill-emerald">∞ 无限时沉浸</span>`
              }
            </div>
            <button type="button" class="btn btn-sm" id="btn-lb-back-setup">重选令牌</button>
          </div>

          <section class="lb-versus-grid">
            <div class="lb-fighter-card ${this.activeIdx === 0 ? 'is-active' : ''}">
              <div class="lb-fighter-row">
                <span class="lb-fighter-emoji">${escapeHtml(f1.avatarEmoji || '🦁')}</span>
                <div class="lb-fighter-info">
                  <strong>${escapeHtml(f1.name)}</strong>
                  <div class="lb-hearts">${this.renderHearts(f1.hearts)}</div>
                </div>
                <div class="lb-fighter-score">
                  <strong>${f1.score}</strong>
                  <span>${f1.streak > 1 ? `🔥${f1.streak}连` : `⚡${f1.examCrits}暴击`}</span>
                </div>
              </div>
              ${this.activeIdx === 0 ? `<div class="lb-turn-tag">🎯 轮到你出招！</div>` : ''}
            </div>

            <div class="lb-fighter-card ${this.activeIdx === 1 ? 'is-active' : ''}">
              <div class="lb-fighter-row">
                ${
                  f2.bossId
                    ? `<div class="lb-mini-portrait">${renderCharacterSvg(f2.bossId, this.bossEmotion, { uid: 'lb_boss_live' })}</div>`
                    : `<span class="lb-fighter-emoji">${escapeHtml(f2.avatarEmoji || '👨‍👩‍👧')}</span>`
                }
                <div class="lb-fighter-info">
                  <strong>${escapeHtml(f2.name)}</strong>
                  <div class="lb-hearts">${this.renderHearts(f2.hearts)}</div>
                </div>
                <div class="lb-fighter-score">
                  <strong>${f2.score}</strong>
                  <span>${f2.streak > 1 ? `🔥${f2.streak}连` : `⚡${f2.examCrits}暴击`}</span>
                </div>
              </div>
              ${
                this.opponentMode === 'boss' && this.bossSpeech
                  ? `<div class="lb-boss-quip">“${escapeHtml(this.bossSpeech)}”</div>`
                  : this.activeIdx === 1
                    ? `<div class="lb-turn-tag">🎯 轮到 ${escapeHtml(f2.name)} 出招！</div>`
                    : ''
              }
            </div>
          </section>

          <section class="lb-card lb-token-banner">
            <div class="lb-token-kicker">当前令牌 · ACTIVE TOKEN</div>
            <div class="lb-token-title">${escapeHtml(this.token.label)}</div>
            <div class="lb-token-desc">${escapeHtml(this.token.prompt)}</div>
            ${this.token.hintNote ? `<div class="lb-token-note">✨ ${escapeHtml(this.token.hintNote)}</div>` : ''}
            ${
              this.feedback
                ? `<div class="lb-feedback is-${this.feedback.tone}">${escapeHtml(this.feedback.text)}</div>`
                : ''
            }
            ${
              this.usReminder
                ? `<div class="lb-us-reminder">🇸🇬 <strong>新加坡英式规范提醒</strong>：${escapeHtml(this.usReminder.note)}</div>`
                : ''
            }
            ${
              this.pendingParentOverride
                ? `
              <div class="lb-override-bar">
                <span>亲子同屏裁判：如果「<strong>${escapeHtml(this.pendingParentOverride.word)}</strong>」符合当前主题，家长可一键放行</span>
                <button type="button" class="btn btn-gold btn-sm" id="btn-lb-parent-override">👨‍👩‍👧 家长放行（算对）</button>
              </div>
            `
                : ''
            }
          </section>

          <section class="lb-card lb-river">
            ${
              this.history.length === 0
                ? `<div class="lb-river-empty">🌸 辩论社词林待放！命中 O-Level / STEM 考纲词双倍暴击并自动计入今日词量 ⚡</div>`
                : `
              <div class="lb-river-chips">
                ${this.history
                  .slice(0, 16)
                  .map(
                    (h) => `
                  <div class="lb-word-chip is-${h.tier}">
                    <span>${escapeHtml(h.playerAvatar)}</span>
                    <strong>${escapeHtml(h.displayWord)}</strong>
                    ${h.vocabItem ? `<span class="lb-chip-gloss">${escapeHtml(h.vocabItem.cn_gloss)}</span>` : ''}
                    <span class="lb-chip-pts">+${h.points}${h.tier === 'exam_crit' ? ' ⚡' : ''}</span>
                    ${
                      h.vocabItem
                        ? `<button type="button" class="lb-chip-play" data-lb-play-id="${escapeHtml(h.vocabItem.id)}" data-lb-play-word="${escapeHtml(h.vocabItem.headword)}" aria-label="播报英音">🔊</button>`
                        : ''
                    }
                  </div>
                `,
                  )
                  .join('')}
              </div>
            `
            }
          </section>

          <section class="lb-card lb-input-panel">
            ${
              this.activeHint
                ? `
              <div class="lb-hint-banner">
                💡 <strong>灵感锦囊</strong>（${escapeHtml(this.activeHint.tierLabel)}）：${escapeHtml(this.activeHint.cnGloss)} · 首字母 <strong>${escapeHtml(this.activeHint.firstLetter)}</strong> · 共 <strong>${this.activeHint.letterCount}</strong> 字母
              </div>
            `
                : ''
            }

            <div class="lb-typed-box ${isAiTurn ? 'is-disabled' : ''}" id="lb-typed-box"></div>

            <div class="lb-actions-row">
              <button type="button" class="btn btn-gold btn-sm" id="btn-lb-hint" ${isAiTurn || active.hintsLeft <= 0 || Boolean(this.activeHint) ? 'disabled' : ''}>
                💡 灵感提示 (${active.hintsLeft})
              </button>
              <button type="button" class="btn btn-sm" id="btn-lb-reroll" ${isAiTurn || active.hintsLeft <= 0 ? 'disabled' : ''}>
                🔄 换令 (${active.hintsLeft})
              </button>
              <button type="button" class="btn btn-sm" id="btn-lb-pass" ${isAiTurn ? 'disabled' : ''}>
                🏳️ 跳过 (-1❤)
              </button>
              <button type="button" class="btn btn-sm" id="btn-lb-kb-toggle">
                ${this.showSoftKeyboard ? '⌨ 收起键盘' : '⌨ 软键盘'}
              </button>
              <button type="button" class="btn btn-hero btn-sm" id="btn-lb-submit" ${isAiTurn ? 'disabled' : ''}>
                ✓ 出词 (Enter)
              </button>
            </div>
          </section>

          <section
            class="lb-soft-kb ${this.showSoftKeyboard && !isAiTurn ? '' : 'is-collapsed'}"
            id="lb-soft-kb"
            aria-label="防作弊内置 26 键英文字母键盘"
          >
            ${KEY_ROWS.map(
              (row, rIdx) => `
              <div class="lb-kb-row lb-kb-row--${rIdx}">
                ${row
                  .map((k) => {
                    if (k === 'BACKSPACE') {
                      return `<button type="button" class="lb-kb-key is-fn" data-lbkey="BACKSPACE" aria-label="退格">⌫</button>`;
                    }
                    if (k === 'SUBMIT') {
                      return `<button type="button" class="lb-kb-key is-submit" data-lbkey="SUBMIT">出词 ✓</button>`;
                    }
                    return `<button type="button" class="lb-kb-key" data-lbkey="${k}">${k}</button>`;
                  })
                  .join('')}
              </div>
            `,
            ).join('')}
          </section>
        </div>
      </div>
    `;

    this.bindTopBar();
    this.patchTypedBox();

    this.element.querySelector('#btn-lb-back-setup')?.addEventListener('click', () => {
      this.stopTimers();
      this.phase = 'setup';
      this.render();
    });
    this.element.querySelector('#btn-lb-hint')?.addEventListener('click', () => this.useHint());
    this.element.querySelector('#btn-lb-reroll')?.addEventListener('click', () => this.useReroll());
    this.element.querySelector('#btn-lb-pass')?.addEventListener('click', () => this.handleForfeit('pass'));
    this.element.querySelector('#btn-lb-submit')?.addEventListener('click', () => this.submitWord(this.typed));
    this.element.querySelector('#btn-lb-parent-override')?.addEventListener('click', () => this.applyParentOverride());
    this.element.querySelector('#btn-lb-kb-toggle')?.addEventListener('click', () => {
      this.showSoftKeyboard = !this.showSoftKeyboard;
      this.render();
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-play-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.deps.audio.unlock();
        void this.deps.audio.playWord(btn.dataset.lbPlayId || '', btn.dataset.lbPlayWord || '');
      });
    });
    this.element.querySelector('#lb-soft-kb')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-lbkey]');
      if (!btn || isAiTurn) return;
      const k = btn.dataset.lbkey || '';
      if (k === 'BACKSPACE') this.backspaceLetter();
      else if (k === 'SUBMIT') this.submitWord(this.typed);
      else this.appendLetter(k.toLowerCase());
    });
  }

  private renderSummary(): void {
    if (!this.fighters) return;
    const winner = this.winnerIdx !== null ? this.fighters[this.winnerIdx] : this.fighters[0];
    const examEntries = this.history.filter((h) => h.tier === 'exam_crit' && h.vocabItem);
    const rewards = this.summaryRewards;

    this.element.innerHTML = `
      <div class="lb-screen">
        <div class="lb-backdrop" aria-hidden="true">${renderSceneSvg('debate')}<div class="lb-scrim"></div></div>
        <div class="lb-content">
          ${this.renderTopBar()}

          <section class="lb-card lb-summary-hero">
            <div class="lb-token-kicker">🌸 辩论社 · 词林飞花令结算</div>
            <h1>🏆 ${escapeHtml(winner.name)} 夺得本局花魁！</h1>
            ${
              this.opponentMode === 'boss' && this.bossSpeech
                ? `<p class="lb-summary-quote">「${escapeHtml(CHARACTERS[this.bossId].nameCn)}」：${escapeHtml(this.bossSpeech)}</p>`
                : ''
            }
            <div class="lb-reward-strip">
              <span class="pill pill-emerald">📊 FSRS-5 正向强化 ${this.fsrsReinforcedCount} 词（新入库 ${this.newExamWordsCount} 词）</span>
              ${
                rewards?.bondXpGained && rewards.bossName
                  ? `<span class="pill pill-crimson">❤️ ${escapeHtml(rewards.bossName)} 羁绊 +${rewards.bondXpGained} XP</span>`
                  : ''
              }
              ${
                rewards?.coinsGained
                  ? `<span class="pill pill-gold">🪙 校园币 +${rewards.coinsGained}</span>`
                  : ''
              }
            </div>

            <div class="lb-standings">
              ${this.fighters
                .map((f, idx) => {
                  const isWin = idx === this.winnerIdx;
                  return `
                    <div class="lb-standing-row ${isWin ? 'is-win' : ''}">
                      <span>${isWin ? '🥇' : '🥈'} <strong>${escapeHtml(f.name)}</strong> ${this.renderHearts(f.hearts)}</span>
                      <span>出词 ${f.wordsPlayed} · ⚡考纲暴击 ${f.examCrits} · 最高连击 ${f.maxStreak}</span>
                      <strong class="lb-standing-pts">${f.score} 分</strong>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="lb-summary-actions">
              <button type="button" class="btn btn-hero" id="btn-lb-again">🔁 再来一局</button>
              <button type="button" class="btn btn-gold" id="btn-lb-reconfig">⚙️ 更换擂主 / 令牌</button>
              <button type="button" class="btn" id="btn-lb-return">返回校园主页</button>
            </div>
          </section>

          <section class="lb-card lb-review-panel">
            <h2>📚 本局词林考纲词复盘 (${examEntries.length} 词)</h2>
            <p class="lb-review-sub">点击小喇叭即可重听新加坡标准英音，趁热把对手和自己用出的高阶词记牢！</p>
            ${
              examEntries.length === 0
                ? `<div class="lb-river-empty">本局未命中 O-Level / STEM 考纲词，下局试试多甩出学科词与课纲大词触发暴击 ⚡</div>`
                : `
              <div class="lb-review-grid">
                ${examEntries
                  .map((h) => {
                    const it = h.vocabItem!;
                    return `
                      <article class="lb-review-item">
                        <div class="lb-review-top">
                          <div>
                            <strong>${escapeHtml(it.headword)}</strong>
                            <span class="lb-ipa">${escapeHtml(it.uk_ipa)}</span>
                            <span class="pill pill-sky">${escapeHtml(it.tier)}</span>
                          </div>
                          <button type="button" class="btn btn-sm" data-lb-rev-id="${escapeHtml(it.id)}" data-lb-rev-word="${escapeHtml(it.headword)}">🔊 英音</button>
                        </div>
                        <div class="lb-review-gloss">${escapeHtml(it.cn_gloss)} · <span class="lb-en-def">${escapeHtml(it.en_definition)}</span></div>
                        ${
                          it.collocations?.length
                            ? `<div class="lb-review-colloc">搭配：${it.collocations.slice(0, 3).map(escapeHtml).join(' / ')}</div>`
                            : ''
                        }
                        <div class="lb-review-meta">出词者：${escapeHtml(h.playerName)} · ${escapeHtml(h.tokenBadge)} · +${h.points} 分</div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>
            `
            }
          </section>
        </div>
      </div>
    `;

    this.bindTopBar();
    this.element.querySelector('#btn-lb-again')?.addEventListener('click', () => this.startMatch());
    this.element.querySelector('#btn-lb-reconfig')?.addEventListener('click', () => {
      this.phase = 'setup';
      this.render();
    });
    this.element.querySelector('#btn-lb-return')?.addEventListener('click', () => {
      this.deps.callbacks.onReturnHub();
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-lb-rev-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.deps.audio.unlock();
        void this.deps.audio.playWord(btn.dataset.lbRevId || '', btn.dataset.lbRevWord || '');
      });
    });
  }
}
