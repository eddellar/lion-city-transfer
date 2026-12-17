import { GAME_CONFIG } from '../config';
import type { AudioEngine } from '../engine/audio';
import { checkSpellingAttempt } from '../engine/bre-spelling';
import {
  buildDailyStatsSnapshot,
  clampDailyWordGoal,
  recordDailySessionFinished,
  recordDailyWordActivity,
  touchDailyActiveStreak,
} from '../engine/daily-stats';
import { applyDiagnosticToCards } from '../engine/diagnostic';
import { DistractorEngine, recordConfusion, shuffle } from '../engine/distractor';
import {
  applySkipPendingVerify,
  computeDailyNewAllowance,
  computeDaysUntilExam,
  createInitialLearnerCard,
  getCardRetrievability,
  isCardDue,
  mapTelemetryToRating,
  reviewLearnerCard,
  toIsoDate,
} from '../engine/fsrs';
import { SuspicionQueue } from '../engine/quarantine';
import type { StorageService } from '../engine/storage';
import {
  BADGES,
  evaluateNewBadges,
  type BadgeDef,
  type BadgeProgressSnapshot,
} from '../story/badges';
import {
  buildEndlessEpisode,
  buildStemEndlessEpisode,
  CASES,
  ENGLISH_CASES,
  getCaseById,
  getEpisodeById,
  getNextRecommendedEpisode,
  getSolvedCaseIds,
  getSolvedEnglishCaseIds,
  getSolvedStemCaseIds,
  STEM_STORY_EPISODES,
  type CaseEpisodeScript,
} from '../story/cases';
import {
  CHARACTER_LIST,
  getCharacterBondMilestone,
  pickCharacterQuip,
} from '../story/characters';
import {
  DEFAULT_BGM_PRESET,
  type ActiveDialogueState,
  type ActiveEpisodeMeta,
  type ActivePartnerSkill,
  type AnswerEvaluation,
  type AppMode,
  type AudioModeKind,
  type BackdropId,
  type BgmPresetId,
  type CaseProgressView,
  type CharacterId,
  type CourtCalloutKind,
  type DailyStatsSnapshot,
  type DiagnosticResult,
  DistractorIndex,
  EmotionId,
  EpisodeHudSnapshot,
  EpisodePhase,
  EpisodeSummary,
  EvidenceNotebookData,
  EvidenceNotebookEntry,
  GamePrompt,
  HubMetrics,
  ImportMergeSummary,
  LearnerCard,
  MasteryStage,
  PartnerBondView,
  PartnerSkillDef,
  PartnerSkillId,
  PersistedState,
  PriorityTier,
  SessionLog,
  SprintMode,
  SprintTrack,
  StemSubjectFilter,
  StemTier,
  StorageBackendKind,
  StudyScope,
  TierBreakdownStats,
  UkUsVariantsData,
  VocabCategory,
  VocabItem,
} from '../types';
import {
  activatePartnerSkill,
  draftPartnerSkills,
  getSkillScoreMultiplier,
  tryConsumeRedPenShield,
} from './partner-skills';
import { buildGamePrompt, choosePromptFormat, refreshPromptCnHint } from './prompts';

interface PlannedSlot {
  wordId: string;
  forcedStage?: MasteryStage;
  isSkipVerification?: boolean;
  isProbe?: boolean;
}

const PHASE_LABELS: Record<EpisodePhase, { act: number; cn: string; en: string }> = {
  dialogue_intro: { act: 1, cn: '序幕 · 案情开启', en: 'PROLOGUE · CASE BRIEFING' },
  investigation_scan: { act: 1, cn: '幕一 · 现场搜证', en: 'ACT 1 · INVESTIGATION' },
  dialogue_court: { act: 2, cn: '辩论开庭 · 双方就位', en: 'COURT IN SESSION' },
  cross_examination: { act: 2, cn: '幕二 · 庭审质证', en: 'ACT 2 · CROSS-EXAMINATION' },
  partner_skill_draft: { act: 3, cn: '幕三 · 伙伴支援', en: 'ACT 3 · PARTNER SUPPORT' },
  dialogue_boss: { act: 4, cn: '最终对峙 · 破绽锁定', en: 'FINAL CONFRONTATION' },
  boss_redemption: { act: 4, cn: '幕四 · 迷雾清零', en: 'ACT 4 · CLEAR SUSPICIONS' },
  boss_rebuttal: { act: 4, cn: '幕四 · 终极反驳', en: 'ACT 4 · FINAL REBUTTAL' },
  dialogue_solved: { act: 4, cn: '真相大白 · 案件告破', en: 'CASE SOLVED' },
  episode_complete: { act: 4, cn: '本集结案', en: 'EPISODE COMPLETE' },
};

export function isStemTier(tier: PriorityTier): tier is StemTier {
  return (
    tier === 'STEM_Math' ||
    tier === 'STEM_Physics' ||
    tier === 'STEM_Chem' ||
    tier === 'STEM_Lab'
  );
}

export function matchesStemFilter(tier: StemTier, filter: StemSubjectFilter): boolean {
  switch (tier) {
    case 'STEM_Math':
      return filter.math;
    case 'STEM_Physics':
      return filter.physics;
    case 'STEM_Chem':
      return filter.chem;
    case 'STEM_Lab':
      return filter.lab;
  }
}

export function getEffectiveTierOrder(
  track: SprintTrack,
  includeBridge: boolean,
): PriorityTier[] {
  const base = GAME_CONFIG.sprint.tierOrderByTrack[track].filter((t) => t !== 'Bridge');
  return includeBridge ? ['Bridge', ...base] : base;
}

export interface EpisodeControllerDeps {
  bank: VocabItem[];
  distractorIndex: DistractorIndex;
  ukUsVariants: UkUsVariantsData;
  state: PersistedState;
  storage: StorageService;
  audio: AudioEngine;
}

export interface EpisodeStepResult {
  phase: EpisodePhase;
  dialogue: ActiveDialogueState | null;
  prompt: GamePrompt | null;
  skillOptions?: PartnerSkillDef[];
  summary?: EpisodeSummary;
  hud: EpisodeHudSnapshot;
}

/**
 * Core Visual Novel x Ace Attorney Episode & FSRS-5 Controller for 《狮城转学生》.
 */
export class EpisodeController {
  readonly bank: VocabItem[];
  readonly bankById = new Map<string, VocabItem>();
  readonly distractors: DistractorEngine;
  private readonly ukUsVariants: UkUsVariantsData;
  private readonly storage: StorageService;
  private readonly audio: AudioEngine;
  private state: PersistedState;

  // Active episode state
  private mode: AppMode = 'hub';
  private phase: EpisodePhase = 'dialogue_intro';
  private activeScript: CaseEpisodeScript | null = null;
  private activeMeta: ActiveEpisodeMeta | null = null;
  private dialogueState: ActiveDialogueState | null = null;

  private readonly suspicions = new SuspicionQueue();
  private actQueues: Record<'investigation_scan' | 'cross_examination' | 'boss_rebuttal', PlannedSlot[]> = {
    investigation_scan: [],
    cross_examination: [],
    boss_rebuttal: [],
  };
  private actTotals: Record<'investigation_scan' | 'cross_examination' | 'boss_rebuttal', number> = {
    investigation_scan: 0,
    cross_examination: 0,
    boss_rebuttal: 0,
  };
  private actCompleted = 0;

  private currentPrompt: GamePrompt | null = null;
  private currentPromptShownAtMs = 0;
  private lastWordId?: string;
  private skillOptions: PartnerSkillDef[] = [];
  private activeSkill: ActivePartnerSkill | null = null;

  private partnerEmotion: EmotionId = 'neutral';
  private rivalEmotion: EmotionId = 'smug';

  private episodeStartedAtMs = 0;
  private episodeStartedIso = '';
  private totalRetrievals = 0;
  private correctCount = 0;
  private missCount = 0;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private overclockPct = 0;
  private rivalMaxHp = 100;
  private rivalHp = 100;
  private objectionsLanded = 0;
  private fastTrackedCount = 0;
  private stagePromotions = 0;
  private examLockedCount = 0;
  private leechesTriggered = 0;
  private quipSeed = 0;
  private lastSummary: EpisodeSummary | null = null;

  constructor(deps: EpisodeControllerDeps) {
    this.bank = deps.bank;
    for (const item of deps.bank) {
      this.bankById.set(item.id, item);
    }
    this.distractors = new DistractorEngine({
      bankById: this.bankById,
      bankList: deps.bank,
      index: deps.distractorIndex,
    });
    this.ukUsVariants = deps.ukUsVariants;
    this.state = deps.state;
    this.storage = deps.storage;
    this.audio = deps.audio;
  }

  getPersistedState(): PersistedState {
    return this.state;
  }

  getUkUsVariants(): UkUsVariantsData {
    return this.ukUsVariants;
  }

  getMode(): AppMode {
    return this.mode;
  }

  setMode(mode: AppMode): void {
    this.mode = mode;
    if (mode === 'hub' || mode === 'review') {
      this.audio.startBgm('campus');
    }
  }

  isEpisodeActive(): boolean {
    return this.mode === 'episode' && this.phase !== 'episode_complete';
  }

  getCurrentPhase(): EpisodePhase {
    return this.phase;
  }

  getCurrentDialogue(): ActiveDialogueState | null {
    return this.dialogueState;
  }

  getCurrentPrompt(): GamePrompt | null {
    return this.currentPrompt;
  }

  getPartnerSkillOptions(): PartnerSkillDef[] {
    return this.skillOptions;
  }

  getLastEpisodeSummary(): EpisodeSummary | null {
    return this.lastSummary;
  }

  getActiveEpisodeMeta(): ActiveEpisodeMeta | null {
    return this.activeMeta;
  }

  getStorageBackend(): StorageBackendKind {
    return this.storage.getBackendKind();
  }

  getPortableSavePath(): string | null {
    return this.storage.getPortableSavePath();
  }

  getLastSavedAt(): string | null {
    return this.storage.getLastSavedAt();
  }

  getAudioMode(): AudioModeKind {
    return this.audio.getAudioMode();
  }

  getMappedClipCount(): number {
    return this.audio.getMappedClipCount();
  }

  getShowCnGlossInStage2(): boolean {
    return Boolean(this.state.profile.showCnGlossInStage2);
  }

  getStageCollapsed(): boolean {
    return Boolean(this.state.profile.stageCollapsed);
  }

  getStudyScope(): StudyScope {
    return this.state.profile.studyScope;
  }

  getStemFilter(): StemSubjectFilter {
    return { ...this.state.profile.stemFilter };
  }

  getBgmPreset(): BgmPresetId {
    return this.state.profile.bgmPreset ?? (this.state.profile.bgmMuted ? 'off' : DEFAULT_BGM_PRESET);
  }

  getDailyWordGoal(): number {
    return clampDailyWordGoal(this.state.profile.dailyWordGoal);
  }

  getDailyStatsSnapshot(now: Date = new Date()): DailyStatsSnapshot {
    return buildDailyStatsSnapshot(this.state, this.bankById, now);
  }

  async setDailyWordGoal(goal: number): Promise<void> {
    this.state.profile.dailyWordGoal = clampDailyWordGoal(goal);
    await this.storage.saveState(this.state);
  }

  getNextRecommendedEpisode(): CaseEpisodeScript {
    return getNextRecommendedEpisode(this.state.story.completedEpisodeIds, {
      stemOnly: this.state.profile.studyScope === 'stem',
    });
  }

  getCard(wordId: string, now: Date = new Date()): LearnerCard {
    let card = this.state.cards[wordId];
    if (!card) {
      card = createInitialLearnerCard(wordId, now);
      this.state.cards[wordId] = card;
    }
    return card;
  }

  // ---------- Profile & Settings ----------

  async setSprintMode(sprintMode: SprintMode): Promise<void> {
    this.state.profile.sprintMode = sprintMode;
    this.state.profile.dailyNewTarget = GAME_CONFIG.sprint.dailyNewTargetByMode[sprintMode];
    await this.storage.saveState(this.state);
  }

  async setTrack(track: SprintTrack): Promise<void> {
    this.state.profile.track = track;
    if (track === 'A') {
      this.state.profile.includeBridge = true;
      this.state.profile.showCnGlossInStage2 = true;
      if (this.currentPrompt && this.currentPrompt.stage === 2) {
        this.currentPrompt = refreshPromptCnHint(this.currentPrompt, true);
      }
    }
    await this.storage.saveState(this.state);
  }

  async setIncludeBridge(enabled: boolean): Promise<void> {
    this.state.profile.includeBridge = Boolean(enabled);
    await this.storage.saveState(this.state);
  }

  async setStudyScope(scope: StudyScope): Promise<void> {
    if (scope !== 'english' && scope !== 'stem' && scope !== 'all') return;
    this.state.profile.studyScope = scope;
    // Guarantee at least one STEM subject is active when entering STEM mode
    const f = this.state.profile.stemFilter;
    if (scope === 'stem' && !f.math && !f.physics && !f.chem && !f.lab) {
      this.state.profile.stemFilter = { math: true, physics: true, chem: true, lab: true };
    }
    await this.storage.saveState(this.state);
  }

  async setStemFilter(partial: Partial<StemSubjectFilter>): Promise<StemSubjectFilter> {
    const prev = this.state.profile.stemFilter;
    const next: StemSubjectFilter = {
      math: typeof partial.math === 'boolean' ? partial.math : prev.math,
      physics: typeof partial.physics === 'boolean' ? partial.physics : prev.physics,
      chem: typeof partial.chem === 'boolean' ? partial.chem : prev.chem,
      lab: typeof partial.lab === 'boolean' ? partial.lab : prev.lab,
    };
    // Guard: at least 1 STEM subject must stay checked so STEM mode never has a 0-word pool
    if (!next.math && !next.physics && !next.chem && !next.lab) {
      return { ...prev };
    }
    this.state.profile.stemFilter = next;
    await this.storage.saveState(this.state);
    return { ...next };
  }

  async setShowCnGlossInStage2(show: boolean): Promise<void> {
    const enabled = Boolean(show);
    this.state.profile.showCnGlossInStage2 = enabled;
    if (this.currentPrompt && this.currentPrompt.stage === 2) {
      this.currentPrompt = refreshPromptCnHint(this.currentPrompt, enabled);
    }
    await this.storage.saveState(this.state);
  }

  async setStageCollapsed(collapsed: boolean): Promise<void> {
    this.state.profile.stageCollapsed = Boolean(collapsed);
    await this.storage.saveState(this.state);
  }

  async setExamDate(examDate?: string): Promise<void> {
    this.state.profile.examDate = examDate && examDate.trim() ? examDate.trim() : undefined;
    await this.storage.saveState(this.state);
  }

  async setMuted(muted: boolean): Promise<void> {
    this.state.profile.muted = muted;
    this.audio.setMuted(muted);
    await this.storage.saveState(this.state);
  }

  async setBgmMuted(bgmMuted: boolean): Promise<void> {
    this.audio.setBgmMuted(bgmMuted);
    this.state.profile.bgmPreset = this.audio.getBgmPreset();
    this.state.profile.bgmMuted = this.state.profile.bgmPreset === 'off';
    await this.storage.saveState(this.state);
  }

  async setBgmPreset(preset: BgmPresetId): Promise<void> {
    this.state.profile.bgmPreset = preset;
    this.state.profile.bgmMuted = preset === 'off';
    this.audio.setBgmPreset(preset);
    await this.storage.saveState(this.state);
  }

  async applyDiagnosticResult(result: DiagnosticResult): Promise<void> {
    const now = new Date();
    this.state.profile.diagnostic = result;
    this.state.profile.track = result.track;
    this.state.profile.includeBridge = result.track === 'A';
    if (result.track === 'A') {
      this.state.profile.showCnGlossInStage2 = true;
    }
    this.state.cards = applyDiagnosticToCards(result, this.bank, this.state.cards, now);
    this.mode = 'hub';
    await this.storage.saveState(this.state);
  }

  exportBackupJson(): string {
    return this.storage.exportBackupJson(this.state);
  }

  exportTransferCode(): string {
    return this.storage.exportTransferCode(this.state);
  }

  async importBackup(raw: string): Promise<ImportMergeSummary> {
    const { state: incoming, wasLegacySignalBreaker } = this.storage.parseBackupPayload(raw);
    const { merged, summary } = this.storage.mergeImportedState(
      this.state,
      incoming,
      wasLegacySignalBreaker,
    );
    this.state = merged;
    this.audio.setMuted(this.state.profile.muted);
    this.audio.setBgmPreset(this.state.profile.bgmPreset, { autoplay: false });
    await this.storage.saveState(this.state);
    return summary;
  }

  async resetProgress(): Promise<void> {
    this.state = await this.storage.resetAll();
    this.audio.setMuted(this.state.profile.muted);
    this.audio.setBgmPreset(this.state.profile.bgmPreset, { autoplay: false });
    this.mode = 'hub';
    this.currentPrompt = null;
    this.dialogueState = null;
  }

  // ---------- Campus Hub Metrics & Evidence Notebook ----------

  buildBadgeProgressSnapshot(): BadgeProgressSnapshot {
    let bridgeMasteredCount = 0;
    let ukMasteredCount = 0;
    let masteredCount = 0;

    for (const item of this.bank) {
      const card = this.state.cards[item.id];
      const isMastered = Boolean(
        card && (card.status === 'exam_locked' || card.status === 'assumed_known' || card.stage >= 2 && card.fsrs.stability >= 3),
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
      const lvl = getCharacterBondMilestone(ch.id, this.state.story.bondXp[ch.id] ?? 0).level;
      if (lvl > maxBondLevel) maxBondLevel = lvl;
    }

    const solvedAllIds = getSolvedCaseIds(this.state.story.completedEpisodeIds);
    const solvedEnglishIds = getSolvedEnglishCaseIds(this.state.story.completedEpisodeIds);
    const solvedStemIds = getSolvedStemCaseIds(this.state.story.completedEpisodeIds);
    const stemStoryIdSet = new Set(STEM_STORY_EPISODES.map((ep) => ep.id));
    const completedStemStoryCount = this.state.story.completedEpisodeIds.filter((id) =>
      stemStoryIdSet.has(id),
    ).length;
    const stemEpisodesCompleted = Math.max(
      completedStemStoryCount,
      this.state.story.stemEpisodesCompleted ?? 0,
    );

    return {
      episodesCompleted:
        this.state.story.completedEpisodeIds.length + this.state.story.endlessCompletedCount,
      casesSolved: solvedEnglishIds.length,
      solvedCaseIds: solvedAllIds,
      totalObjections: this.state.story.totalObjections,
      perfectEpisodes: this.state.story.perfectEpisodes,
      bestCombo: this.state.story.bestCombo,
      cluesCleared: this.state.story.totalCluesCleared,
      bridgeMasteredCount,
      ukMasteredCount,
      maxBondLevel,
      masteredCount,
      stemEpisodesCompleted,
      stemCasesSolved: solvedStemIds.length,
      reviewSessionsCompleted: this.state.story.reviewSessionsCompleted ?? 0,
      spellingCorrectTotal: this.state.story.spellingCorrectTotal ?? 0,
    };
  }

  getHubMetrics(now: Date = new Date()): HubMetrics {
    const today = toIsoDate(now);
    const includeBridge = Boolean(this.state.profile.includeBridge);
    const studyScope = this.state.profile.studyScope;
    const stemFilter = this.state.profile.stemFilter;
    let activePoolTotal = 0;
    let englishPoolTotal = 0;
    let stemPoolTotal = 0;
    let examLockedCount = 0;
    let stage3Count = 0;
    let stage2Count = 0;
    let stage1Count = 0;
    let assumedKnownCount = 0;
    let newRemainingCount = 0;
    let dueNowCount = 0;
    let leechCount = 0;

    const tierBreakdown: Record<PriorityTier, TierBreakdownStats> = {
      Bridge: { total: 0, locked: 0, active: 0, unseen: 0 },
      P0: { total: 0, locked: 0, active: 0, unseen: 0 },
      P1: { total: 0, locked: 0, active: 0, unseen: 0 },
      P2: { total: 0, locked: 0, active: 0, unseen: 0 },
      STEM_Math: { total: 0, locked: 0, active: 0, unseen: 0 },
      STEM_Physics: { total: 0, locked: 0, active: 0, unseen: 0 },
      STEM_Chem: { total: 0, locked: 0, active: 0, unseen: 0 },
      STEM_Lab: { total: 0, locked: 0, active: 0, unseen: 0 },
    };

    const paperCoverage: HubMetrics['paperCoverage'] = {
      P1: { mastered: 0, seen: 0, total: 0 },
      P2: { mastered: 0, seen: 0, total: 0 },
      P3: { mastered: 0, seen: 0, total: 0 },
      P4: { mastered: 0, seen: 0, total: 0 },
    };

    for (const item of this.bank) {
      const card = this.state.cards[item.id];
      const tierBucket = tierBreakdown[item.tier] ?? tierBreakdown.P0;
      const isMastered = Boolean(
        card && (card.status === 'exam_locked' || card.status === 'assumed_known'),
      );
      const isSeen = Boolean(card && (card.reviewCount > 0 || card.status === 'assumed_known'));
      const itemIsStem = isStemTier(item.tier);

      if (itemIsStem) stemPoolTotal += 1;
      else englishPoolTotal += 1;

      tierBucket.total += 1;
      if (isMastered) tierBucket.locked += 1;
      else if (card && card.status !== 'new') tierBucket.active += 1;
      else tierBucket.unseen += 1;

      const inActivePool = isStemTier(item.tier)
        ? (studyScope === 'stem' || studyScope === 'all') && matchesStemFilter(item.tier, stemFilter)
        : (studyScope === 'english' || studyScope === 'all') &&
          (item.tier !== 'Bridge' || includeBridge);

      if (!inActivePool) continue;
      activePoolTotal += 1;

      const papers = new Set<'P1' | 'P2' | 'P3' | 'P4'>();
      for (const tag of item.paper_tags) {
        if (tag.startsWith('P1_')) papers.add('P1');
        else if (tag.startsWith('P2_')) papers.add('P2');
        else if (tag.startsWith('P3_')) papers.add('P3');
        else if (tag.startsWith('P4_')) papers.add('P4');
      }
      for (const p of papers) {
        paperCoverage[p].total += 1;
        if (isSeen) paperCoverage[p].seen += 1;
        if (isMastered) paperCoverage[p].mastered += 1;
      }

      if (!card || card.status === 'new') {
        newRemainingCount += 1;
        continue;
      }
      if (card.isLeech) leechCount += 1;
      if (isCardDue(card, now)) dueNowCount += 1;

      if (card.status === 'exam_locked') examLockedCount += 1;
      else if (card.status === 'assumed_known') assumedKnownCount += 1;
      else if (card.stage === 3) stage3Count += 1;
      else if (card.stage === 2) stage2Count += 1;
      else stage1Count += 1;
    }

    const stemBreakdown: Record<StemTier, TierBreakdownStats> = {
      STEM_Math: { ...tierBreakdown.STEM_Math },
      STEM_Physics: { ...tierBreakdown.STEM_Physics },
      STEM_Chem: { ...tierBreakdown.STEM_Chem },
      STEM_Lab: { ...tierBreakdown.STEM_Lab },
    };

    const dailyStats = this.getDailyStatsSnapshot(now);
    const todayNewIntroduced = Math.max(
      (this.state.profile.dailyNewIntroduced[today] ?? []).length,
      dailyStats.today.newWords,
    );
    const todayNewCap = computeDailyNewAllowance(this.state.profile, dueNowCount);
    const sessionAttemptsToday = this.state.sessions
      .filter((s) => toIsoDate(new Date(s.startedAt)) === today)
      .reduce((acc, s) => acc + s.retrievals, 0);
    const todayReviewsCompleted = Math.max(sessionAttemptsToday, dailyStats.today.attempts);

    const recentSessions = this.state.sessions.slice(-10);
    const avgArpm =
      recentSessions.length > 0
        ? Number((recentSessions.reduce((acc, s) => acc + s.arpm, 0) / recentSessions.length).toFixed(1))
        : 0;

    const startMs = new Date(`${this.state.profile.sprintStartDate}T00:00:00`).getTime();
    const sprintTotalDays = GAME_CONFIG.fsrs.defaultExamDaysByMode[this.state.profile.sprintMode];
    const sprintDay = Math.min(
      sprintTotalDays,
      Math.max(1, Math.floor((now.getTime() - startMs) / 86400_000) + 1),
    );
    const daysUntilExam = computeDaysUntilExam(this.state.profile, now);

    // Case progression view:
    // - English Cases 1..8 unlock linearly (Case 1 always unlocked; Case N+1 unlocks when Case N solved)
    // - STEM Cases 09 & 10 carry `alwaysUnlocked: true` so transfer students can drill STEM on Day 1!
    const doneSet = new Set(this.state.story.completedEpisodeIds);
    const solvedIds = new Set(getSolvedCaseIds(this.state.story.completedEpisodeIds));
    const solvedEnglishIds = new Set(getSolvedEnglishCaseIds(this.state.story.completedEpisodeIds));
    const solvedStemIds = new Set(getSolvedStemCaseIds(this.state.story.completedEpisodeIds));
    const stemStoryIdSet = new Set(STEM_STORY_EPISODES.map((ep) => ep.id));
    const completedStemStoryCount = this.state.story.completedEpisodeIds.filter((id) =>
      stemStoryIdSet.has(id),
    ).length;

    let prevEnglishCaseId: string | null = null;
    const cases: CaseProgressView[] = CASES.map((c) => {
      const epDone = c.episodes.filter((ep) => doneSet.has(ep.id)).length;
      const solved = solvedIds.has(c.id);
      const isStemCase = Boolean(c.isStemCase);
      const alwaysUnlocked = Boolean(c.alwaysUnlocked);
      const prevSolved = prevEnglishCaseId === null || solvedIds.has(prevEnglishCaseId);
      if (!isStemCase) {
        prevEnglishCaseId = c.id;
      }
      const nextEpObj = c.episodes.find((ep) => !doneSet.has(ep.id)) ?? c.episodes[0];
      return {
        caseId: c.id,
        caseNumber: c.caseNumber,
        titleCn: c.titleCn,
        titleEn: c.titleEn,
        synopsisCn: c.taglineCn,
        backdrop: c.bg,
        partner: c.partner,
        rival: c.rival,
        focusCategories: [...c.focusCategories] as VocabCategory[],
        episodesCompleted: epDone,
        episodesTotal: c.episodes.length,
        unlocked: alwaysUnlocked || prevSolved || epDone > 0,
        solved,
        isStemCase,
        alwaysUnlocked,
        nextEpisodeNumber: nextEpObj.episodeNumber,
      };
    });

    const bonds = {} as Record<CharacterId, PartnerBondView>;
    for (const ch of CHARACTER_LIST) {
      const xp = this.state.story.bondXp[ch.id] ?? 0;
      const info = getCharacterBondMilestone(ch.id, xp);
      bonds[ch.id] = {
        id: ch.id,
        xp,
        level: info.level,
        nextLevelXp: info.nextLevelXp,
        progressRatio: info.progressRatio,
        titleCn: info.milestone.titleCn,
        titleEn: info.milestone.titleEn,
        quoteCn: info.milestone.quoteCn,
        quoteEn: info.milestone.quoteEn,
      };
    }

    return {
      totalBankItems: this.bank.length,
      activePoolTotal,
      englishPoolTotal,
      stemPoolTotal,
      studyScope,
      stemFilter: { ...stemFilter },
      includeBridge,
      showCnGlossInStage2: Boolean(this.state.profile.showCnGlossInStage2),
      tierBreakdown,
      stemBreakdown,
      examLockedCount,
      stage3Count,
      stage2Count,
      stage1Count,
      assumedKnownCount,
      newRemainingCount,
      dueNowCount,
      leechCount,
      todayNewIntroduced,
      todayNewCap,
      todayReviewsCompleted,
      todayUniqueWords: dailyStats.today.uniqueWords,
      todayReviewedWords: dailyStats.today.reviewedWords,
      todaySpelledWords: dailyStats.today.spelledWords,
      todayDailyGoal: dailyStats.dailyGoal,
      todayGoalReached: dailyStats.today.goalReached,
      todayAccuracyPct: dailyStats.today.accuracyPct,
      todayStudyMinutes: dailyStats.today.studyMinutes,
      weekTotalWords: dailyStats.weekTotalWords,
      longestStreakDays: dailyStats.longestStreakDays,
      avgArpm,
      sprintDay,
      sprintTotalDays,
      daysUntilExam,
      storageBackend: this.storage.getBackendKind(),
      portableSavePath: this.storage.getPortableSavePath(),
      lastSavedAt: this.storage.getLastSavedAt(),
      audioMode: this.audio.getAudioMode(),
      mappedClipCount: this.audio.getMappedClipCount(),
      muted: this.audio.isMuted(),
      bgmMuted: this.audio.isBgmMuted(),
      bgmPreset: this.getBgmPreset(),
      paperCoverage,
      cases,
      casesSolvedCount: solvedIds.size,
      englishCasesSolvedCount: solvedEnglishIds.size,
      stemCasesSolvedCount: solvedStemIds.size,
      stemEpisodesCompletedCount: Math.max(
        completedStemStoryCount,
        this.state.story.stemEpisodesCompleted ?? 0,
      ),
      totalCasesCount: CASES.length,
      episodesCompletedCount: this.state.story.completedEpisodeIds.length,
      endlessUnlocked: solvedEnglishIds.size >= ENGLISH_CASES.length,
      endlessCompletedCount: this.state.story.endlessCompletedCount,
      campusCoins: this.state.story.campusCoins,
      bonds,
      unlockedBadgeIds: [...this.state.story.unlockedBadges],
      totalBadgesCount: BADGES.length,
    };
  }

  /**
   * Returns Evidence Notebook lists (Leeches, Recently Missed, Mastered) for quick Hub inspection & UK audio replay.
   */
  getEvidenceNotebook(limitPerTab = 60): EvidenceNotebookData {
    const leeches: EvidenceNotebookEntry[] = [];
    const recentMissed: EvidenceNotebookEntry[] = [];
    const mastered: EvidenceNotebookEntry[] = [];

    for (const item of this.bank) {
      const card = this.state.cards[item.id];
      if (!card || (card.reviewCount === 0 && card.status === 'new')) continue;

      const entry: EvidenceNotebookEntry = {
        wordId: item.id,
        headword: item.headword,
        ukIpa: item.uk_ipa,
        pos: item.pos,
        tier: item.tier,
        cnGloss: item.cn_gloss,
        enDefinition: item.en_definition,
        usageNote: item.synonym_register_notes.usage_note,
        stage: card.stage,
        status: card.status,
        isLeech: card.isLeech,
        lapses: card.fsrs.lapses,
        reviewCount: card.reviewCount,
        lastReviewedAt: card.lastReviewedAt,
      };

      if (card.isLeech) leeches.push(entry);
      if (card.fsrs.lapses > 0) recentMissed.push(entry);
      if (card.status === 'exam_locked' || card.status === 'assumed_known') mastered.push(entry);
    }

    const byRecentDesc = (a: EvidenceNotebookEntry, b: EvidenceNotebookEntry) =>
      (b.lastReviewedAt ? new Date(b.lastReviewedAt).getTime() : 0) -
      (a.lastReviewedAt ? new Date(a.lastReviewedAt).getTime() : 0);

    leeches.sort((a, b) => b.lapses - a.lapses || byRecentDesc(a, b));
    recentMissed.sort(byRecentDesc);
    mastered.sort(byRecentDesc);

    return {
      leeches: leeches.slice(0, limitPerTab),
      recentMissed: recentMissed.slice(0, limitPerTab),
      mastered: mastered.slice(0, limitPerTab),
      counts: {
        leeches: leeches.length,
        recentMissed: recentMissed.length,
        mastered: mastered.length,
      },
    };
  }

  // ---------- Anti-Interference + Case-Focus Queue Builder ----------

  private areConfusablePair(a: VocabItem, b: VocabItem): boolean {
    const aHead = a.headword.toLowerCase();
    const bHead = b.headword.toLowerCase();
    return (
      a.confusable_distractors.some((d) => d.word.toLowerCase() === bHead) ||
      b.confusable_distractors.some((d) => d.word.toLowerCase() === aHead)
    );
  }

  private isActiveStemEpisode(): boolean {
    return Boolean(this.activeScript?.isStemCase) || this.state.profile.studyScope === 'stem';
  }

  private buildPlannedEpisodeSlots(script: CaseEpisodeScript, now: Date): void {
    const today = toIsoDate(now);
    const introducedTodayIds = new Set(this.state.profile.dailyNewIntroduced[today] ?? []);
    const introducedTodayItems = Array.from(introducedTodayIds)
      .map((id) => this.bankById.get(id))
      .filter((x): x is VocabItem => Boolean(x));

    const includeBridge = Boolean(this.state.profile.includeBridge);
    const scope = this.state.profile.studyScope;
    const stemFilter = this.state.profile.stemFilter;
    const isStemScript = Boolean(script.isStemCase);
    const hasStemBank = this.bank.some((it) => isStemTier(it.tier));
    const useStemOnlyPool = hasStemBank && (isStemScript || scope === 'stem');
    const useMixedPool = hasStemBank && !isStemScript && scope === 'all';

    const effectiveOrder = getEffectiveTierOrder(this.state.profile.track, includeBridge);
    const tierRank: Record<PriorityTier, number> = {
      Bridge: 99,
      P0: 99,
      P1: 99,
      P2: 99,
      STEM_Math: 2,
      STEM_Physics: 2,
      STEM_Chem: 2,
      STEM_Lab: 2,
    };
    effectiveOrder.forEach((tier, idx) => {
      tierRank[tier] = idx;
    });
    if (useMixedPool) {
      // Blend STEM items right alongside early active English tiers when studying 'all'
      tierRank.STEM_Math = 1;
      tierRank.STEM_Physics = 1;
      tierRank.STEM_Chem = 1;
      tierRank.STEM_Lab = 1;
    }

    const focusCats = new Set<string>(script.focusCategories);

    // Filter eligible pool strictly by STEM Case / StudyScope / StemFilter / includeBridge
    let eligibleBank: VocabItem[];
    if (useStemOnlyPool) {
      const stemAll = this.bank.filter((it) => isStemTier(it.tier));
      if (isStemScript && !script.isEndless) {
        // Case 09 (Physics+Math+Lab) & Case 10 (Chem+Lab+Math): keep all STEM items eligible,
        // prioritizing script.focusCategories first!
        eligibleBank = stemAll;
      } else {
        // Free STEM sprint (studyScope === 'stem') or STEM Endless: strictly honor stemFilter
        const filteredStem = stemAll.filter(
          (it) => isStemTier(it.tier) && matchesStemFilter(it.tier, stemFilter),
        );
        eligibleBank = filteredStem.length > 0 ? filteredStem : stemAll;
      }
    } else if (useMixedPool) {
      eligibleBank = this.bank.filter((it) =>
        isStemTier(it.tier)
          ? matchesStemFilter(it.tier, stemFilter)
          : it.tier !== 'Bridge' || includeBridge,
      );
    } else {
      eligibleBank = this.bank.filter(
        (it) => !isStemTier(it.tier) && (it.tier !== 'Bridge' || includeBridge),
      );
    }

    const stemPreferenceRank = (it: VocabItem): number => {
      if (!isStemTier(it.tier)) return 5;
      const inFocus = focusCats.has(it.category);
      const inFilter = matchesStemFilter(it.tier, stemFilter);
      if (isStemScript && !script.isEndless) {
        if (inFocus && inFilter) return 0;
        if (inFocus) return 1;
        if (inFilter) return 2;
        return 3;
      }
      if (inFilter && inFocus) return 0;
      if (inFilter) return 1;
      if (inFocus) return 2;
      return 3;
    };

    const skipVerifications: PlannedSlot[] = [];
    const dueCards: Array<{ item: VocabItem; card: LearnerCard; r: number }> = [];
    const newCandidates: VocabItem[] = [];
    const probeCandidates: VocabItem[] = [];
    const fallbackReviewPool: VocabItem[] = [];

    for (const item of eligibleBank) {
      const card = this.state.cards[item.id];
      if (!card || card.status === 'new') {
        newCandidates.push(item);
      } else if (card.status === 'skip_pending_verify') {
        skipVerifications.push({ wordId: item.id, forcedStage: 2, isSkipVerification: true });
      } else if (card.status === 'assumed_known') {
        probeCandidates.push(item);
      } else if (isCardDue(card, now)) {
        dueCards.push({ item, card, r: getCardRetrievability(card, this.state.profile, now) });
      } else {
        fallbackReviewPool.push(item);
      }
    }

    dueCards.sort((a, b) => {
      if (useStemOnlyPool) {
        const sDelta = stemPreferenceRank(a.item) - stemPreferenceRank(b.item);
        if (sDelta !== 0) return sDelta;
      }
      return (
        a.r - b.r ||
        (focusCats.has(a.item.category) ? 0 : 1) - (focusCats.has(b.item.category) ? 0 : 1) ||
        tierRank[a.item.tier] - tierRank[b.item.tier]
      );
    });

    const orderedNew = [...newCandidates].sort((a, b) => {
      if (useStemOnlyPool) {
        const sDelta = stemPreferenceRank(a) - stemPreferenceRank(b);
        if (sDelta !== 0) return sDelta;
      }
      if (tierRank[a.tier] !== tierRank[b.tier]) return tierRank[a.tier] - tierRank[b.tier];
      const focusDelta = (focusCats.has(a.category) ? 0 : 1) - (focusCats.has(b.category) ? 0 : 1);
      if (focusDelta !== 0) return focusDelta;
      if (!useStemOnlyPool && this.state.profile.track === 'C') {
        const scoreC = (it: VocabItem) =>
          (it.cefr === 'C1' || it.cefr === 'C2' ? 0 : 1) +
          (it.category === 'tone_attitude' || it.category === 'confusable_editing' ? 0 : 1);
        return scoreC(a) - scoreC(b);
      }
      return 0;
    });

    // Balance candidate order:
    // - In 'all' mixed mode, interleave English + STEM (~2:1) so STEM surfaces immediately.
    // - In STEM-only mode, round-robin interleave across focus categories (weighting primary subject 2x)
    //   so Case 09 blends Physics + Math + Lab and Case 10 blends Chemistry + Lab + Math on Episode 1!
    let blendedNew = orderedNew;
    if (useMixedPool) {
      const engNew = orderedNew.filter((it) => !isStemTier(it.tier));
      const stemNew = orderedNew.filter((it) => isStemTier(it.tier));
      if (engNew.length > 0 && stemNew.length > 0) {
        const mixed: VocabItem[] = [];
        let ei = 0;
        let si = 0;
        while (ei < engNew.length || si < stemNew.length) {
          if (ei < engNew.length) mixed.push(engNew[ei++]);
          if (ei < engNew.length) mixed.push(engNew[ei++]);
          if (si < stemNew.length) mixed.push(stemNew[si++]);
        }
        blendedNew = mixed;
      }
    } else if (useStemOnlyPool && orderedNew.length > 1) {
      const primaryOrder: string[] =
        isStemScript && !script.isEndless
          ? [...script.focusCategories, 'stem_physics', 'stem_chem', 'stem_math', 'stem_lab_cmd']
          : ['stem_math', 'stem_physics', 'stem_chem', 'stem_lab_cmd'];
      const bucketOrder = Array.from(new Set(primaryOrder));
      const buckets = new Map<string, VocabItem[]>();
      for (const cat of bucketOrder) buckets.set(cat, []);
      const overflow: VocabItem[] = [];
      for (const it of orderedNew) {
        const b = buckets.get(it.category);
        if (b) b.push(it);
        else overflow.push(it);
      }
      const activeCats = bucketOrder.filter((c) => (buckets.get(c)?.length ?? 0) > 0);
      if (activeCats.length > 1) {
        const mixed: VocabItem[] = [];
        const cursors = new Map<string, number>(activeCats.map((c) => [c, 0]));
        let progressed = true;
        while (progressed) {
          progressed = false;
          for (let idx = 0; idx < activeCats.length; idx += 1) {
            const cat = activeCats[idx];
            const list = buckets.get(cat)!;
            const takeCount = isStemScript && !script.isEndless && idx === 0 ? 2 : 1;
            for (let k = 0; k < takeCount; k += 1) {
              const cur = cursors.get(cat)!;
              if (cur < list.length) {
                mixed.push(list[cur]);
                cursors.set(cat, cur + 1);
                progressed = true;
              }
            }
          }
        }
        mixed.push(...overflow);
        blendedNew = mixed;
      }
    }

    const totalSlots =
      GAME_CONFIG.acts.investigationCount +
      GAME_CONFIG.acts.crossExamCount +
      GAME_CONFIG.acts.bossRebuttalStrikes;

    const dailyAllowance = computeDailyNewAllowance(this.state.profile, dueCards.length);
    const remainingDailyNew = Math.max(0, dailyAllowance - introducedTodayIds.size);

    const targetDue = Math.round(totalSlots * GAME_CONFIG.sprint.runMix.dueRatio);
    const targetProbes = Math.min(2, probeCandidates.length);
    const chosenDue = dueCards.slice(0, targetDue).map((d) => ({
      wordId: d.item.id,
      forcedStage: d.card.stage,
    }));

    const neededForRun = Math.max(0, totalSlots - chosenDue.length - skipVerifications.length - targetProbes);
    const desiredNew = Math.min(
      blendedNew.length,
      Math.max(
        Math.min(remainingDailyNew, Math.round(totalSlots * GAME_CONFIG.sprint.runMix.newRatio)),
        dueCards.length < 10 ? Math.min(remainingDailyNew || 18, neededForRun) : 0,
      ),
    );

    const chosenNew: PlannedSlot[] = [];
    const chosenNewItems: VocabItem[] = [...introducedTodayItems];
    for (const cand of blendedNew) {
      if (chosenNew.length >= desiredNew) break;
      if (chosenNewItems.some((prev) => this.areConfusablePair(prev, cand))) continue;
      chosenNew.push({ wordId: cand.id, forcedStage: 1 });
      chosenNewItems.push(cand);
    }

    const chosenProbes: PlannedSlot[] = shuffle(probeCandidates)
      .slice(0, targetProbes)
      .map((it) => ({ wordId: it.id, forcedStage: 2, isProbe: true }));

    const allSlots: PlannedSlot[] = [
      ...skipVerifications,
      ...chosenDue,
      ...chosenNew,
      ...chosenProbes,
    ];

    const usedIds = new Set(allSlots.map((s) => s.wordId));
    const topUpPool: VocabItem[] = [
      ...dueCards.slice(targetDue).map((d) => d.item),
      ...shuffle(fallbackReviewPool).sort((a, b) =>
        useStemOnlyPool
          ? stemPreferenceRank(a) - stemPreferenceRank(b)
          : tierRank[a.tier] - tierRank[b.tier],
      ),
      ...blendedNew,
      ...shuffle(probeCandidates),
    ];

    for (const extra of topUpPool) {
      if (allSlots.length >= totalSlots) break;
      if (usedIds.has(extra.id)) continue;
      const card = this.state.cards[extra.id];
      allSlots.push({ wordId: extra.id, forcedStage: card?.stage ?? 1 });
      usedIds.add(extra.id);
    }

    const act1Target = Math.min(GAME_CONFIG.acts.investigationCount, allSlots.length);
    const act4Target = Math.min(GAME_CONFIG.acts.bossRebuttalStrikes, Math.max(0, allSlots.length - act1Target));

    const stage1Favoured = allSlots.filter((s) => (s.forcedStage ?? 1) === 1 && !s.isSkipVerification);
    const higherFavoured = allSlots.filter((s) => (s.forcedStage ?? 1) >= 2 || s.isSkipVerification);
    const orderedPool = [...stage1Favoured, ...higherFavoured];

    const act1 = orderedPool.slice(0, act1Target).map((s) => ({ ...s, forcedStage: 1 as MasteryStage }));
    const restAfterAct1 = orderedPool.slice(act1Target);
    const act4 = [...restAfterAct1].reverse().slice(0, act4Target).map((s) => ({ ...s, forcedStage: 3 as MasteryStage }));
    const act4Ids = new Set(act4.map((s) => s.wordId));
    const act2 = restAfterAct1
      .filter((s) => !act4Ids.has(s.wordId))
      .map((s) => ({ ...s, forcedStage: 2 as MasteryStage }));

    this.actQueues = {
      investigation_scan: act1,
      cross_examination: act2,
      boss_rebuttal: act4,
    };
    this.actTotals = {
      investigation_scan: act1.length,
      cross_examination: act2.length,
      boss_rebuttal: act4.length,
    };
  }

  // ---------- Episode Lifecycle & Dialogue Flow ----------

  private resolveScript(episodeOrCaseId?: string): CaseEpisodeScript {
    if (!episodeOrCaseId) {
      return this.getNextRecommendedEpisode();
    }
    if (episodeOrCaseId === 'endless') {
      return buildEndlessEpisode(this.state.story.endlessCompletedCount + 1);
    }
    if (episodeOrCaseId === 'endless-stem') {
      return buildStemEndlessEpisode((this.state.story.stemEpisodesCompleted ?? 0) + 1);
    }
    const directEp = getEpisodeById(episodeOrCaseId);
    if (directEp) return directEp;

    const chapter = getCaseById(episodeOrCaseId);
    if (chapter) {
      const done = new Set(this.state.story.completedEpisodeIds);
      return chapter.episodes.find((ep) => !done.has(ep.id)) ?? chapter.episodes[0];
    }
    return this.getNextRecommendedEpisode();
  }

  startEpisode(episodeOrCaseId?: string, now: Date = new Date()): EpisodeStepResult {
    const script = this.resolveScript(episodeOrCaseId);
    const chapter = getCaseById(script.caseId);
    const isStemCase = Boolean(script.isStemCase || chapter?.isStemCase);

    this.suspicions.reset();
    this.mode = 'episode';
    this.activeScript = script;
    this.activeMeta = {
      caseId: script.caseId,
      caseNumber: script.caseNumber,
      caseTitleCn: chapter ? chapter.titleCn : script.titleCn,
      caseTitleEn: chapter ? chapter.titleEn : script.titleEn,
      episodeId: script.id,
      episodeNumber: script.episodeNumber,
      episodesInCase: chapter ? chapter.episodes.length : 1,
      episodeTitleCn: script.titleCn,
      episodeTitleEn: script.titleEn,
      isEndlessCommission: script.isEndless,
      isStemCase,
      backdrop: script.bg,
      partner: script.partner,
      rival: script.rival,
      focusCategories: [...script.focusCategories] as VocabCategory[],
    };

    this.actCompleted = 0;
    this.skillOptions = [];
    this.activeSkill = null;
    this.lastWordId = undefined;
    this.currentPrompt = null;
    this.lastSummary = null;

    this.partnerEmotion = 'neutral';
    this.rivalEmotion = 'smug';

    this.episodeStartedAtMs = performance.now();
    this.episodeStartedIso = now.toISOString();
    this.totalRetrievals = 0;
    this.correctCount = 0;
    this.missCount = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.overclockPct = 0;
    this.rivalMaxHp = script.rivalHp;
    this.rivalHp = script.rivalHp;
    this.objectionsLanded = 0;
    this.fastTrackedCount = 0;
    this.stagePromotions = 0;
    this.examLockedCount = 0;
    this.leechesTriggered = 0;

    this.buildPlannedEpisodeSlots(script, now);
    const plannedWordIds = [
      ...this.actQueues.investigation_scan,
      ...this.actQueues.cross_examination,
      ...this.actQueues.boss_rebuttal,
    ].map((s) => s.wordId);
    // Lazy pre-warm strictly 1-2 sprites needed for this episode!
    void this.audio.preloadWords(plannedWordIds);

    this.audio.startBgm(script.bg === 'debate' ? 'court' : 'campus');
    return this.enterDialoguePhase('dialogue_intro', script.introLines);
  }

  private enterDialoguePhase(
    phase: ActiveDialogueState['phase'],
    lines: readonly import('../types').DialogueLine[],
  ): EpisodeStepResult {
    if (!lines || lines.length === 0) {
      this.phase = phase;
      this.dialogueState = null;
      return this.exitCurrentDialogue();
    }
    this.phase = phase;
    this.currentPrompt = null;
    const first = lines[0];
    this.applySpeakerEmotion(first.speaker, first.emotion);
    this.dialogueState = {
      phase,
      lines,
      index: 0,
      currentLine: first,
      isLastLine: lines.length <= 1,
    };
    this.audio.playSfx('text_blip', 1);
    return {
      phase: this.phase,
      dialogue: this.dialogueState,
      prompt: null,
      hud: this.getHudSnapshot(),
    };
  }

  private applySpeakerEmotion(speaker: string, emotion: EmotionId): void {
    if (!this.activeMeta) return;
    if (speaker === this.activeMeta.partner) {
      this.partnerEmotion = emotion;
    } else if (speaker === this.activeMeta.rival) {
      this.rivalEmotion = emotion;
    }
  }

  advanceDialogue(): EpisodeStepResult {
    if (!this.dialogueState) {
      return {
        phase: this.phase,
        dialogue: null,
        prompt: this.currentPrompt,
        hud: this.getHudSnapshot(),
      };
    }
    const nextIdx = this.dialogueState.index + 1;
    if (nextIdx < this.dialogueState.lines.length) {
      const line = this.dialogueState.lines[nextIdx];
      this.applySpeakerEmotion(line.speaker, line.emotion);
      this.dialogueState = {
        ...this.dialogueState,
        index: nextIdx,
        currentLine: line,
        isLastLine: nextIdx >= this.dialogueState.lines.length - 1,
      };
      this.audio.playSfx('text_blip', nextIdx + 1);
      return {
        phase: this.phase,
        dialogue: this.dialogueState,
        prompt: null,
        hud: this.getHudSnapshot(),
      };
    }
    return this.exitCurrentDialogue();
  }

  skipDialogue(): EpisodeStepResult {
    return this.exitCurrentDialogue();
  }

  private exitCurrentDialogue(): EpisodeStepResult {
    const finishedPhase = this.dialogueState?.phase ?? this.phase;
    this.dialogueState = null;
    const nowMs = performance.now();

    if (finishedPhase === 'dialogue_intro') {
      this.phase = 'investigation_scan';
      this.actCompleted = 0;
      this.audio.startBgm('campus');
      const p = this.dequeueNextPrompt(nowMs);
      if (p) {
        this.currentPrompt = p;
        this.currentPromptShownAtMs = nowMs;
        return { phase: this.phase, dialogue: null, prompt: p, hud: this.getHudSnapshot(nowMs) };
      }
      return this.enterDialoguePhase('dialogue_court', this.activeScript?.courtIntroLines ?? []);
    }

    if (finishedPhase === 'dialogue_court') {
      this.phase = 'cross_examination';
      this.actCompleted = 0;
      this.audio.playSfx('desk_slam', 1);
      this.audio.startBgm('court');
      const p = this.dequeueNextPrompt(nowMs);
      if (p) {
        this.currentPrompt = p;
        this.currentPromptShownAtMs = nowMs;
        return { phase: this.phase, dialogue: null, prompt: p, hud: this.getHudSnapshot(nowMs) };
      }
      return this.enterPartnerSkillDraft(nowMs);
    }

    if (finishedPhase === 'dialogue_boss') {
      this.audio.playSfx('desk_slam', 2);
      this.audio.startBgm('boss');
      return this.enterBossAct(nowMs);
    }

    // dialogue_solved -> episode_complete
    const summary = this.finalizeEpisode();
    return {
      phase: 'episode_complete',
      dialogue: null,
      prompt: null,
      summary,
      hud: this.getHudSnapshot(nowMs),
    };
  }

  private enterPartnerSkillDraft(nowMs: number): EpisodeStepResult {
    this.phase = 'partner_skill_draft';
    this.currentPrompt = null;
    this.skillOptions = draftPartnerSkills(this.activeMeta?.partner, 3);
    return {
      phase: 'partner_skill_draft',
      dialogue: null,
      prompt: null,
      skillOptions: this.skillOptions,
      hud: this.getHudSnapshot(nowMs),
    };
  }

  choosePartnerSkill(skillId: PartnerSkillId | null): EpisodeStepResult {
    if (skillId) {
      this.activeSkill = activatePartnerSkill(skillId);
      this.audio.playSfx('relic', 3);
    }
    this.skillOptions = [];
    return this.enterDialoguePhase('dialogue_boss', this.activeScript?.bossIntroLines ?? []);
  }

  private enterBossAct(nowMs: number): EpisodeStepResult {
    if (this.suspicions.hasPending()) {
      this.phase = 'boss_redemption';
    } else if (this.actQueues.boss_rebuttal.length > 0) {
      this.phase = 'boss_rebuttal';
    } else {
      return this.enterDialoguePhase('dialogue_solved', this.activeScript?.solvedLines ?? []);
    }
    this.actCompleted = 0;
    const p = this.dequeueNextPrompt(nowMs);
    if (!p) {
      return this.enterDialoguePhase('dialogue_solved', this.activeScript?.solvedLines ?? []);
    }
    this.currentPrompt = p;
    this.currentPromptShownAtMs = nowMs;
    return { phase: this.phase, dialogue: null, prompt: p, hud: this.getHudSnapshot(nowMs) };
  }

  // ---------- Prompt Dequeue & Answer Evaluation ----------

  private dequeueNextPrompt(nowMs: number): GamePrompt | null {
    // Inject due Suspicion Clues (+30s / +2m) inside Act 1 & Act 2
    if (this.phase === 'investigation_scan' || this.phase === 'cross_examination') {
      const sEntry = this.suspicions.peekDueEntry(this.totalRetrievals, nowMs, this.lastWordId);
      if (sEntry) {
        const item = this.bankById.get(sEntry.wordId);
        if (item) {
          const card = this.getCard(item.id);
          const format = choosePromptFormat(item, sEntry.stageAtMiss, {
            muted: this.state.profile.muted,
            suspicionStep: sEntry.step,
            clearedStage2: card.stage2FormatsCleared,
          });
          return buildGamePrompt({
            item,
            card,
            stage: sEntry.stageAtMiss,
            format,
            phase: this.phase,
            distractors: this.distractors,
            muted: this.state.profile.muted,
            showCnGlossInStage2: this.state.profile.showCnGlossInStage2,
            activeSkill: this.activeSkill,
            isSuspicionRetry: true,
            suspicionStep: sEntry.step,
          });
        }
      }
    }

    // Act 4A: Clear every remaining Suspicion Clue before Final Rebuttal Strikes
    if (this.phase === 'boss_redemption') {
      const sEntry = this.suspicions.peekNextFinalSweep(this.lastWordId);
      if (sEntry) {
        const item = this.bankById.get(sEntry.wordId);
        if (item) {
          const card = this.getCard(item.id);
          const stage: MasteryStage = sEntry.stageAtMiss === 1 ? 2 : sEntry.stageAtMiss;
          const format = choosePromptFormat(item, stage, {
            muted: this.state.profile.muted,
            suspicionStep: 3,
            clearedStage2: card.stage2FormatsCleared,
          });
          return buildGamePrompt({
            item,
            card,
            stage,
            format,
            phase: 'boss_redemption',
            distractors: this.distractors,
            muted: this.state.profile.muted,
            showCnGlossInStage2: this.state.profile.showCnGlossInStage2,
            activeSkill: this.activeSkill,
            isSuspicionRetry: true,
            suspicionStep: 3,
          });
        }
      }
      this.phase = 'boss_rebuttal';
      this.actCompleted = 0;
    }

    // Regular Act queues
    if (
      this.phase === 'investigation_scan' ||
      this.phase === 'cross_examination' ||
      this.phase === 'boss_rebuttal'
    ) {
      const slot = this.actQueues[this.phase].shift();
      if (slot) {
        const item = this.bankById.get(slot.wordId);
        if (item) {
          const card = this.getCard(item.id);
          const stage: MasteryStage = slot.forcedStage ?? card.stage;
          const audioRatio =
            this.isActiveStemEpisode() || isStemTier(item.tier)
              ? GAME_CONFIG.acts.stemAudioOnlyRatioInAct1
              : GAME_CONFIG.acts.audioOnlyRatioInAct1;
          const preferAudio =
            this.phase === 'investigation_scan' &&
            stage === 1 &&
            Math.random() < audioRatio;
          const format = choosePromptFormat(item, stage, {
            muted: this.state.profile.muted,
            preferAudio,
            preferBossFormat: this.phase === 'boss_rebuttal',
            clearedStage2: card.stage2FormatsCleared,
          });
          return buildGamePrompt({
            item,
            card,
            stage,
            format,
            phase: this.phase,
            distractors: this.distractors,
            muted: this.state.profile.muted,
            showCnGlossInStage2: this.state.profile.showCnGlossInStage2,
            activeSkill: this.activeSkill,
            isSkipVerification: slot.isSkipVerification,
            isProbe: slot.isProbe,
          });
        }
      }
    }

    return null;
  }

  private recordDailyNewIfFresh(wordId: string, card: LearnerCard, now: Date): void {
    if (card.reviewCount > 0) return;
    const today = toIsoDate(now);
    const list = this.state.profile.dailyNewIntroduced[today] ?? [];
    if (!list.includes(wordId)) {
      list.push(wordId);
      this.state.profile.dailyNewIntroduced[today] = list;
    }
  }

  private computeRivalDamage(isCrit: boolean): number {
    if (this.rivalHp <= 0) return 0;

    if (this.phase === 'cross_examination') {
      const totalCross = Math.max(1, this.actTotals.cross_examination);
      const reserveForBoss = Math.max(15, Math.round(this.rivalMaxHp * 0.28));
      const baseDmg = Math.max(3, Math.round((this.rivalMaxHp * 0.65) / totalCross));
      const dmg = isCrit ? Math.round(baseDmg * 1.25) : baseDmg;
      return Math.max(0, Math.min(dmg, Math.max(0, this.rivalHp - reserveForBoss)));
    }

    if (this.phase === 'boss_redemption') {
      const remainingTotal = Math.max(
        1,
        this.suspicions.pendingCount() + this.actQueues.boss_rebuttal.length + 1,
      );
      const reserveForStrikes = this.actQueues.boss_rebuttal.length > 0 ? 12 : 0;
      const dmg = Math.max(3, Math.floor(this.rivalHp / remainingTotal));
      return Math.max(0, Math.min(dmg, Math.max(0, this.rivalHp - reserveForStrikes)));
    }

    if (this.phase === 'boss_rebuttal') {
      const remainingAfterThis = this.actQueues.boss_rebuttal.length + this.suspicions.pendingCount();
      if (remainingAfterThis <= 0) {
        return this.rivalHp; // Guaranteed knockout on final TAKE THAT! strike
      }
      return Math.max(4, Math.ceil(this.rivalHp / (remainingAfterThis + 1)));
    }

    return 0;
  }

  private evaluateOutcome(params: {
    correct: boolean;
    rtMs: number;
    usedHint: boolean;
    wrongKeyForConfusion?: string;
    wrongWhyText?: string;
    softUsWarning?: AnswerEvaluation['softUsSpellingWarning'];
  }): AnswerEvaluation {
    const prompt = this.currentPrompt;
    if (!prompt) throw new Error('No active prompt to evaluate.');

    const now = new Date();
    const nowMs = performance.now();
    const rtMs = Math.max(150, Math.round(params.rtMs));
    const item = prompt.item;
    let card = this.getCard(item.id, now);
    const wasFresh = card.reviewCount === 0;

    this.recordDailyNewIfFresh(item.id, card, now);
    this.totalRetrievals += 1;
    this.lastWordId = item.id;
    this.quipSeed += 1;

    const recallSucceeded = params.correct || Boolean(params.softUsWarning);
    const wasInSuspicion = this.suspicions.has(item.id);
    const rating = mapTelemetryToRating({
      correct: recallSucceeded,
      rtMs,
      timeBudgetMs: prompt.timeBudgetMs,
      usedHint: params.usedHint,
      recoveredFromMissInRun: wasInSuspicion,
      softUsSpelling: Boolean(params.softUsWarning),
    });

    let velocityFastTracked = false;
    if (
      recallSucceeded &&
      !params.softUsWarning &&
      wasFresh &&
      prompt.stage === 1 &&
      !params.usedHint &&
      rtMs < GAME_CONFIG.timing.velocityFastTrackStage1Ms &&
      rtMs > GAME_CONFIG.timing.antiMashFloorMs
    ) {
      velocityFastTracked = true;
      this.fastTrackedCount += 1;
    }

    let shieldAbsorbed = false;
    let enteredSuspicion = false;
    let suspicionCleared = false;
    let triggerLeechCard = false;
    let pointsDelta = 0;
    let isCrit = false;
    let rivalDamage = 0;
    let callout: CourtCalloutKind = 'EVIDENCE!';

    const partnerId = this.activeMeta?.partner ?? 'weilin';
    const rivalId = this.activeMeta?.rival ?? 'marcus';

    if (recallSucceeded) {
      this.correctCount += 1;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      isCrit = rating === 4 || velocityFastTracked;

      const basePts = GAME_CONFIG.scoring.baseByStage[prompt.stage];
      const comboMult = Math.min(
        GAME_CONFIG.scoring.maxComboMultiplier,
        1 + Math.floor(this.combo / 3) * 0.5,
      );
      const skillMult = getSkillScoreMultiplier(
        this.activeSkill,
        Boolean(prompt.audioOnly),
        prompt.stage,
      );
      pointsDelta = Math.round(
        basePts * comboMult * (isCrit ? GAME_CONFIG.scoring.critBonusMultiplier : 1) * skillMult,
      );
      this.score += pointsDelta;
      this.overclockPct = Math.min(
        100,
        this.overclockPct +
          (isCrit ? GAME_CONFIG.scoring.overclockPerCrit : GAME_CONFIG.scoring.overclockPerHit),
      );

      if (wasInSuspicion) {
        const sOut = this.suspicions.recordSuccess(
          item.id,
          this.totalRetrievals,
          nowMs,
          this.phase === 'boss_redemption',
        );
        suspicionCleared = sOut.purged;
      }

      if (this.phase === 'cross_examination') {
        this.objectionsLanded += 1;
        callout = isCrit ? 'CRITICAL OBJECTION!' : 'OBJECTION!';
      } else if (this.phase === 'boss_redemption') {
        callout = 'CLUE CLEARED!';
      } else if (this.phase === 'boss_rebuttal') {
        this.objectionsLanded += 1;
        callout = 'TAKE THAT!';
      } else {
        callout = 'EVIDENCE!';
      }

      rivalDamage = this.computeRivalDamage(isCrit);
      this.rivalHp = Math.max(0, this.rivalHp - rivalDamage);

      if (!prompt.isSuspicionRetry) {
        this.actCompleted += 1;
      }
    } else {
      this.missCount += 1;
      callout = 'HOLD IT!';
      if (params.wrongKeyForConfusion) {
        card = recordConfusion(card, params.wrongKeyForConfusion);
      }
      shieldAbsorbed = tryConsumeRedPenShield(this.activeSkill);
      if (!shieldAbsorbed) this.combo = 0;
      this.overclockPct = Math.max(0, this.overclockPct - 18);

      const missOut = this.suspicions.recordMiss(
        item.id,
        item.headword,
        prompt.stage,
        card.fsrs.lapses + 1,
        this.totalRetrievals,
        nowMs,
      );
      enteredSuspicion = true;
      triggerLeechCard = missOut.triggerLeech;
      if (triggerLeechCard) this.leechesTriggered += 1;
      if (!prompt.isSuspicionRetry) this.actCompleted += 1;
    }

    // Update FSRS-5 macro schedule
    let stagePromotedTo: MasteryStage | undefined;
    let examLockedNow = false;
    if (!prompt.isSuspicionRetry || !recallSucceeded || suspicionCleared) {
      const reviewed = reviewLearnerCard(card, {
        profile: this.state.profile,
        rating,
        rtMs,
        format: prompt.format,
        now,
        velocityFastTrack: velocityFastTracked,
      });
      this.state.cards[item.id] = reviewed.card;
      stagePromotedTo = reviewed.stagePromotedTo;
      examLockedNow = reviewed.examLockedNow;
      if (stagePromotedTo) this.stagePromotions += 1;
      if (examLockedNow) this.examLockedCount += 1;
    } else {
      this.state.cards[item.id] = card;
    }

    recordDailyWordActivity(this.state, {
      wordId: item.id,
      isNew: wasFresh,
      correct: recallSucceeded,
      isSpellingPass: recallSucceeded && prompt.inputMode === 'production',
      examLockedNow,
      now,
    });

    // Expressive quips & live portrait emotions
    const trigger = !recallSucceeded
      ? 'onMiss'
      : this.rivalHp === 0 && this.phase === 'boss_rebuttal'
        ? 'onBossDefeat'
        : this.phase === 'cross_examination' || this.phase === 'boss_rebuttal'
          ? isCrit
            ? 'onFastCrit'
            : 'onObjection'
          : isCrit
            ? 'onFastCrit'
            : 'onHit';

    const partnerQuip = pickCharacterQuip(partnerId, trigger, this.quipSeed);
    const rivalQuip = pickCharacterQuip(rivalId, trigger, this.quipSeed + 1);
    this.partnerEmotion = partnerQuip.emotion;
    this.rivalEmotion = rivalQuip.emotion;

    // Dramatic Courtroom & Dual-Coding UK Audio feedback
    if (recallSucceeded) {
      if (this.phase === 'boss_rebuttal') {
        this.audio.playSfx(this.rivalHp === 0 ? 'case_solved' : 'take_that', this.combo);
      } else if (this.phase === 'cross_examination' || this.phase === 'boss_redemption') {
        this.audio.playSfx('objection', this.combo);
      } else {
        this.audio.playSfx(isCrit ? 'crit' : 'clue_lock', this.combo);
      }
      if (prompt.stage >= 2) {
        void this.audio.playWord(item.id, item.headword);
      }
    } else {
      this.audio.playSfx('miss_shock', 1);
      void this.audio.playWord(item.id, item.headword);
    }

    void this.storage.saveState(this.state);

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
      rating,
      rtMs,
      pointsDelta,
      combo: this.combo,
      isCrit,
      velocityFastTracked,
      shieldAbsorbed,
      enteredSuspicion,
      suspicionCleared,
      triggerLeechCard,
      leechItem: triggerLeechCard ? item : undefined,
      correctDisplay,
      explanation,
      ukAudioWordId: item.id,
      stagePromotedTo,
      examLockedNow,
      rivalDamage,
      callout,
      partnerQuip,
      rivalQuip,
    };
  }

  submitChoiceAnswer(
    choiceId: string,
    opts?: { rtMs?: number; usedHint?: boolean },
  ): AnswerEvaluation {
    const prompt = this.currentPrompt;
    if (!prompt || prompt.inputMode !== 'choice' || !prompt.choices) {
      throw new Error('Active prompt does not accept choice input.');
    }
    const rtMs = opts?.rtMs ?? (performance.now() - this.currentPromptShownAtMs);
    const picked = prompt.choices.find((c) => c.id === choiceId);
    const correct = Boolean(picked?.isCorrect);

    return this.evaluateOutcome({
      correct,
      rtMs,
      usedHint: Boolean(opts?.usedHint),
      wrongKeyForConfusion: !correct ? (picked?.wordId ?? picked?.label) : undefined,
      wrongWhyText: !correct ? picked?.whyWrong : undefined,
    });
  }

  submitProductionAnswer(
    rawText: string,
    opts?: { rtMs?: number; usedHint?: boolean },
  ): AnswerEvaluation {
    const prompt = this.currentPrompt;
    if (!prompt || prompt.inputMode !== 'production') {
      throw new Error('Active prompt does not accept production input.');
    }
    const rtMs = opts?.rtMs ?? (performance.now() - this.currentPromptShownAtMs);
    const expected = prompt.expectedAnswer ?? prompt.item.headword;
    const accepted = prompt.acceptedForms ?? [expected];
    const check = checkSpellingAttempt(rawText, prompt.item, expected, accepted, this.ukUsVariants);

    return this.evaluateOutcome({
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

  submitTimeout(): AnswerEvaluation {
    const prompt = this.currentPrompt;
    if (!prompt) throw new Error('No active prompt for timeout.');
    return this.evaluateOutcome({
      correct: false,
      rtMs: prompt.timeBudgetMs,
      usedHint: false,
      wrongWhyText: '思考超时 — 已记入迷雾疑点，稍后复查清零！',
    });
  }

  swiftSkipCurrent(): {
    skippedWordId: string;
    headword: string;
    nextStep: EpisodeStepResult;
  } | null {
    const prompt = this.currentPrompt;
    if (!prompt || prompt.stage !== 1 || prompt.isSuspicionRetry) return null;

    const now = new Date();
    const card = this.getCard(prompt.wordId, now);
    this.state.cards[prompt.wordId] = applySkipPendingVerify(card, now);
    this.actCompleted += 1;
    void this.storage.saveState(this.state);

    const nextStep = this.advanceAfterFeedback();
    return { skippedWordId: prompt.wordId, headword: prompt.item.headword, nextStep };
  }

  acknowledgeLeechCard(wordId: string): void {
    this.suspicions.markLeechShown(wordId);
  }

  advanceAfterFeedback(): EpisodeStepResult {
    const nowMs = performance.now();

    const nextInAct = this.dequeueNextPrompt(nowMs);
    if (nextInAct) {
      this.currentPrompt = nextInAct;
      this.currentPromptShownAtMs = nowMs;
      return { phase: this.phase, dialogue: null, prompt: nextInAct, hud: this.getHudSnapshot(nowMs) };
    }

    if (this.phase === 'investigation_scan') {
      return this.enterDialoguePhase('dialogue_court', this.activeScript?.courtIntroLines ?? []);
    }

    if (this.phase === 'cross_examination') {
      return this.enterPartnerSkillDraft(nowMs);
    }

    if (this.phase === 'boss_redemption') {
      if (this.actQueues.boss_rebuttal.length > 0) {
        this.phase = 'boss_rebuttal';
        this.actCompleted = 0;
        const p = this.dequeueNextPrompt(nowMs);
        if (p) {
          this.currentPrompt = p;
          this.currentPromptShownAtMs = nowMs;
          return { phase: this.phase, dialogue: null, prompt: p, hud: this.getHudSnapshot(nowMs) };
        }
      }
    }

    if (this.phase === 'boss_rebuttal' && this.suspicions.hasPending()) {
      this.phase = 'boss_redemption';
      this.actCompleted = 0;
      const p = this.dequeueNextPrompt(nowMs);
      if (p) {
        this.currentPrompt = p;
        this.currentPromptShownAtMs = nowMs;
        return { phase: this.phase, dialogue: null, prompt: p, hud: this.getHudSnapshot(nowMs) };
      }
    }

    // Rival broken -> celebratory solved epilogue!
    this.rivalHp = 0;
    this.rivalEmotion = 'shocked';
    this.partnerEmotion = 'excited';
    this.audio.playSfx('case_solved', 5);
    return this.enterDialoguePhase('dialogue_solved', this.activeScript?.solvedLines ?? []);
  }

  private finalizeEpisode(): EpisodeSummary {
    const endedNow = new Date();
    const script = this.activeScript!;
    const meta = this.activeMeta!;

    const durationMs = Math.max(1000, Math.round(performance.now() - this.episodeStartedAtMs));
    const minutes = Math.max(0.1, durationMs / 60_000);
    const arpm = Number((this.totalRetrievals / minutes).toFixed(1));
    const accuracy =
      this.totalRetrievals > 0 ? Number((this.correctCount / this.totalRetrievals).toFixed(3)) : 0;

    this.phase = 'episode_complete';
    this.currentPrompt = null;
    this.dialogueState = null;

    // 1. Update Story Progress, Case unlocks & Partner Bond XP
    const prevSolved = new Set(getSolvedCaseIds(this.state.story.completedEpisodeIds));
    const isStemRun = Boolean(script.isStemCase) || this.state.profile.studyScope === 'stem';
    if (script.isEndless) {
      this.state.story.endlessCompletedCount += 1;
    } else if (!this.state.story.completedEpisodeIds.includes(script.id)) {
      this.state.story.completedEpisodeIds.push(script.id);
    }
    if (isStemRun) {
      this.state.story.stemEpisodesCompleted = (this.state.story.stemEpisodesCompleted ?? 0) + 1;
    }

    const nextSolved = getSolvedCaseIds(this.state.story.completedEpisodeIds);
    const nextEnglishSolved = getSolvedEnglishCaseIds(this.state.story.completedEpisodeIds);
    const nextStemSolved = getSolvedStemCaseIds(this.state.story.completedEpisodeIds);
    this.state.story.solvedCaseIds = nextSolved;
    this.state.story.stemCasesSolved = nextStemSolved.length;
    const caseJustSolved = !script.isEndless && !prevSolved.has(script.caseId) && nextSolved.includes(script.caseId);
    this.state.story.currentCaseIndex = Math.min(ENGLISH_CASES.length, nextEnglishSolved.length);

    this.state.story.totalObjections += this.objectionsLanded;
    if (this.missCount === 0 && this.totalRetrievals > 0) {
      this.state.story.perfectEpisodes += 1;
    }
    this.state.story.bestCombo = Math.max(this.state.story.bestCombo, this.maxCombo);
    this.state.story.totalCluesCleared += this.suspicions.getPurgedCount();

    const partnerId = meta.partner;
    const prevXp = this.state.story.bondXp[partnerId] ?? 0;
    const bondLevelBefore = getCharacterBondMilestone(partnerId, prevXp).level;
    const bondXpGained =
      script.rewardBondXp + (this.missCount === 0 ? GAME_CONFIG.scoring.bondXpPerPerfectBonus : 0);
    const nextXp = prevXp + bondXpGained;
    this.state.story.bondXp[partnerId] = nextXp;
    const bondLevelAfter = getCharacterBondMilestone(partnerId, nextXp).level;
    const bondLeveledUp = bondLevelAfter > bondLevelBefore;
    if (bondLeveledUp) {
      this.audio.playSfx('bond_up', bondLevelAfter);
    }

    // 2. Evaluate newly unlocked collectible Singapore badges
    const badgeSnap = this.buildBadgeProgressSnapshot();
    const newlyUnlockedBadges: BadgeDef[] = evaluateNewBadges(
      badgeSnap,
      this.state.story.unlockedBadges,
    );
    let badgeCoins = 0;
    for (const b of newlyUnlockedBadges) {
      this.state.story.unlockedBadges.push(b.id);
      badgeCoins += b.rewardCoins;
    }

    const coinsEarned = script.rewardCoins + (caseJustSolved ? 40 : 0) + badgeCoins;
    this.state.story.campusCoins += coinsEarned;

    // 3. Update Daily Streak, Daily Study Log & Session Log
    const today = toIsoDate(endedNow);
    touchDailyActiveStreak(this.state.profile, today);
    recordDailySessionFinished(this.state, durationMs, endedNow);
    this.state.profile.totalRunsCompleted += 1;
    this.state.profile.totalRetrievals += this.totalRetrievals;

    const log: SessionLog = {
      id: `ep_${endedNow.getTime()}_${Math.floor(Math.random() * 1000)}`,
      caseId: script.caseId,
      episodeId: script.id,
      startedAt: this.episodeStartedIso,
      endedAt: endedNow.toISOString(),
      durationMs,
      retrievals: this.totalRetrievals,
      correct: this.correctCount,
      arpm,
      score: this.score,
      maxCombo: this.maxCombo,
      bossCleared: true,
      wordsMastered: this.examLockedCount,
      leechesTriggered: this.leechesTriggered,
    };
    this.state.sessions.push(log);
    void this.storage.saveState(this.state);

    const summary: EpisodeSummary = {
      caseId: script.caseId,
      episodeId: script.id,
      caseTitleCn: meta.caseTitleCn,
      episodeTitleCn: meta.episodeTitleCn,
      isEndlessCommission: script.isEndless,
      isStemCase: meta.isStemCase,
      caseJustSolved,
      durationMs,
      retrievals: this.totalRetrievals,
      correct: this.correctCount,
      accuracy,
      arpm,
      score: this.score,
      maxCombo: this.maxCombo,
      objectionsLanded: this.objectionsLanded,
      cluesCleared: this.suspicions.getPurgedCount(),
      fastTrackedCount: this.fastTrackedCount,
      stagePromotions: this.stagePromotions,
      examLockedCount: this.examLockedCount,
      leechesCount: this.leechesTriggered,
      missedWordIds: this.suspicions.getAllMissedWordIds(),
      partnerId,
      bondXpGained,
      bondLevelBefore,
      bondLevelAfter,
      bondLeveledUp,
      coinsEarned,
      newlyUnlockedBadges,
    };
    this.lastSummary = summary;
    this.audio.startBgm('campus');
    return summary;
  }

  abandonEpisode(): void {
    this.currentPrompt = null;
    this.dialogueState = null;
    this.mode = 'hub';
    this.phase = 'dialogue_intro';
    this.suspicions.reset();
    this.audio.startBgm('campus');
    void this.storage.saveState(this.state);
  }

  getHudSnapshot(nowMs: number = performance.now()): EpisodeHudSnapshot {
    const meta = PHASE_LABELS[this.phase];
    const actTotal =
      this.phase === 'investigation_scan' ||
      this.phase === 'cross_examination' ||
      this.phase === 'boss_rebuttal'
        ? Math.max(1, this.actTotals[this.phase])
        : this.phase === 'boss_redemption'
          ? Math.max(1, this.suspicions.pendingCount() + this.suspicions.getPurgedCount())
          : 1;

    const backdrop: BackdropId = this.activeMeta?.backdrop ?? 'campus';
    const partner: CharacterId = this.activeMeta?.partner ?? 'weilin';
    const rival: CharacterId = this.activeMeta?.rival ?? 'marcus';

    return {
      mode: this.mode,
      phase: this.phase,
      actNumber: meta.act,
      actLabelCn: meta.cn,
      actLabelEn: meta.en,
      backdrop,
      partner,
      partnerEmotion: this.partnerEmotion,
      rival,
      rivalEmotion: this.rivalEmotion,
      actPromptIndex: Math.min(actTotal, this.actCompleted + (this.currentPrompt ? 1 : 0)),
      actPromptTotal: actTotal,
      totalRetrievals: this.totalRetrievals,
      correctCount: this.correctCount,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      overclockPct: this.overclockPct,
      rivalHp: this.rivalHp,
      rivalMaxHp: this.rivalMaxHp,
      suspicions: this.suspicions.getHudItems(this.totalRetrievals, nowMs),
      activeSkill: this.activeSkill ? { ...this.activeSkill } : null,
      episodeMeta: this.activeMeta ? { ...this.activeMeta } : null,
      muted: this.audio.isMuted(),
      bgmMuted: this.audio.isBgmMuted(),
      bgmPreset: this.getBgmPreset(),
      showCnGlossInStage2: Boolean(this.state.profile.showCnGlossInStage2),
      stageCollapsed: Boolean(this.state.profile.stageCollapsed),
      audioMode: this.audio.getAudioMode(),
      mappedClipCount: this.audio.getMappedClipCount(),
      isSandboxed: this.storage.getIsSandboxed(),
      storageBackend: this.storage.getBackendKind(),
      elapsedMs:
        this.episodeStartedAtMs > 0 ? Math.max(0, Math.round(nowMs - this.episodeStartedAtMs)) : 0,
    };
  }
}
