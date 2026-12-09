import { GAME_CONFIG } from '../config';
import type { AudioEngine } from '../engine/audio';
import { checkSpellingAttempt } from '../engine/bre-spelling';
import {
  buildDailyStatsSnapshot,
  recordDailyAudioWords,
  recordDailySessionFinished,
  recordDailyWordActivity,
  touchDailyActiveStreak,
} from '../engine/daily-stats';
import { DistractorEngine, recordConfusion, shuffle } from '../engine/distractor';
import {
  createInitialLearnerCard,
  getCardRetrievability,
  isCardDue,
  mapTelemetryToRating,
  reviewLearnerCard,
  toIsoDate,
} from '../engine/fsrs';
import {
  buildProgressiveSpellingMask,
  countRevealableLetters,
  gradeManualSpelling,
} from '../engine/spelling-diff';
import type { StorageService } from '../engine/storage';
import {
  evaluateNewBadges,
  type BadgeDef,
  type BadgeProgressSnapshot,
} from '../story/badges';
import {
  getSolvedCaseIds,
  getSolvedEnglishCaseIds,
  getSolvedStemCaseIds,
  STEM_STORY_EPISODES,
} from '../story/cases';
import { CHARACTER_LIST, getCharacterBondMilestone } from '../story/characters';
import type {
  CharacterId,
  DailyStatsSnapshot,
  DistractorIndex,
  FlashcardRating,
  FlashcardView,
  FsrsRatingNum,
  GamePrompt,
  LearnedWordSearchEntry,
  LearnerCard,
  MasteryStage,
  PersistedState,
  PromptFormat,
  ReviewBucket,
  ReviewFilter,
  ReviewFilteredResult,
  ReviewModeKind,
  ReviewOverview,
  ReviewQuizMode,
  ReviewQuizProgress,
  ReviewQuizResult,
  ReviewSessionSummary,
  ReviewSubject,
  ReviewSubjectStat,
  SessionLog,
  SpellingCardView,
  SpellingSubmitResult,
  UkUsVariantsData,
  VocabItem,
} from '../types';
import { type EpisodeController, isStemTier } from './episode-controller';
import { buildGamePrompt, choosePromptFormat } from './prompts';

export interface ReviewControllerDeps {
  /** Preferred: shares live PersistedState, bank & DistractorEngine with EpisodeController. */
  controller?: EpisodeController;
  /** Optional standalone getter when instantiating ReviewController without EpisodeController. */
  getState?: () => PersistedState;
  bank?: VocabItem[];
  distractorIndex?: DistractorIndex;
  ukUsVariants: UkUsVariantsData;
  storage: StorageService;
  audio: AudioEngine;
}

interface ReviewQueueSlot {
  wordId: string;
  isRetry: boolean;
}

interface FlashcardSessionState {
  queue: ReviewQueueSlot[];
  uniqueIds: Set<string>;
  clearedIds: Set<string>;
  missedIds: Set<string>;
  flipped: boolean;
  cardShownAtMs: number;
  startedAtMs: number;
  startedIso: string;
  totalAttempts: number;
  requeuedCount: number;
  isWarmupPreview: boolean;
  subject: ReviewSubject;
}

interface SpellingSessionState {
  queue: ReviewQueueSlot[];
  uniqueIds: Set<string>;
  clearedIds: Set<string>;
  missedIds: Set<string>;
  blindAudioOnly: boolean;
  hintRevealCount: number;
  usedHint: boolean;
  awaitingContinue: boolean;
  lastGrade: SpellingCardView['lastGrade'];
  cardShownAtMs: number;
  startedAtMs: number;
  startedIso: string;
  totalAttempts: number;
  requeuedCount: number;
  isWarmupPreview: boolean;
  subject: ReviewSubject;
}

interface QuizSessionState {
  quizMode: ReviewQuizMode;
  queue: ReviewQueueSlot[];
  uniqueIds: Set<string>;
  clearedIds: Set<string>;
  missedIds: Set<string>;
  currentPrompt: GamePrompt | null;
  promptShownAtMs: number;
  awaitingContinue: boolean;
  formatCursor: number;
  startedAtMs: number;
  startedIso: string;
  totalAttempts: number;
  correctCount: number;
  requeuedCount: number;
  isWarmupPreview: boolean;
  subject: ReviewSubject;
}

function matchesReviewSubject(item: VocabItem, subject: ReviewSubject): boolean {
  switch (subject) {
    case 'all':
      return true;
    case 'english':
      return !isStemTier(item.tier);
    case 'math':
      return item.tier === 'STEM_Math';
    case 'physics':
      return item.tier === 'STEM_Physics';
    case 'chem':
      return item.tier === 'STEM_Chem';
    case 'lab':
      return item.tier === 'STEM_Lab';
  }
}

function isCardLearned(card: LearnerCard | undefined): card is LearnerCard {
  return Boolean(card && (card.reviewCount > 0 || card.status !== 'new'));
}

function isCardMastered(card: LearnerCard | undefined): boolean {
  return Boolean(card && (card.status === 'exam_locked' || card.status === 'assumed_known'));
}

function isCardTouchedToday(card: LearnerCard, todayIso: string): boolean {
  if (card.firstSeenDate === todayIso) return true;
  if (card.lastReviewedAt && card.lastReviewedAt.slice(0, 10) === todayIso) return true;
  return false;
}

function pickRequeueOffset(remainingAfterCurrent: number): number {
  if (remainingAfterCurrent <= 0) return 0;
  const minOff = GAME_CONFIG.review.requeueMinOffset;
  const maxOff = GAME_CONFIG.review.requeueMaxOffset;
  const desired = minOff + Math.floor(Math.random() * (maxOff - minOff + 1));
  return Math.min(remainingAfterCurrent, Math.max(1, desired));
}

function makeEmptySubjectStat(): ReviewSubjectStat {
  return { learned: 0, locked: 0, due: 0, missed: 0, today: 0, total: 0 };
}

/**
 * Library Review Center Controller (图书馆复习中心) for 《狮城转学生》 v2.2.
 *
 * Powers 5 zero-pressure learned-word review modes synchronized directly with FSRS-5,
 * Campus Coins, Partner Bond XP, and all 16 collectible Singapore badges:
 *   1. Active Recall Flashcards (闪卡主动回忆)
 *   2. Full Manual Spelling Dictation with LCS Character Diff (全拼听写/默写)
 *   3. No-Story Focused Quiz (无剧情专项速刷)
 *   4. UK Audio Immersion Auto-Player Playlist (英音磨耳朵连播)
 *   5. Searchable Learned Word Notebook (检索词汇库)
 */
export class ReviewController {
  private readonly controller?: EpisodeController;
  private readonly getStateFn: () => PersistedState;
  readonly bank: VocabItem[];
  readonly bankById = new Map<string, VocabItem>();
  readonly distractors: DistractorEngine;
  private readonly ukUsVariants: UkUsVariantsData;
  private readonly storage: StorageService;
  private readonly audio: AudioEngine;

  private activeMode: ReviewModeKind | null = null;
  private flashcardSession: FlashcardSessionState | null = null;
  private spellingSession: SpellingSessionState | null = null;
  private quizSession: QuizSessionState | null = null;

  constructor(deps: ReviewControllerDeps) {
    this.controller = deps.controller;
    if (deps.getState) {
      this.getStateFn = deps.getState;
    } else if (deps.controller) {
      const ctrl = deps.controller;
      this.getStateFn = () => ctrl.getPersistedState();
    } else {
      throw new Error('ReviewController requires either `controller` or `getState`.');
    }

    this.bank = deps.bank ?? deps.controller?.bank ?? [];
    for (const item of this.bank) {
      this.bankById.set(item.id, item);
    }

    if (deps.controller) {
      this.distractors = deps.controller.distractors;
    } else if (deps.distractorIndex) {
      this.distractors = new DistractorEngine({
        bankById: this.bankById,
        bankList: this.bank,
        index: deps.distractorIndex,
      });
    } else {
      this.distractors = new DistractorEngine({
        bankById: this.bankById,
        bankList: this.bank,
        index: { version: 1, byPos: {}, byCategory: {}, byTier: {} },
      });
    }

    this.ukUsVariants = deps.ukUsVariants;
    this.storage = deps.storage;
    this.audio = deps.audio;
  }

  private getState(): PersistedState {
    return this.getStateFn();
  }

  private getOrCreateCard(wordId: string, now: Date = new Date()): LearnerCard {
    const state = this.getState();
    let card = state.cards[wordId];
    if (!card) {
      card = createInitialLearnerCard(wordId, now);
      state.cards[wordId] = card;
    }
    return card;
  }

  getActiveMode(): ReviewModeKind | null {
    return this.activeMode;
  }

  getUkUsVariants(): UkUsVariantsData {
    return this.ukUsVariants;
  }

  getDailyStatsSnapshot(now: Date = new Date()): DailyStatsSnapshot {
    if (this.controller) {
      return this.controller.getDailyStatsSnapshot(now);
    }
    return buildDailyStatsSnapshot(this.getState(), this.bankById, now);
  }

  cancelActiveSession(): void {
    this.activeMode = null;
    this.flashcardSession = null;
    this.spellingSession = null;
    this.quizSession = null;
    this.audio.stopSpeech();
  }

  // ---------- Overview & Strictly Learned-Word Filtering ----------

  getReviewOverview(now: Date = new Date()): ReviewOverview {
    const state = this.getState();
    const today = toIsoDate(now);

    const bySubject: Record<ReviewSubject, ReviewSubjectStat> = {
      all: makeEmptySubjectStat(),
      english: makeEmptySubjectStat(),
      math: makeEmptySubjectStat(),
      physics: makeEmptySubjectStat(),
      chem: makeEmptySubjectStat(),
      lab: makeEmptySubjectStat(),
    };

    let totalLearned = 0;
    let todayLearnedCount = 0;
    let dueNowCount = 0;
    let missedOrLeechCount = 0;
    let examLockedCount = 0;

    for (const item of this.bank) {
      const subj: ReviewSubject = !isStemTier(item.tier)
        ? 'english'
        : item.tier === 'STEM_Math'
          ? 'math'
          : item.tier === 'STEM_Physics'
            ? 'physics'
            : item.tier === 'STEM_Chem'
              ? 'chem'
              : 'lab';

      bySubject.all.total += 1;
      bySubject[subj].total += 1;

      const card = state.cards[item.id];
      if (!isCardLearned(card)) continue;

      totalLearned += 1;
      bySubject.all.learned += 1;
      bySubject[subj].learned += 1;

      const mastered = isCardMastered(card);
      const due = isCardDue(card, now);
      const missed = card.isLeech || card.fsrs.lapses > 0;
      const touchedToday = isCardTouchedToday(card, today);

      if (mastered) {
        examLockedCount += 1;
        bySubject.all.locked += 1;
        bySubject[subj].locked += 1;
      }
      if (due) {
        dueNowCount += 1;
        bySubject.all.due += 1;
        bySubject[subj].due += 1;
      }
      if (missed) {
        missedOrLeechCount += 1;
        bySubject.all.missed += 1;
        bySubject[subj].missed += 1;
      }
      if (touchedToday) {
        todayLearnedCount += 1;
        bySubject.all.today += 1;
        bySubject[subj].today += 1;
      }
    }

    return {
      totalLearned,
      todayLearnedCount,
      dueNowCount,
      missedOrLeechCount,
      examLockedCount,
      learningCount: Math.max(0, totalLearned - examLockedCount),
      reviewSessionsCompleted: state.story.reviewSessionsCompleted ?? 0,
      spellingCorrectTotal: state.story.spellingCorrectTotal ?? 0,
      bySubject,
    };
  }

  private buildWarmupPreviewSeeds(subject: ReviewSubject, count: number): VocabItem[] {
    const target = Math.max(1, Math.min(count, GAME_CONFIG.review.warmupPreviewCount));
    const subjectItems = this.bank.filter((it) => matchesReviewSubject(it, subject));
    if (subjectItems.length === 0) return [];

    if (subject === 'all') {
      const englishPool = subjectItems.filter((it) => !isStemTier(it.tier));
      const stemPool = subjectItems.filter((it) => isStemTier(it.tier));
      const p0English = englishPool.filter((it) => it.tier === 'P0' || it.tier === 'Bridge');
      const engPick = (p0English.length >= 6 ? p0English : englishPool).slice(0, Math.min(6, target));
      const stemNeeded = Math.max(0, target - engPick.length);
      // Pick across STEM subjects evenly
      const stemBuckets: VocabItem[][] = [
        stemPool.filter((it) => it.tier === 'STEM_Physics'),
        stemPool.filter((it) => it.tier === 'STEM_Chem'),
        stemPool.filter((it) => it.tier === 'STEM_Math'),
        stemPool.filter((it) => it.tier === 'STEM_Lab'),
      ];
      const stemPick: VocabItem[] = [];
      let round = 0;
      while (stemPick.length < stemNeeded && round < 10) {
        let added = false;
        for (const b of stemBuckets) {
          if (stemPick.length >= stemNeeded) break;
          if (b[round]) {
            stemPick.push(b[round]);
            added = true;
          }
        }
        if (!added) break;
        round += 1;
      }
      const combined = [...engPick, ...stemPick];
      if (combined.length < target) {
        const seen = new Set(combined.map((x) => x.id));
        for (const it of subjectItems) {
          if (combined.length >= target) break;
          if (!seen.has(it.id)) {
            combined.push(it);
            seen.add(it.id);
          }
        }
      }
      return combined;
    }

    return subjectItems.slice(0, target);
  }

  getFilteredItems(filter: ReviewFilter, now: Date = new Date()): ReviewFilteredResult {
    const state = this.getState();
    const today = toIsoDate(now);
    const subject = filter.subject ?? 'all';
    const bucket: ReviewBucket = filter.bucket ?? 'due';

    const matched: Array<{
      item: VocabItem;
      card: LearnerCard;
      r: number;
      lastReviewMs: number;
    }> = [];

    for (const item of this.bank) {
      if (!matchesReviewSubject(item, subject)) continue;
      const card = state.cards[item.id];
      if (!isCardLearned(card)) continue;

      let include = false;
      if (bucket === 'all_learned') {
        include = true;
      } else if (bucket === 'today') {
        include = isCardTouchedToday(card, today);
      } else if (bucket === 'due') {
        include = isCardDue(card, now);
      } else if (bucket === 'missed') {
        include = card.isLeech || card.fsrs.lapses > 0;
      } else if (bucket === 'locked') {
        include = isCardMastered(card);
      }

      if (!include) continue;
      matched.push({
        item,
        card,
        r: getCardRetrievability(card, state.profile, now),
        lastReviewMs: card.lastReviewedAt ? new Date(card.lastReviewedAt).getTime() : 0,
      });
    }

    if (matched.length === 0 && filter.allowWarmupPreview) {
      const seeds = this.buildWarmupPreviewSeeds(
        subject,
        filter.limit ?? GAME_CONFIG.review.warmupPreviewCount,
      );
      const out = filter.shuffle ? shuffle(seeds) : seeds;
      return {
        items: filter.limit ? out.slice(0, filter.limit) : out,
        totalMatched: 0,
        isWarmupPreview: true,
      };
    }

    // Priority sorting tailored to each review bucket
    if (bucket === 'due' || bucket === 'all_learned') {
      matched.sort((a, b) => a.r - b.r || b.card.fsrs.lapses - a.card.fsrs.lapses);
    } else if (bucket === 'today') {
      matched.sort((a, b) => b.lastReviewMs - a.lastReviewMs);
    } else if (bucket === 'missed') {
      matched.sort(
        (a, b) =>
          (b.card.isLeech ? 1 : 0) - (a.card.isLeech ? 1 : 0) ||
          b.card.fsrs.lapses - a.card.fsrs.lapses ||
          b.lastReviewMs - a.lastReviewMs,
      );
    } else if (bucket === 'locked') {
      matched.sort((a, b) => b.card.fsrs.stability - a.card.fsrs.stability || b.lastReviewMs - a.lastReviewMs);
    }

    let items = matched.map((m) => m.item);
    const totalMatched = items.length;
    if (filter.shuffle) {
      items = shuffle(items);
    }
    if (typeof filter.limit === 'number' && filter.limit > 0) {
      items = items.slice(0, filter.limit);
    }

    return { items, totalMatched, isWarmupPreview: false };
  }

  // ---------- Shared Badge Snapshot & Session Finalizer ----------

  private buildBadgeSnapshot(): BadgeProgressSnapshot {
    if (this.controller) {
      return this.controller.buildBadgeProgressSnapshot();
    }
    const state = this.getState();
    let bridgeMasteredCount = 0;
    let ukMasteredCount = 0;
    let masteredCount = 0;
    for (const item of this.bank) {
      const card = state.cards[item.id];
      const isMastered = Boolean(
        card &&
          (card.status === 'exam_locked' ||
            card.status === 'assumed_known' ||
            (card.stage >= 2 && card.fsrs.stability >= 3)),
      );
      if (!isMastered) continue;
      masteredCount += 1;
      if (item.tier === 'Bridge') bridgeMasteredCount += 1;
      if (item.category === 'uk_convention' || Boolean(item.uk_spelling_note)) {
        ukMasteredCount += 1;
      }
    }

    let maxBondLevel = 1;
    for (const ch of CHARACTER_LIST) {
      const lvl = getCharacterBondMilestone(ch.id, state.story.bondXp[ch.id] ?? 0).level;
      if (lvl > maxBondLevel) maxBondLevel = lvl;
    }

    const solvedAllIds = getSolvedCaseIds(state.story.completedEpisodeIds);
    const solvedEnglishIds = getSolvedEnglishCaseIds(state.story.completedEpisodeIds);
    const solvedStemIds = getSolvedStemCaseIds(state.story.completedEpisodeIds);
    const stemStoryIdSet = new Set(STEM_STORY_EPISODES.map((ep) => ep.id));
    const completedStemStoryCount = state.story.completedEpisodeIds.filter((id) =>
      stemStoryIdSet.has(id),
    ).length;

    return {
      episodesCompleted:
        state.story.completedEpisodeIds.length + state.story.endlessCompletedCount,
      casesSolved: solvedEnglishIds.length,
      solvedCaseIds: solvedAllIds,
      totalObjections: state.story.totalObjections,
      perfectEpisodes: state.story.perfectEpisodes,
      bestCombo: state.story.bestCombo,
      cluesCleared: state.story.totalCluesCleared,
      bridgeMasteredCount,
      ukMasteredCount,
      maxBondLevel,
      masteredCount,
      stemEpisodesCompleted: Math.max(
        completedStemStoryCount,
        state.story.stemEpisodesCompleted ?? 0,
      ),
      stemCasesSolved: solvedStemIds.length,
      reviewSessionsCompleted: state.story.reviewSessionsCompleted ?? 0,
      spellingCorrectTotal: state.story.spellingCorrectTotal ?? 0,
    };
  }

  private pickReviewPartner(subject: ReviewSubject): CharacterId {
    if (subject === 'math' || subject === 'physics') return 'weilin';
    if (subject === 'chem' || subject === 'lab') return 'aisha';
    return 'aisha';
  }

  private finalizeReviewSession(params: {
    mode: ReviewModeKind;
    subject: ReviewSubject;
    isWarmupPreview: boolean;
    totalUniqueWords: number;
    totalAttempts: number;
    cleanFirstTryCount: number;
    requeuedCount: number;
    startedAtMs: number;
    startedIso: string;
  }): ReviewSessionSummary {
    const state = this.getState();
    const endedNow = new Date();
    const durationMs = Math.max(1000, Math.round(performance.now() - params.startedAtMs));
    const accuracy =
      params.totalAttempts > 0
        ? Number(
            Math.min(
              1,
              Math.max(0, (params.totalAttempts - params.requeuedCount) / params.totalAttempts),
            ).toFixed(3),
          )
        : 1;

    state.story.reviewSessionsCompleted = (state.story.reviewSessionsCompleted ?? 0) + 1;

    const partnerId = this.pickReviewPartner(params.subject);
    const prevXp = state.story.bondXp[partnerId] ?? 0;
    const bondLevelBefore = getCharacterBondMilestone(partnerId, prevXp).level;
    const bondXpGained = GAME_CONFIG.review.bondXpPerSession;
    const nextXp = prevXp + bondXpGained;
    state.story.bondXp[partnerId] = nextXp;
    const bondLevelAfter = getCharacterBondMilestone(partnerId, nextXp).level;
    const bondLeveledUp = bondLevelAfter > bondLevelBefore;
    if (bondLeveledUp) {
      this.audio.playSfx('bond_up', bondLevelAfter);
    }

    const badgeSnap = this.buildBadgeSnapshot();
    const newlyUnlockedBadges: BadgeDef[] = evaluateNewBadges(
      badgeSnap,
      state.story.unlockedBadges,
    );
    let badgeCoins = 0;
    for (const b of newlyUnlockedBadges) {
      state.story.unlockedBadges.push(b.id);
      badgeCoins += b.rewardCoins;
    }

    const rawBaseCoins = params.totalUniqueWords * GAME_CONFIG.review.coinsPerCard;
    const baseCoins = Math.min(
      GAME_CONFIG.review.maxSessionCoins,
      Math.max(GAME_CONFIG.review.minSessionCoins, rawBaseCoins),
    );
    const coinsEarned = baseCoins + badgeCoins;
    state.story.campusCoins += coinsEarned;

    // Update daily streak, daily study log & session log
    const today = toIsoDate(endedNow);
    touchDailyActiveStreak(state.profile, today);
    recordDailySessionFinished(state, durationMs, endedNow);
    state.profile.totalRetrievals += params.totalAttempts;

    const minutes = Math.max(0.1, durationMs / 60_000);
    const log: SessionLog = {
      id: `rev_${params.mode}_${endedNow.getTime()}_${Math.floor(Math.random() * 1000)}`,
      caseId: 'review-center',
      episodeId: `review-${params.mode}`,
      startedAt: params.startedIso,
      endedAt: endedNow.toISOString(),
      durationMs,
      retrievals: params.totalAttempts,
      correct: Math.max(0, params.totalAttempts - params.requeuedCount),
      arpm: Number((params.totalAttempts / minutes).toFixed(1)),
      score: params.totalUniqueWords * 120,
      maxCombo: params.cleanFirstTryCount,
      bossCleared: true,
      wordsMastered: 0,
      leechesTriggered: 0,
    };
    state.sessions.push(log);

    this.activeMode = null;
    this.flashcardSession = null;
    this.spellingSession = null;
    this.quizSession = null;

    this.audio.playSfx('case_solved', 4);
    void this.storage.saveState(state);

    return {
      mode: params.mode,
      isWarmupPreview: params.isWarmupPreview,
      totalUniqueWords: params.totalUniqueWords,
      totalAttempts: params.totalAttempts,
      cleanFirstTryCount: params.cleanFirstTryCount,
      requeuedCount: params.requeuedCount,
      accuracy,
      durationMs,
      coinsEarned,
      partnerId,
      bondXpGained,
      bondLevelBefore,
      bondLevelAfter,
      bondLeveledUp,
      newlyUnlockedBadges,
      reviewSessionsCompleted: state.story.reviewSessionsCompleted,
      spellingCorrectTotal: state.story.spellingCorrectTotal ?? 0,
    };
  }

  // ---------- Mode 1: Active Recall Flashcards ----------

  startFlashcardSession(filter: ReviewFilter, now: Date = new Date()): FlashcardView | null {
    const res = this.getFilteredItems(filter, now);
    if (res.items.length === 0) return null;

    this.cancelActiveSession();
    this.activeMode = 'flashcards';
    const queue: ReviewQueueSlot[] = res.items.map((it) => ({ wordId: it.id, isRetry: false }));
    this.flashcardSession = {
      queue,
      uniqueIds: new Set(res.items.map((it) => it.id)),
      clearedIds: new Set<string>(),
      missedIds: new Set<string>(),
      flipped: false,
      cardShownAtMs: performance.now(),
      startedAtMs: performance.now(),
      startedIso: now.toISOString(),
      totalAttempts: 0,
      requeuedCount: 0,
      isWarmupPreview: res.isWarmupPreview,
      subject: filter.subject ?? 'all',
    };

    void this.audio.preloadWords(res.items.map((it) => it.id));
    return this.getCurrentFlashcard();
  }

  getCurrentFlashcard(): FlashcardView | null {
    const s = this.flashcardSession;
    if (!s || s.queue.length === 0) return null;
    const slot = s.queue[0];
    const item = this.bankById.get(slot.wordId);
    if (!item) return null;
    const card = this.getOrCreateCard(item.id);
    return {
      item,
      card,
      index: s.clearedIds.size + 1,
      totalRemaining: s.queue.length,
      completedCount: s.clearedIds.size,
      totalUnique: s.uniqueIds.size,
      flipped: s.flipped,
      isRetry: slot.isRetry,
      isWarmupPreview: s.isWarmupPreview,
    };
  }

  flipFlashcard(): FlashcardView | null {
    const s = this.flashcardSession;
    if (!s || s.queue.length === 0) return null;
    s.flipped = !s.flipped;
    const slot = s.queue[0];
    const item = this.bankById.get(slot.wordId);
    if (s.flipped && item) {
      void this.audio.playWord(item.id, item.headword);
    }
    return this.getCurrentFlashcard();
  }

  rateFlashcard(
    rating: FlashcardRating,
    opts?: { rtMs?: number },
  ): {
    nextCard: FlashcardView | null;
    summary?: ReviewSessionSummary;
    requeued: boolean;
    fsrsRating: FsrsRatingNum;
  } {
    const s = this.flashcardSession;
    if (!s || s.queue.length === 0) {
      throw new Error('No active flashcard to rate.');
    }
    const slot = s.queue.shift()!;
    const item = this.bankById.get(slot.wordId);
    if (!item) {
      throw new Error(`Missing vocab item "${slot.wordId}" in flashcard session.`);
    }

    const now = new Date();
    const state = this.getState();
    const rtMs = Math.max(200, Math.round(opts?.rtMs ?? performance.now() - s.cardShownAtMs));
    s.totalAttempts += 1;

    let fsrsRating: FsrsRatingNum;
    let requeued = false;
    if (rating === 'forgot') {
      fsrsRating = 1;
      requeued = true;
      s.missedIds.add(item.id);
      s.requeuedCount += 1;
      const insertAt = pickRequeueOffset(s.queue.length);
      s.queue.splice(insertAt, 0, { wordId: item.id, isRetry: true });
      this.audio.playSfx('miss_shock', 1);
    } else if (rating === 'fuzzy') {
      fsrsRating = 2;
      s.clearedIds.add(item.id);
      this.audio.playSfx('clue_lock', 2);
    } else {
      fsrsRating =
        !slot.isRetry && rtMs < GAME_CONFIG.implicitGrading.untimedEasyMaxMs ? 4 : 3;
      s.clearedIds.add(item.id);
      this.audio.playSfx(fsrsRating === 4 ? 'crit' : 'clue_lock', 4);
    }

    const card = this.getOrCreateCard(item.id, now);
    const wasFresh = card.reviewCount === 0;
    const reviewed = reviewLearnerCard(card, {
      profile: state.profile,
      rating: fsrsRating,
      rtMs,
      format: card.stage >= 2 ? '2A_cloze' : '1A_recog',
      now,
    });
    state.cards[item.id] = reviewed.card;
    recordDailyWordActivity(state, {
      wordId: item.id,
      isNew: wasFresh,
      correct: rating !== 'forgot',
      isSpellingPass: false,
      examLockedNow: reviewed.examLockedNow,
      now,
    });
    void this.storage.saveState(state);

    if (s.queue.length === 0) {
      const cleanFirstTryCount = Math.max(0, s.uniqueIds.size - s.missedIds.size);
      const summary = this.finalizeReviewSession({
        mode: 'flashcards',
        subject: s.subject,
        isWarmupPreview: s.isWarmupPreview,
        totalUniqueWords: s.uniqueIds.size,
        totalAttempts: s.totalAttempts,
        cleanFirstTryCount,
        requeuedCount: s.requeuedCount,
        startedAtMs: s.startedAtMs,
        startedIso: s.startedIso,
      });
      return { nextCard: null, summary, requeued, fsrsRating };
    }

    s.flipped = false;
    s.cardShownAtMs = performance.now();
    return { nextCard: this.getCurrentFlashcard(), requeued, fsrsRating };
  }

  // ---------- Mode 2: Full Manual Spelling Dictation ----------

  startSpellingSession(
    filter: ReviewFilter,
    opts?: { blindAudioOnly?: boolean },
    now: Date = new Date(),
  ): SpellingCardView | null {
    const res = this.getFilteredItems(filter, now);
    if (res.items.length === 0) return null;

    this.cancelActiveSession();
    this.activeMode = 'spelling';
    const queue: ReviewQueueSlot[] = res.items.map((it) => ({ wordId: it.id, isRetry: false }));
    this.spellingSession = {
      queue,
      uniqueIds: new Set(res.items.map((it) => it.id)),
      clearedIds: new Set<string>(),
      missedIds: new Set<string>(),
      blindAudioOnly: Boolean(opts?.blindAudioOnly),
      hintRevealCount: 0,
      usedHint: false,
      awaitingContinue: false,
      lastGrade: null,
      cardShownAtMs: performance.now(),
      startedAtMs: performance.now(),
      startedIso: now.toISOString(),
      totalAttempts: 0,
      requeuedCount: 0,
      isWarmupPreview: res.isWarmupPreview,
      subject: filter.subject ?? 'all',
    };

    void this.audio.preloadWords(res.items.map((it) => it.id));
    return this.getCurrentSpellingCard();
  }

  getCurrentSpellingCard(): SpellingCardView | null {
    const s = this.spellingSession;
    if (!s || s.queue.length === 0) return null;
    const slot = s.queue[0];
    const item = this.bankById.get(slot.wordId);
    if (!item) return null;
    const card = this.getOrCreateCard(item.id);
    const maxHintLetters = countRevealableLetters(item.headword);
    return {
      item,
      card,
      index: s.clearedIds.size + 1,
      totalRemaining: s.queue.length,
      completedCount: s.clearedIds.size,
      totalUnique: s.uniqueIds.size,
      blindAudioOnly: s.blindAudioOnly,
      hintRevealCount: s.hintRevealCount,
      hintMask: buildProgressiveSpellingMask(item.headword, s.hintRevealCount),
      maxHintLetters,
      usedHint: s.usedHint,
      isRetry: slot.isRetry,
      isWarmupPreview: s.isWarmupPreview,
      awaitingContinue: s.awaitingContinue,
      lastGrade: s.lastGrade,
    };
  }

  setSpellingBlindAudio(enabled: boolean): SpellingCardView | null {
    const s = this.spellingSession;
    if (!s) return null;
    s.blindAudioOnly = Boolean(enabled);
    return this.getCurrentSpellingCard();
  }

  requestSpellingHint(): SpellingCardView | null {
    const s = this.spellingSession;
    if (!s || s.queue.length === 0 || s.awaitingContinue) return this.getCurrentSpellingCard();
    const item = this.bankById.get(s.queue[0].wordId);
    if (!item) return null;
    const maxLetters = countRevealableLetters(item.headword);
    if (s.hintRevealCount < maxLetters) {
      s.hintRevealCount += 1;
      s.usedHint = true;
    }
    return this.getCurrentSpellingCard();
  }

  submitManualSpelling(rawText: string, opts?: { rtMs?: number }): SpellingSubmitResult {
    const s = this.spellingSession;
    if (!s || s.queue.length === 0) {
      throw new Error('No active spelling card to grade.');
    }
    if (s.awaitingContinue && s.lastGrade) {
      return {
        grade: s.lastGrade,
        requeued: !s.lastGrade.correct,
        fsrsRating: s.lastGrade.correct ? 3 : 1,
        usedHint: s.usedHint,
        spellingCorrectTotal: this.getState().story.spellingCorrectTotal ?? 0,
        card: this.getCurrentSpellingCard()!,
      };
    }

    const slot = s.queue[0];
    const item = this.bankById.get(slot.wordId);
    if (!item) {
      throw new Error(`Missing vocab item "${slot.wordId}" in spelling session.`);
    }

    const now = new Date();
    const state = this.getState();
    const rtMs = Math.max(250, Math.round(opts?.rtMs ?? performance.now() - s.cardShownAtMs));
    const grade = gradeManualSpelling(rawText, item, this.ukUsVariants);

    s.totalAttempts += 1;
    s.lastGrade = grade;
    s.awaitingContinue = true;

    const fsrsRating = mapTelemetryToRating({
      correct: grade.correct,
      rtMs,
      timeBudgetMs: GAME_CONFIG.promptBudgetsMs['3A_typing'],
      usedHint: s.usedHint,
      recoveredFromMissInRun: slot.isRetry,
      softUsSpelling: Boolean(grade.softUsWarning),
    });

    const card = this.getOrCreateCard(item.id, now);
    const wasFresh = card.reviewCount === 0;
    const reviewed = reviewLearnerCard(card, {
      profile: state.profile,
      rating: fsrsRating,
      rtMs,
      format: '3A_typing',
      now,
    });
    state.cards[item.id] = reviewed.card;
    recordDailyWordActivity(state, {
      wordId: item.id,
      isNew: wasFresh,
      correct: grade.correct,
      isSpellingPass: grade.correct,
      examLockedNow: reviewed.examLockedNow,
      now,
    });

    let requeued = false;
    if (grade.correct) {
      if (!s.usedHint) {
        state.story.spellingCorrectTotal = (state.story.spellingCorrectTotal ?? 0) + 1;
      }
      this.audio.playSfx(grade.exactMatch && !s.usedHint ? 'take_that' : 'clue_lock', 4);
    } else {
      requeued = true;
      s.missedIds.add(item.id);
      s.requeuedCount += 1;
      this.audio.playSfx('miss_shock', 1);
    }

    // Always play crisp British pronunciation after submitting so learner hears the target word!
    void this.audio.playWord(item.id, item.headword);
    void this.storage.saveState(state);

    return {
      grade,
      requeued,
      fsrsRating,
      usedHint: s.usedHint,
      spellingCorrectTotal: state.story.spellingCorrectTotal ?? 0,
      card: this.getCurrentSpellingCard()!,
    };
  }

  advanceSpellingCard(): { nextCard: SpellingCardView | null; summary?: ReviewSessionSummary } {
    const s = this.spellingSession;
    if (!s || s.queue.length === 0) return { nextCard: null };

    const slot = s.queue.shift()!;
    const passed = Boolean(s.lastGrade?.correct);
    if (passed) {
      s.clearedIds.add(slot.wordId);
    } else {
      const insertAt = pickRequeueOffset(s.queue.length);
      s.queue.splice(insertAt, 0, { wordId: slot.wordId, isRetry: true });
    }

    s.hintRevealCount = 0;
    s.usedHint = false;
    s.awaitingContinue = false;
    s.lastGrade = null;

    if (s.queue.length === 0) {
      const cleanFirstTryCount = Math.max(0, s.uniqueIds.size - s.missedIds.size);
      const summary = this.finalizeReviewSession({
        mode: 'spelling',
        subject: s.subject,
        isWarmupPreview: s.isWarmupPreview,
        totalUniqueWords: s.uniqueIds.size,
        totalAttempts: s.totalAttempts,
        cleanFirstTryCount,
        requeuedCount: s.requeuedCount,
        startedAtMs: s.startedAtMs,
        startedIso: s.startedIso,
      });
      return { nextCard: null, summary };
    }

    s.cardShownAtMs = performance.now();
    return { nextCard: this.getCurrentSpellingCard() };
  }

  // ---------- Mode 3: No-Story Focused Quiz ----------

  private chooseReviewQuizFormat(
    item: VocabItem,
    card: LearnerCard,
    quizMode: ReviewQuizMode,
    cursor: number,
  ): { stage: MasteryStage; format: PromptFormat } {
    const muted = this.getState().profile.muted;
    if (quizMode === 'listening') {
      return { stage: 1, format: muted ? '1A_recog' : '1B_audio' };
    }
    if (quizMode === 'cloze_iyow') {
      const order: PromptFormat[] = ['2A_cloze', '2B_iyow', '2C_collocation'];
      const picked = order[cursor % order.length];
      return { stage: 2, format: picked };
    }
    if (quizMode === 'spelling_trap') {
      const hasRichConf = item.confusable_distractors.length >= 3;
      const format: PromptFormat =
        cursor % 2 === 0 && hasRichConf ? '3B_nuance' : '3A_typing';
      return { stage: 3, format };
    }
    const stage: MasteryStage = card.stage >= 2 ? card.stage : cursor % 3 === 0 ? 1 : 2;
    const format = choosePromptFormat(item, stage, {
      muted,
      preferAudio: stage === 1 && cursor % 2 === 1,
      clearedStage2: card.stage2FormatsCleared,
    });
    const resolvedStage: MasteryStage = format.startsWith('1')
      ? 1
      : format.startsWith('2')
        ? 2
        : 3;
    return { stage: resolvedStage, format };
  }

  private buildNextQuizPrompt(): GamePrompt | null {
    const s = this.quizSession;
    if (!s || s.queue.length === 0) return null;
    const slot = s.queue[0];
    const item = this.bankById.get(slot.wordId);
    if (!item) return null;

    const state = this.getState();
    const card = this.getOrCreateCard(item.id);
    const { stage, format } = this.chooseReviewQuizFormat(item, card, s.quizMode, s.formatCursor);
    s.formatCursor += 1;

    const prompt = buildGamePrompt({
      item,
      card,
      stage,
      format,
      phase: stage === 1 ? 'investigation_scan' : stage === 2 ? 'cross_examination' : 'boss_rebuttal',
      distractors: this.distractors,
      muted: state.profile.muted,
      showCnGlossInStage2: state.profile.showCnGlossInStage2,
      activeSkill: null,
      isSuspicionRetry: slot.isRetry,
      suspicionStep: slot.isRetry ? 2 : undefined,
    });

    s.currentPrompt = prompt;
    s.promptShownAtMs = performance.now();
    s.awaitingContinue = false;
    return prompt;
  }

  startQuizSession(
    filter: ReviewFilter,
    quizMode: ReviewQuizMode = 'mixed',
    now: Date = new Date(),
  ): GamePrompt | null {
    const res = this.getFilteredItems(filter, now);
    if (res.items.length === 0) return null;

    this.cancelActiveSession();
    this.activeMode = 'quiz';
    const queue: ReviewQueueSlot[] = res.items.map((it) => ({ wordId: it.id, isRetry: false }));
    this.quizSession = {
      quizMode,
      queue,
      uniqueIds: new Set(res.items.map((it) => it.id)),
      clearedIds: new Set<string>(),
      missedIds: new Set<string>(),
      currentPrompt: null,
      promptShownAtMs: performance.now(),
      awaitingContinue: false,
      formatCursor: 0,
      startedAtMs: performance.now(),
      startedIso: now.toISOString(),
      totalAttempts: 0,
      correctCount: 0,
      requeuedCount: 0,
      isWarmupPreview: res.isWarmupPreview,
      subject: filter.subject ?? 'all',
    };

    void this.audio.preloadWords(res.items.map((it) => it.id));
    return this.buildNextQuizPrompt();
  }

  getCurrentQuizPrompt(): GamePrompt | null {
    return this.quizSession?.currentPrompt ?? null;
  }

  getQuizProgress(): ReviewQuizProgress | null {
    const s = this.quizSession;
    if (!s) return null;
    return {
      completedCount: s.clearedIds.size,
      totalRemaining: s.queue.length,
      totalUnique: s.uniqueIds.size,
      correctCount: s.correctCount,
      totalAttempts: s.totalAttempts,
      isWarmupPreview: s.isWarmupPreview,
      quizMode: s.quizMode,
      awaitingContinue: s.awaitingContinue,
    };
  }

  private evaluateQuizAnswer(params: {
    correct: boolean;
    rtMs: number;
    usedHint: boolean;
    wrongKeyForConfusion?: string;
    wrongWhyText?: string;
    softUsWarning?: ReviewQuizResult['softUsSpellingWarning'];
  }): ReviewQuizResult {
    const s = this.quizSession;
    const prompt = s?.currentPrompt;
    if (!s || !prompt || s.queue.length === 0) {
      throw new Error('No active review quiz prompt.');
    }

    const now = new Date();
    const state = this.getState();
    const slot = s.queue[0];
    const item = prompt.item;
    const rtMs = Math.max(200, Math.round(params.rtMs));
    const recallSucceeded = params.correct || Boolean(params.softUsWarning);

    s.totalAttempts += 1;
    s.awaitingContinue = true;
    this.lastQuizTurnPassed = recallSucceeded;

    const fsrsRating = mapTelemetryToRating({
      correct: recallSucceeded,
      rtMs,
      timeBudgetMs: prompt.timeBudgetMs,
      usedHint: params.usedHint,
      recoveredFromMissInRun: slot.isRetry,
      softUsSpelling: Boolean(params.softUsWarning),
    });

    let card = this.getOrCreateCard(item.id, now);
    const wasFresh = card.reviewCount === 0;
    if (!recallSucceeded && params.wrongKeyForConfusion) {
      card = recordConfusion(card, params.wrongKeyForConfusion);
    }

    const reviewed = reviewLearnerCard(card, {
      profile: state.profile,
      rating: fsrsRating,
      rtMs,
      format: prompt.format,
      now,
    });
    state.cards[item.id] = reviewed.card;
    recordDailyWordActivity(state, {
      wordId: item.id,
      isNew: wasFresh,
      correct: recallSucceeded,
      isSpellingPass: recallSucceeded && prompt.inputMode === 'production',
      examLockedNow: reviewed.examLockedNow,
      now,
    });

    let requeued = false;
    if (recallSucceeded) {
      s.correctCount += 1;
      this.audio.playSfx(fsrsRating === 4 ? 'crit' : 'clue_lock', 3);
      if (prompt.stage >= 2) {
        void this.audio.playWord(item.id, item.headword);
      }
    } else {
      requeued = true;
      s.missedIds.add(item.id);
      s.requeuedCount += 1;
      this.audio.playSfx('miss_shock', 1);
      void this.audio.playWord(item.id, item.headword);
    }

    void this.storage.saveState(state);

    const correctDisplay =
      prompt.inputMode === 'production'
        ? (prompt.expectedAnswer ?? item.headword)
        : prompt.format === '1A_recog'
          ? `${item.headword} — ${item.en_definition} (${item.cn_gloss})`
          : (prompt.choices?.find((c) => c.isCorrect)?.label ?? item.headword);

    const explanation = params.softUsWarning
      ? params.softUsWarning.note
      : !recallSucceeded && params.wrongWhyText
        ? `${params.wrongWhyText} · ${item.olevel_cloze.hint_rationale}`
        : `${item.cn_gloss} · ${item.olevel_cloze.hint_rationale}`;

    return {
      correct: recallSucceeded,
      softUsSpellingWarning: params.softUsWarning,
      fsrsRating,
      requeued,
      correctDisplay,
      explanation,
      ukAudioWordId: item.id,
      progress: this.getQuizProgress()!,
    };
  }

  submitQuizChoice(
    choiceId: string,
    opts?: { rtMs?: number; usedHint?: boolean },
  ): ReviewQuizResult {
    const prompt = this.quizSession?.currentPrompt;
    if (!prompt || prompt.inputMode !== 'choice' || !prompt.choices) {
      throw new Error('Active review quiz prompt does not accept choice input.');
    }
    const rtMs = opts?.rtMs ?? performance.now() - (this.quizSession?.promptShownAtMs ?? 0);
    const picked = prompt.choices.find((c) => c.id === choiceId);
    const correct = Boolean(picked?.isCorrect);

    return this.evaluateQuizAnswer({
      correct,
      rtMs,
      usedHint: Boolean(opts?.usedHint),
      wrongKeyForConfusion: !correct ? (picked?.wordId ?? picked?.label) : undefined,
      wrongWhyText: !correct ? picked?.whyWrong : undefined,
    });
  }

  submitQuizProduction(
    rawText: string,
    opts?: { rtMs?: number; usedHint?: boolean },
  ): ReviewQuizResult {
    const prompt = this.quizSession?.currentPrompt;
    if (!prompt || prompt.inputMode !== 'production') {
      throw new Error('Active review quiz prompt does not accept production input.');
    }
    const rtMs = opts?.rtMs ?? performance.now() - (this.quizSession?.promptShownAtMs ?? 0);
    const expected = prompt.expectedAnswer ?? prompt.item.headword;
    const accepted = prompt.acceptedForms ?? [expected];
    const check = checkSpellingAttempt(rawText, prompt.item, expected, accepted, this.ukUsVariants);

    return this.evaluateQuizAnswer({
      correct: check.exactMatch,
      rtMs,
      usedHint: Boolean(opts?.usedHint),
      softUsWarning: check.softUsWarning,
      wrongWhyText:
        !check.exactMatch && !check.softUsWarning
          ? `应拼写英式规范 "${expected}"（${prompt.item.cn_gloss}）`
          : undefined,
    });
  }

  advanceQuizPrompt(): { nextPrompt: GamePrompt | null; summary?: ReviewSessionSummary } {
    const s = this.quizSession;
    if (!s || s.queue.length === 0) return { nextPrompt: null };

    const slot = s.queue.shift()!;
    if (this.lastQuizTurnPassed) {
      s.clearedIds.add(slot.wordId);
    } else {
      const insertAt = pickRequeueOffset(s.queue.length);
      s.queue.splice(insertAt, 0, { wordId: slot.wordId, isRetry: true });
    }

    s.currentPrompt = null;
    s.awaitingContinue = false;
    this.lastQuizTurnPassed = true;

    if (s.queue.length === 0) {
      const cleanFirstTryCount = Math.max(0, s.uniqueIds.size - s.missedIds.size);
      const summary = this.finalizeReviewSession({
        mode: 'quiz',
        subject: s.subject,
        isWarmupPreview: s.isWarmupPreview,
        totalUniqueWords: s.uniqueIds.size,
        totalAttempts: s.totalAttempts,
        cleanFirstTryCount,
        requeuedCount: s.requeuedCount,
        startedAtMs: s.startedAtMs,
        startedIso: s.startedIso,
      });
      return { nextPrompt: null, summary };
    }

    return { nextPrompt: this.buildNextQuizPrompt() };
  }

  // Exact boolean tracking whether the most recent quiz submission passed
  private lastQuizTurnPassed = true;

  // ---------- Mode 4: UK Audio Immersion Playlist ----------

  buildAudioPlaylist(filter: ReviewFilter, now: Date = new Date()): ReviewFilteredResult {
    const res = this.getFilteredItems(filter, now);
    if (res.items.length > 0) {
      void this.audio.preloadWords(res.items.map((it) => it.id));
    }
    return res;
  }

  completeAudioImmersionSession(
    wordsListened: number,
    opts?: { subject?: ReviewSubject; isWarmupPreview?: boolean; durationMs?: number; wordIds?: string[] },
  ): ReviewSessionSummary {
    const count = Math.max(1, Math.floor(wordsListened));
    const dur = Math.max(1000, opts?.durationMs ?? count * 2500);
    if (opts?.wordIds && opts.wordIds.length > 0) {
      recordDailyAudioWords(this.getState(), opts.wordIds, new Date());
    }
    return this.finalizeReviewSession({
      mode: 'audio',
      subject: opts?.subject ?? 'all',
      isWarmupPreview: Boolean(opts?.isWarmupPreview),
      totalUniqueWords: count,
      totalAttempts: count,
      cleanFirstTryCount: count,
      requeuedCount: 0,
      startedAtMs: performance.now() - dur,
      startedIso: new Date(Date.now() - dur).toISOString(),
    });
  }

  // ---------- Mode 5: Searchable Learned Word List ----------

  searchLearnedWords(
    query: string,
    filter?: Partial<ReviewFilter>,
    limit = 120,
    now: Date = new Date(),
  ): LearnedWordSearchEntry[] {
    const state = this.getState();
    const today = toIsoDate(now);
    const q = query.trim().toLowerCase();
    const subject: ReviewSubject = filter?.subject ?? 'all';
    const bucket: ReviewBucket | undefined = filter?.bucket;

    const results: LearnedWordSearchEntry[] = [];

    for (const item of this.bank) {
      if (!matchesReviewSubject(item, subject)) continue;
      const card = state.cards[item.id];
      const learned = isCardLearned(card);

      // When no search query is entered, show strictly learned words (matching bucket if specified).
      // When the user types a search query and has 0 learned matches, still respect bucket if provided;
      // default (bucket undefined or 'all_learned') searches learned words first.
      if (!learned) continue;

      if (bucket === 'today' && !isCardTouchedToday(card, today)) continue;
      if (bucket === 'due' && !isCardDue(card, now)) continue;
      if (bucket === 'missed' && !(card.isLeech || card.fsrs.lapses > 0)) continue;
      if (bucket === 'locked' && !isCardMastered(card)) continue;

      if (q) {
        const hay = `${item.headword} ${item.cn_gloss} ${item.en_definition} ${item.uk_ipa} ${item.collocations.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      results.push({
        wordId: item.id,
        headword: item.headword,
        ukIpa: item.uk_ipa,
        pos: item.pos,
        tier: item.tier,
        category: item.category,
        cnGloss: item.cn_gloss,
        enDefinition: item.en_definition,
        usageNote: item.synonym_register_notes.usage_note,
        stage: card.stage,
        status: card.status,
        isLeech: card.isLeech,
        lapses: card.fsrs.lapses,
        reviewCount: card.reviewCount,
        retrievability: Number(getCardRetrievability(card, state.profile, now).toFixed(3)),
        lastReviewedAt: card.lastReviewedAt,
        isLearned: true,
      });
    }

    results.sort(
      (a, b) =>
        (b.isLeech ? 1 : 0) - (a.isLeech ? 1 : 0) ||
        a.retrievability - b.retrievability ||
        b.lapses - a.lapses,
    );

    return results.slice(0, Math.max(1, limit));
  }
}
