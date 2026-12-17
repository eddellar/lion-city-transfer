import { GAME_CONFIG } from '../config';
import { AudioEngine } from '../engine/audio';
import { checkSpellingAttempt, generateLetterTiles } from '../engine/bre-spelling';
import { evaluateDiagnostic } from '../engine/diagnostic';
import {
  computeMaxIntervalDays,
  createInitialLearnerCard,
  mapTelemetryToRating,
  reviewLearnerCard,
} from '../engine/fsrs';
import { SuspicionQueue } from '../engine/quarantine';
import {
  buildProgressiveSpellingMask,
  gradeManualSpelling,
  gradeRemediationSpelling,
} from '../engine/spelling-diff';
import {
  createDefaultProfile,
  createEmptyPersistedState,
  normalizePersistedState,
  StorageService,
} from '../engine/storage';
import {
  BGM_PRESETS,
  DEFAULT_BGM_PRESET,
  type BgmPresetId,
  type DiagnosticResponse,
  type OmGameBridge,
  type OmSelfTestResult,
  type PartnerSkillId,
  type PriorityTier,
  type SprintTrack,
  type StemSubjectFilter,
  type StemTier,
  type StudyScope,
  type UkUsVariantsData,
  type VocabCategory,
  type VocabItem,
} from '../types';
import {
  buildDailyStatsSnapshot,
  recordDailyWordActivity,
} from '../engine/daily-stats';
import { EpisodeController, getEffectiveTierOrder, isStemTier } from './episode-controller';
import {
  activatePartnerSkill,
  getSkillBonusTimerMs,
  getSkillScoreMultiplier,
  tryConsumeKopiCue,
} from './partner-skills';
import { buildGamePrompt, refreshPromptCnHint } from './prompts';
import { ReviewController } from './review-controller';

export interface OmBridgeHooks {
  controller: EpisodeController;
  reviewController?: ReviewController;
  ukUsVariants: UkUsVariantsData;
  onActionStartEpisode?: (episodeOrCaseId?: string) => void;
  onActionStartDiagnostic?: () => void;
  onActionOpenHub?: () => void;
  onActionOpenReview?: () => void;
  onActionRefreshUi?: () => void;
  onActionChooseSkill?: (id: PartnerSkillId | null) => void;
}

declare global {
  interface Window {
    __omGame?: OmGameBridge;
  }
}

/**
 * Registers OpenGame-compatible `window.__omGame` QA bridge.
 * Strictly keeps `getState()` under 4 KiB (never serializes the 2,150-word bank).
 */
export function registerOmGameBridge(hooks: OmBridgeHooks): OmGameBridge {
  const { controller, ukUsVariants } = hooks;

  const getState = (): Record<string, unknown> => {
    const hud = controller.getHudSnapshot();
    const prompt = controller.getCurrentPrompt();
    const dlg = controller.getCurrentDialogue();
    const metrics = controller.getHubMetrics();

    return {
      app: 'lion-city-transfer',
      version: GAME_CONFIG.version,
      manualAdvance: GAME_CONFIG.timing.manualAdvance,
      timersEnabled: GAME_CONFIG.timing.timersEnabled,
      mode: hud.mode,
      phase: hud.phase,
      actNumber: hud.actNumber,
      backdrop: hud.backdrop,
      partner: hud.partner,
      rival: hud.rival,
      episodeId: hud.episodeMeta?.episodeId ?? null,
      isStemCase: hud.episodeMeta?.isStemCase ?? false,
      score: hud.score,
      combo: hud.combo,
      rivalHp: hud.rivalHp,
      rivalMaxHp: hud.rivalMaxHp,
      suspicionCount: hud.suspicions.length,
      activeSkill: hud.activeSkill?.id ?? null,
      muted: hud.muted,
      bgmMuted: hud.bgmMuted,
      bgmPreset: hud.bgmPreset,
      showCnGlossInStage2: hud.showCnGlossInStage2,
      stageCollapsed: hud.stageCollapsed,
      audioMode: hud.audioMode,
      mappedClipCount: hud.mappedClipCount,
      isSandboxed: hud.isSandboxed,
      storageBackend: hud.storageBackend,
      track: controller.getPersistedState().profile.track,
      includeBridge: metrics.includeBridge,
      studyScope: metrics.studyScope,
      stemFilter: metrics.stemFilter,
      activePoolTotal: metrics.activePoolTotal,
      englishPoolTotal: metrics.englishPoolTotal,
      stemPoolTotal: metrics.stemPoolTotal,
      casesSolved: metrics.casesSolvedCount,
      stemCasesSolved: metrics.stemCasesSolvedCount,
      episodesCompleted: metrics.episodesCompletedCount,
      reviewSessionsCompleted: controller.getPersistedState().story.reviewSessionsCompleted ?? 0,
      spellingCorrectTotal: controller.getPersistedState().story.spellingCorrectTotal ?? 0,
      todayUniqueWords: metrics.todayUniqueWords,
      todayDailyGoal: metrics.todayDailyGoal,
      reviewActiveMode: hooks.reviewController?.getActiveMode() ?? null,
      campusCoins: metrics.campusCoins,
      badgesUnlocked: metrics.unlockedBadgeIds.length,
      dialogueIndex: dlg ? dlg.index : null,
      currentPrompt: prompt
        ? {
            uid: prompt.uid,
            wordId: prompt.wordId,
            stage: prompt.stage,
            format: prompt.format,
            inputMode: prompt.inputMode,
            choiceCount: prompt.choices?.length ?? 0,
            isSuspicionRetry: prompt.isSuspicionRetry,
          }
        : null,
    };
  };

  const getStats = (): Record<string, unknown> => {
    const profile = controller.getPersistedState().profile;
    const metrics = controller.getHubMetrics();
    return {
      version: GAME_CONFIG.version,
      sprintMode: profile.sprintMode,
      track: profile.track,
      includeBridge: metrics.includeBridge,
      studyScope: metrics.studyScope,
      stemFilter: metrics.stemFilter,
      showCnGlossInStage2: metrics.showCnGlossInStage2,
      totalBankItems: metrics.totalBankItems,
      activePoolTotal: metrics.activePoolTotal,
      englishPoolTotal: metrics.englishPoolTotal,
      stemPoolTotal: metrics.stemPoolTotal,
      tierBreakdown: metrics.tierBreakdown,
      stemBreakdown: metrics.stemBreakdown,
      examLockedCount: metrics.examLockedCount,
      dueNowCount: metrics.dueNowCount,
      leechCount: metrics.leechCount,
      casesSolvedCount: metrics.casesSolvedCount,
      englishCasesSolvedCount: metrics.englishCasesSolvedCount,
      stemCasesSolvedCount: metrics.stemCasesSolvedCount,
      stemEpisodesCompletedCount: metrics.stemEpisodesCompletedCount,
      episodesCompletedCount: metrics.episodesCompletedCount,
      reviewSessionsCompleted: controller.getPersistedState().story.reviewSessionsCompleted ?? 0,
      spellingCorrectTotal: controller.getPersistedState().story.spellingCorrectTotal ?? 0,
      todayUniqueWords: metrics.todayUniqueWords,
      todayNewWords: metrics.todayNewIntroduced,
      todayReviewedWords: metrics.todayReviewedWords,
      todaySpelledWords: metrics.todaySpelledWords,
      todayDailyGoal: metrics.todayDailyGoal,
      weekTotalWords: metrics.weekTotalWords,
      longestStreakDays: metrics.longestStreakDays,
      campusCoins: metrics.campusCoins,
      unlockedBadgesCount: metrics.unlockedBadgeIds.length,
      storageBackend: metrics.storageBackend,
      audioMode: metrics.audioMode,
      mappedClipCount: metrics.mappedClipCount,
      bgmPreset: metrics.bgmPreset,
    };
  };

  const sendAction = (action: { type: string; payload?: unknown }): Record<string, unknown> => {
    const type = action?.type;

    if (type === 'start_episode' || type === 'start_run') {
      const targetId = typeof action.payload === 'string' ? action.payload : undefined;
      if (hooks.onActionStartEpisode) hooks.onActionStartEpisode(targetId);
      else controller.startEpisode(targetId);
      return { ok: true, state: getState() };
    }

    if (type === 'advance_dialogue') {
      controller.advanceDialogue();
      hooks.onActionRefreshUi?.();
      return { ok: true, state: getState() };
    }

    if (type === 'skip_dialogue') {
      controller.skipDialogue();
      hooks.onActionRefreshUi?.();
      return { ok: true, state: getState() };
    }

    if (type === 'start_diagnostic') {
      hooks.onActionStartDiagnostic?.();
      return { ok: true, state: getState() };
    }

    if (type === 'open_hub' || type === 'open_dashboard') {
      hooks.reviewController?.cancelActiveSession();
      controller.abandonEpisode();
      hooks.onActionOpenHub?.();
      return { ok: true, state: getState() };
    }

    if (type === 'open_review') {
      controller.abandonEpisode();
      controller.setMode('review');
      hooks.onActionOpenReview?.();
      return { ok: true, state: getState() };
    }

    if (type === 'toggle_mute') {
      const next = !controller.getHudSnapshot().muted;
      void controller.setMuted(next);
      hooks.onActionRefreshUi?.();
      return { ok: true, muted: next };
    }

    if (type === 'toggle_bgm') {
      const next = !controller.getHudSnapshot().bgmMuted;
      void controller.setBgmMuted(next);
      hooks.onActionRefreshUi?.();
      return { ok: true, bgmMuted: next, bgmPreset: controller.getBgmPreset(), state: getState() };
    }

    if (type === 'set_bgm_preset') {
      const preset = action.payload as BgmPresetId;
      const validIds = new Set<string>(BGM_PRESETS.map((p) => p.id));
      if (typeof preset === 'string' && validIds.has(preset)) {
        void controller.setBgmPreset(preset);
        hooks.onActionRefreshUi?.();
        return { ok: true, bgmPreset: controller.getBgmPreset(), state: getState() };
      }
      return { ok: false, error: `Invalid bgmPreset: ${String(action.payload)}` };
    }

    if (type === 'set_daily_word_goal') {
      const goal = Number(action.payload);
      if (Number.isFinite(goal) && goal > 0) {
        void controller.setDailyWordGoal(goal);
        hooks.onActionRefreshUi?.();
        return { ok: true, dailyWordGoal: controller.getDailyWordGoal(), state: getState() };
      }
      return { ok: false, error: `Invalid dailyWordGoal: ${String(action.payload)}` };
    }

    if (type === 'set_track') {
      const nextTrack = action.payload as SprintTrack;
      if (nextTrack === 'A' || nextTrack === 'B' || nextTrack === 'C') {
        void controller.setTrack(nextTrack);
        hooks.onActionRefreshUi?.();
        return { ok: true, state: getState() };
      }
      return { ok: false, error: `Invalid track: ${String(action.payload)}` };
    }

    if (type === 'set_include_bridge') {
      void controller.setIncludeBridge(Boolean(action.payload));
      hooks.onActionRefreshUi?.();
      return { ok: true, state: getState() };
    }

    if (type === 'set_study_scope') {
      const nextScope = action.payload as StudyScope;
      if (nextScope === 'english' || nextScope === 'stem' || nextScope === 'all') {
        void controller.setStudyScope(nextScope);
        hooks.onActionRefreshUi?.();
        return { ok: true, studyScope: controller.getStudyScope(), state: getState() };
      }
      return { ok: false, error: `Invalid studyScope: ${String(action.payload)}` };
    }

    if (type === 'set_stem_filter') {
      if (action.payload && typeof action.payload === 'object') {
        const partial = action.payload as Partial<StemSubjectFilter>;
        void controller.setStemFilter(partial);
        hooks.onActionRefreshUi?.();
        return { ok: true, stemFilter: controller.getStemFilter(), state: getState() };
      }
      return { ok: false, error: 'Invalid stemFilter payload (expected object)' };
    }

    if (type === 'set_cn_hints') {
      void controller.setShowCnGlossInStage2(Boolean(action.payload));
      hooks.onActionRefreshUi?.();
      return { ok: true, showCnGlossInStage2: controller.getShowCnGlossInStage2(), state: getState() };
    }

    if (type === 'set_stage_collapsed') {
      void controller.setStageCollapsed(Boolean(action.payload));
      hooks.onActionRefreshUi?.();
      return { ok: true, stageCollapsed: controller.getStageCollapsed(), state: getState() };
    }

    if (type === 'toggle_stage_collapsed') {
      const next = !controller.getStageCollapsed();
      void controller.setStageCollapsed(next);
      hooks.onActionRefreshUi?.();
      return { ok: true, stageCollapsed: next, state: getState() };
    }

    if (type === 'choose_skill' || type === 'choose_relic') {
      const id =
        (action.payload as PartnerSkillId | null | undefined) ??
        controller.getPartnerSkillOptions()[0]?.id ??
        null;
      if (hooks.onActionChooseSkill) hooks.onActionChooseSkill(id);
      else controller.choosePartnerSkill(id);
      return { ok: true, state: getState() };
    }

    if (
      type === 'answer_correct' ||
      type === 'answer_wrong' ||
      type === 'answer_choice' ||
      type === 'answer_text'
    ) {
      const prompt = controller.getCurrentPrompt();
      if (!prompt) return { ok: false, error: 'No active prompt' };

      let evalResult;
      if (prompt.inputMode === 'choice' && prompt.choices) {
        let choiceId: string;
        if (type === 'answer_choice' && typeof action.payload === 'string') {
          choiceId = action.payload;
        } else if (type === 'answer_wrong') {
          choiceId = prompt.choices.find((c) => !c.isCorrect)?.id ?? prompt.choices[0].id;
        } else {
          choiceId = prompt.choices.find((c) => c.isCorrect)?.id ?? prompt.choices[0].id;
        }
        evalResult = controller.submitChoiceAnswer(choiceId, { rtMs: 1200 });
      } else {
        const text =
          type === 'answer_text' && typeof action.payload === 'string'
            ? action.payload
            : type === 'answer_wrong'
              ? 'zzzzwrong'
              : (prompt.expectedAnswer ?? prompt.item.headword);
        evalResult = controller.submitProductionAnswer(text, { rtMs: 2200 });
      }

      const next = controller.advanceAfterFeedback();
      hooks.onActionRefreshUi?.();
      return {
        ok: true,
        correct: evalResult.correct,
        callout: evalResult.callout,
        phase: next.phase,
        state: getState(),
      };
    }

    if (type === 'swift_skip') {
      const skipped = controller.swiftSkipCurrent();
      hooks.onActionRefreshUi?.();
      return { ok: Boolean(skipped), skippedWordId: skipped?.skippedWordId ?? null, state: getState() };
    }

    if (type === 'advance') {
      const next = controller.advanceAfterFeedback();
      hooks.onActionRefreshUi?.();
      return { ok: true, phase: next.phase, state: getState() };
    }

    return { ok: false, error: `Unknown action type: ${String(type)}` };
  };

  const runSelfTests = (): { passed: boolean; count: number; results: OmSelfTestResult[] } => {
    const results: OmSelfTestResult[] = [];
    const test = (name: string, fn: () => string) => {
      try {
        results.push({ name, passed: true, detail: fn() });
      } catch (err) {
        results.push({
          name,
          passed: false,
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    };

    // 1. FSRS-5 scheduling & exam cap
    test('fsrs_scheduling_and_cap', () => {
      const prof = createDefaultProfile(new Date('2026-12-02T00:00:00Z'));
      prof.sprintMode = '14d';
      const cap14 = computeMaxIntervalDays('14d', 14);
      const card = createInitialLearnerCard('sg4_test_v', new Date('2026-12-02T00:00:00Z'));
      const res = reviewLearnerCard(card, {
        profile: prof,
        rating: 3,
        rtMs: 2000,
        format: '1A_recog',
        now: new Date('2026-12-02T00:00:00Z'),
      });
      if (cap14 < 5 || cap14 > 14 || res.card.fsrs.reps !== 1 || res.card.fsrs.stability <= 0) {
        throw new Error('FSRS update failed');
      }
      return `cap14=${cap14}d, S=${res.card.fsrs.stability}`;
    });

    // 2. Implicit RT grading (v2.1 calm untimed thresholds: <4.5s Easy, <12s Good, >=12s or hint Hard)
    test('implicit_rating_mapper', () => {
      const rEasy = mapTelemetryToRating({ correct: true, rtMs: 2200, timeBudgetMs: 5000 });
      const rMash = mapTelemetryToRating({ correct: true, rtMs: 200, timeBudgetMs: 5000 });
      const rGood = mapTelemetryToRating({ correct: true, rtMs: 7500, timeBudgetMs: 5000 });
      const rHard = mapTelemetryToRating({ correct: true, rtMs: 14000, timeBudgetMs: 5000 });
      const rHint = mapTelemetryToRating({ correct: true, rtMs: 1800, timeBudgetMs: 5000, usedHint: true });
      const rAgain = mapTelemetryToRating({ correct: false, rtMs: 1500, timeBudgetMs: 5000 });
      if (rEasy !== 4 || rMash !== 3 || rGood !== 3 || rHard !== 2 || rHint !== 2 || rAgain !== 1) {
        throw new Error(`Bad ratings: ${[rEasy, rMash, rGood, rHard, rHint, rAgain].join(',')}`);
      }
      return 'Untimed Easy(<4.5s)=4, AntiMash=3, Good(<12s)=3, Hard(>=12s/hint)=2, Again=1';
    });

    // 3. Suspicion Clues + Ms Tan Leech trigger + Final Sweep purge
    test('suspicion_clues_and_leech', () => {
      const q = new SuspicionQueue();
      const m1 = q.recordMiss('w1', 'elicit', 1, 1, 1, 1000);
      if (m1.triggerLeech || q.peekDueEntry(2, 5000, 'w2') !== null) {
        throw new Error('Early trigger/requeue error');
      }
      if (!q.peekDueEntry(5, 30000, 'w2')) throw new Error('Step 1 did not surface at +4');
      q.recordMiss('w1', 'elicit', 1, 2, 5, 30000);
      const m3 = q.recordMiss('w1', 'elicit', 1, 3, 9, 60000);
      if (!m3.triggerLeech) throw new Error('3-miss Leech failed to trigger');
      const purge = q.recordSuccess('w1', 20, 120000, true);
      if (!purge.purged || q.hasPending()) throw new Error('Final sweep failed to purge');
      return 'Step1 spacing, 3-miss Red-Pen Leech, and Final Sweep verified';
    });

    // 4. POS-locked distractors
    test('pos_locked_distractors', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Word bank empty');
      const choices = controller.distractors.buildStage1MeaningChoices(sample);
      if (choices.length !== 4 || choices.filter((c) => c.isCorrect).length !== 1) {
        throw new Error('Invalid distractor choice shape');
      }
      return `4 unique choices for "${sample.headword}" (${sample.pos})`;
    });

    // 5. BrE spelling + AmE soft nudge + mobile tiles
    test('bre_spelling_and_soft_ame_warning', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Empty bank');
      const syn = {
        ...sample,
        headword: 'sceptical',
        olevel_cloze: { ...sample.olevel_cloze, answer: 'sceptical', accepted_forms: ['sceptical'] },
      };
      const exact = checkSpellingAttempt('sceptical', syn, 'sceptical', ['sceptical'], ukUsVariants);
      const soft = checkSpellingAttempt('skeptical', syn, 'sceptical', ['sceptical'], ukUsVariants);
      const tiles = generateLetterTiles('mitigate');
      if (!exact.exactMatch || soft.exactMatch || !soft.softUsWarning || tiles.length < 4) {
        throw new Error('BrE/AmE or tile check failed');
      }
      return `UK exact ok, US soft-nudge ok, tiles=${tiles.length}`;
    });

    // 6. Diagnostic LexTALE bluff check
    test('diagnostic_bluff_and_track_routing', () => {
      const responses: DiagnosticResponse[] = [];
      for (let i = 0; i < 8; i++) responses.push({ itemId: `b1_${i}`, band: 1, isPseudoword: false, correct: true, bluffedPseudoword: false, rtMs: 1800 });
      for (let i = 0; i < 12; i++) responses.push({ itemId: `b2_${i}`, band: 2, isPseudoword: false, correct: true, bluffedPseudoword: false, rtMs: 2100 });
      for (let i = 0; i < 10; i++) responses.push({ itemId: `b3_${i}`, band: 3, isPseudoword: false, correct: i < 8, bluffedPseudoword: false, rtMs: 2500 });
      for (let i = 0; i < 8; i++) responses.push({ itemId: `b4_${i}`, band: 4, isPseudoword: false, correct: i < 6, bluffedPseudoword: false, rtMs: 2700 });
      for (let i = 0; i < 4; i++) responses.push({ itemId: `pw_${i}`, band: 0, isPseudoword: true, correct: true, bluffedPseudoword: false, rtMs: 1900 });
      const res = evaluateDiagnostic(responses);
      if (res.track !== 'C' || !res.assumedKnownBands.includes(1)) {
        throw new Error(`Expected Track C, got ${res.track}`);
      }
      return `Track=${res.track}, CEFR=${res.estimatedCefr}`;
    });

    // 7. State budget (<4 KiB) & LCTB1 transfer backup
    test('state_budget_and_backup_roundtrip', () => {
      const stateBytes = new TextEncoder().encode(JSON.stringify(getState())).length;
      if (stateBytes >= 4096) throw new Error(`getState() exceeded 4 KiB: ${stateBytes}B`);
      const svc = new StorageService();
      const s1 = createEmptyPersistedState(new Date('2026-12-02T00:00:00Z'));
      const s2 = createEmptyPersistedState(new Date('2026-12-02T01:00:00Z'));
      s2.story.campusCoins = 120;
      s2.cards['sg4_mitigate_v'] = createInitialLearnerCard('sg4_mitigate_v');
      s2.cards['sg4_mitigate_v'].reviewCount = 2;
      s2.cards['sg4_mitigate_v'].lastReviewedAt = '2026-12-02T01:00:00Z';

      const code = svc.exportTransferCode(s2);
      const parsed = svc.parseBackupPayload(code);
      const { merged, summary } = svc.mergeImportedState(s1, parsed.state, parsed.wasLegacySignalBreaker);
      if (!code.startsWith('LCTB1:') || summary.cardsAdded !== 1 || merged.story.campusCoins !== 120) {
        throw new Error('LCTB1 backup merge failed');
      }
      return `getState=${stateBytes}B (<4KiB), LCTB1 merge ok`;
    });

    // 8. Legacy Signal-Breaker v1-v3 save.json / SG4B1 import preservation
    test('legacy_signal_breaker_import_migration', () => {
      const svc = new StorageService();
      const current = createEmptyPersistedState(new Date('2026-12-02T02:00:00Z'));
      current.story.completedEpisodeIds.push('case-01-ep-1');
      current.story.campusCoins = 80;

      // Legacy Signal-Breaker save has NO `story` field
      const legacyRaw = JSON.stringify({
        version: 1,
        exportedAt: '2026-12-01T12:00:00Z',
        profile: {
          schemaVersion: 1,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T12:00:00Z',
          sprintMode: '14d',
          sprintStartDate: '2026-12-01',
          track: 'A',
          includeBridge: true,
          dailyNewTarget: 45,
          muted: false,
          showCnGlossInStage2: true,
          totalRunsCompleted: 3,
          totalRetrievals: 110,
          currentStreakDays: 2,
          dailyNewIntroduced: {},
        },
        cards: {
          sg4_legacy_v: {
            ...createInitialLearnerCard('sg4_legacy_v'),
            reviewCount: 4,
            stage: 2,
            lastReviewedAt: '2026-12-01T12:00:00Z',
          },
        },
        sessions: [],
      });

      const parsed = svc.parseBackupPayload(legacyRaw);
      if (!parsed.wasLegacySignalBreaker) throw new Error('Failed to detect legacy Signal-Breaker save');
      const { merged, summary } = svc.mergeImportedState(current, parsed.state, parsed.wasLegacySignalBreaker);
      if (
        !summary.importedLegacySignalBreaker ||
        !merged.cards['sg4_legacy_v'] ||
        !merged.story.completedEpisodeIds.includes('case-01-ep-1') ||
        merged.story.campusCoins !== 80
      ) {
        throw new Error('Legacy Signal-Breaker card import or story preservation failed');
      }
      return 'Legacy Signal-Breaker FSRS cards imported while keeping VN story progress';
    });

    // 9. China Grade 9 default profile (Track A + Bridge=true + CN Hints=true) & Track priority
    test('china_g9_default_and_track_tiers', () => {
      const fresh = createEmptyPersistedState(new Date('2026-12-02T00:00:00Z'));
      if (
        fresh.profile.track !== 'A' ||
        fresh.profile.includeBridge !== true ||
        fresh.profile.showCnGlossInStage2 !== true
      ) {
        throw new Error('Default Lion City profile must be Track A + Bridge=true + CN Hints=true');
      }
      const orderA = getEffectiveTierOrder('A', true).join('>');
      const orderB = getEffectiveTierOrder('B', false).join('>');
      const orderC = getEffectiveTierOrder('C', false).join('>');
      if (orderA !== 'Bridge>P0>P1>P2' || orderB !== 'P0>P1>P2' || orderC !== 'P1>P2>P0') {
        throw new Error(`Unexpected tier orderings: ${orderA} / ${orderB} / ${orderC}`);
      }
      return `default=TrackA+Bridge+CN, orders verified`;
    });

    // 10. Stage 2 live CN hints toggle
    test('stage2_live_cn_hints_toggle', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Empty bank');
      const pOn = buildGamePrompt({
        item: sample,
        stage: 2,
        format: '2A_cloze',
        phase: 'cross_examination',
        distractors: controller.distractors,
        muted: true,
        showCnGlossInStage2: true,
        activeSkill: null,
      });
      const pOff = refreshPromptCnHint(pOn, false);
      if (!pOn.cnCue || !pOn.stemSecondary?.includes(sample.cn_gloss) || pOff.cnCue !== undefined || pOff.stemSecondary?.includes(sample.cn_gloss)) {
        throw new Error('Stage 2 CN hint live refresh failed');
      }
      return 'Stage 2 CN cue toggle & live refresh verified';
    });

    // 11. Full 4-Act VN x Ace Attorney Episode simulation + Bond XP + Badge unlock
    test('full_4act_episode_flow_and_rewards', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Empty bank');
      const tiers: PriorityTier[] = ['Bridge', 'P0', 'P1', 'P2'];
      const miniBank: VocabItem[] = [];
      for (let i = 0; i < 32; i++) {
        const tier = tiers[i % tiers.length];
        miniBank.push({
          ...sample,
          id: `sg4_sim_${i}`,
          headword: `simword${i}`,
          tier,
          confusable_distractors: [
            { word: `trapA${i}`, trap_type: 'semantic_near', why_wrong: 'x' },
            { word: `trapB${i}`, trap_type: 'morphological', why_wrong: 'y' },
            { word: `trapC${i}`, trap_type: 'phonetic', why_wrong: 'z' },
          ],
        });
      }
      const miniIdx = {
        version: 1,
        byPos: { [sample.pos]: miniBank.map((x) => x.id) },
        byCategory: {},
        byTier: {},
      };
      const aud = new AudioEngine();
      aud.init({ version: 1, sprites: {}, clips: {} }, true, true);
      const simCtrl = new EpisodeController({
        bank: miniBank,
        distractorIndex: miniIdx,
        ukUsVariants,
        state: createEmptyPersistedState(new Date('2026-12-02T00:00:00Z')),
        storage: new StorageService(),
        audio: aud,
      });

      let step = simCtrl.startEpisode('case-01-ep-1');
      const phasesSeen = new Set<string>([step.phase]);
      let guard = 0;
      let missedOnce = false;

      while (step.phase !== 'episode_complete' && guard < 120) {
        guard += 1;
        phasesSeen.add(step.phase);
        if (step.dialogue) {
          step = simCtrl.skipDialogue();
          continue;
        }
        if (step.phase === 'partner_skill_draft') {
          const firstSkill = simCtrl.getPartnerSkillOptions()[0]?.id ?? null;
          step = simCtrl.choosePartnerSkill(firstSkill);
          continue;
        }
        const p = step.prompt;
        if (!p) break;
        if (p.inputMode === 'choice' && p.choices) {
          const pick = !missedOnce
            ? p.choices.find((c) => !c.isCorrect)!
            : p.choices.find((c) => c.isCorrect)!;
          if (!missedOnce) missedOnce = true;
          simCtrl.submitChoiceAnswer(pick.id, { rtMs: 1400 });
        } else {
          simCtrl.submitProductionAnswer(p.expectedAnswer ?? p.item.headword, { rtMs: 2200 });
        }
        step = simCtrl.advanceAfterFeedback();
      }

      if (step.phase !== 'episode_complete' || !step.summary) {
        throw new Error(`Episode failed to complete (phase=${step.phase})`);
      }
      const hasBadge = step.summary.newlyUnlockedBadges.some((b) => b.id === 'changi_freshman');
      if (!hasBadge || step.summary.bondXpGained <= 0 || step.summary.cluesCleared < 1) {
        throw new Error('Missing expected episode rewards/badge/clue redemption');
      }
      return `phases=${phasesSeen.size}, bond+${step.summary.bondXpGained}, coins+${step.summary.coinsEarned}, badge=changi_freshman`;
    });

    // 12. v2.4 Untimed Manual-Advance + Kopi Focus + STEM Scope/Filter + Day-1 Case 09/10 + v1.0 Migration
    test('stem_scope_filter_and_v1_migration', () => {
      if (
        GAME_CONFIG.version !== '2.4.0' ||
        GAME_CONFIG.timing.manualAdvance !== true ||
        GAME_CONFIG.timing.timersEnabled !== false
      ) {
        throw new Error(
          `Expected v2.4.0 untimed manual-advance config, got version=${GAME_CONFIG.version}, manualAdvance=${GAME_CONFIG.timing.manualAdvance}, timersEnabled=${GAME_CONFIG.timing.timersEnabled}`,
        );
      }

      // Verify updated untimed Kopi Focus skill (0 timer bonus, 2 free clues, +25% score multiplier)
      const kopi = activatePartnerSkill('kopi_chrono');
      const bonusTimer = getSkillBonusTimerMs(kopi, 2);
      const cue1 = tryConsumeKopiCue(kopi, 2);
      const cue2 = tryConsumeKopiCue(kopi, 3);
      const cue3 = tryConsumeKopiCue(kopi, 3);
      const scoreMultAfterCues = getSkillScoreMultiplier(kopi, false, 2);
      if (bonusTimer !== 0 || !cue1 || !cue2 || cue3 || scoreMultAfterCues !== 1.25) {
        throw new Error('Untimed Kopi Focus skill check failed');
      }

      // 12a. v1.0 Lion City Transfer save migrates cleanly with STEM defaults while preserving v1.0 cards/story
      const v1SaveRaw: Record<string, unknown> = {
        version: 1,
        app: 'lion-city-transfer',
        exportedAt: '2026-12-01T12:00:00Z',
        profile: {
          schemaVersion: 1,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T12:00:00Z',
          sprintMode: '30d',
          sprintStartDate: '2026-12-01',
          track: 'A',
          includeBridge: true,
          dailyNewTarget: 47,
          muted: false,
          bgmMuted: false,
          showCnGlossInStage2: true,
          totalRunsCompleted: 2,
          totalRetrievals: 60,
          currentStreakDays: 2,
          dailyNewIntroduced: {},
        },
        story: {
          currentCaseIndex: 1,
          completedEpisodeIds: ['case-01-ep-1', 'case-01-ep-2', 'case-01-ep-3'],
          solvedCaseIds: ['case-01'],
          endlessCompletedCount: 0,
          bondXp: { weilin: 210, aisha: 0, marcus: 0, mstan: 0 },
          unlockedBadges: ['changi_freshman'],
          campusCoins: 240,
          totalObjections: 28,
          perfectEpisodes: 1,
          bestCombo: 9,
          totalCluesCleared: 2,
        },
        cards: {
          sg4_v1_keep: {
            ...createInitialLearnerCard('sg4_v1_keep'),
            reviewCount: 3,
            stage: 2,
          },
        },
        sessions: [],
      };
      const migrated = normalizePersistedState(v1SaveRaw);
      const migratedMuted = normalizePersistedState({
        ...v1SaveRaw,
        profile: { ...(v1SaveRaw.profile as Record<string, unknown>), bgmMuted: true },
      });
      if (
        migrated.wasLegacySignalBreaker ||
        migrated.state.profile.bgmPreset !== DEFAULT_BGM_PRESET ||
        migratedMuted.state.profile.bgmPreset !== 'off' ||
        migrated.state.profile.studyScope !== 'english' ||
        !migrated.state.profile.stemFilter.math ||
        !migrated.state.profile.stemFilter.physics ||
        !migrated.state.profile.stemFilter.chem ||
        !migrated.state.profile.stemFilter.lab ||
        migrated.state.story.stemEpisodesCompleted !== 0 ||
        migrated.state.story.stemCasesSolved !== 0 ||
        !migrated.state.cards['sg4_v1_keep'] ||
        migrated.state.story.campusCoins !== 240
      ) {
        throw new Error('v1.0 -> v2.0 save migration failed to preserve progress or init STEM defaults');
      }

      // 12b. Mixed English + STEM mini-bank verifies StudyScope, StemFilter guard, Day-1 Case 09/10 unlock & STEM episode pool
      const sample = controller.bank[0];
      if (!sample) throw new Error('Empty bank');
      const mixedBank: VocabItem[] = [];
      const engTiers: PriorityTier[] = ['Bridge', 'P0', 'P1', 'P2'];
      for (let i = 0; i < 24; i += 1) {
        mixedBank.push({
          ...sample,
          id: `eng_sim_${i}`,
          headword: `engword${i}`,
          tier: engTiers[i % engTiers.length],
          category: 'expository_academic',
        });
      }
      const stemSpecs: Array<{ tier: StemTier; category: VocabCategory; prefix: string }> = [
        { tier: 'STEM_Math', category: 'stem_math', prefix: 'math' },
        { tier: 'STEM_Physics', category: 'stem_physics', prefix: 'phy' },
        { tier: 'STEM_Chem', category: 'stem_chem', prefix: 'chem' },
        { tier: 'STEM_Lab', category: 'stem_lab_cmd', prefix: 'lab' },
      ];
      for (const spec of stemSpecs) {
        for (let i = 0; i < 8; i += 1) {
          mixedBank.push({
            ...sample,
            id: `stem_${spec.prefix}_${i}`,
            headword: `${spec.prefix}term${i}`,
            tier: spec.tier,
            category: spec.category,
            confusable_distractors: [
              { word: `${spec.prefix}trapA${i}`, trap_type: 'semantic_near', why_wrong: 'x' },
              { word: `${spec.prefix}trapB${i}`, trap_type: 'morphological', why_wrong: 'y' },
              { word: `${spec.prefix}trapC${i}`, trap_type: 'phonetic', why_wrong: 'z' },
            ],
          });
        }
      }
      const mixedIdx = {
        version: 1,
        byPos: { [sample.pos]: mixedBank.map((x) => x.id) },
        byCategory: {},
        byTier: {},
      };
      const aud = new AudioEngine();
      aud.init({ version: 1, sprites: {}, clips: {} }, true, true);
      const simCtrl = new EpisodeController({
        bank: mixedBank,
        distractorIndex: mixedIdx,
        ukUsVariants,
        state: createEmptyPersistedState(new Date('2026-12-02T00:00:00Z')),
        storage: new StorageService(),
        audio: aud,
      });

      const mEng = simCtrl.getHubMetrics();
      const case09 = mEng.cases.find((c) => c.caseId === 'case-09');
      const case10 = mEng.cases.find((c) => c.caseId === 'case-10');
      if (
        mEng.englishPoolTotal !== 24 ||
        mEng.stemPoolTotal !== 32 ||
        mEng.activePoolTotal !== 24 ||
        !case09?.unlocked ||
        !case09.isStemCase ||
        !case09.alwaysUnlocked ||
        !case10?.unlocked ||
        !case10.isStemCase ||
        !case10.alwaysUnlocked
      ) {
        throw new Error('Hub STEM breakdown or Day-1 Case 09/10 unlock failed');
      }

      void simCtrl.setStudyScope('stem');
      if (simCtrl.getHubMetrics().activePoolTotal !== 32) {
        throw new Error('Expected 32 active STEM items in stem scope');
      }
      // Guard: attempting to uncheck all 4 subjects must be refused
      void simCtrl.setStemFilter({ math: false, physics: false, chem: false, lab: false });
      const guardedFilter = simCtrl.getStemFilter();
      if (!guardedFilter.math && !guardedFilter.physics && !guardedFilter.chem && !guardedFilter.lab) {
        throw new Error('At-least-one STEM subject filter guard failed');
      }
      void simCtrl.setStemFilter({ math: true, physics: false, chem: false, lab: false });
      if (simCtrl.getHubMetrics().activePoolTotal !== 8) {
        throw new Error('Math-only STEM filter pool mismatch');
      }
      void simCtrl.setStemFilter({ math: true, physics: true, chem: true, lab: true });
      void simCtrl.setStudyScope('all');
      if (simCtrl.getHubMetrics().activePoolTotal !== 56) {
        throw new Error('Expected 56 items in all scope');
      }

      // Launch Case 09 even while studyScope='english': EVERY served prompt MUST be STEM + unlock stem_pioneer!
      void simCtrl.setStudyScope('english');
      let step = simCtrl.startEpisode('case-09-ep-1');
      let guard = 0;
      let stemPromptsServed = 0;
      while (step.phase !== 'episode_complete' && guard < 120) {
        guard += 1;
        if (step.dialogue) {
          step = simCtrl.skipDialogue();
          continue;
        }
        if (step.phase === 'partner_skill_draft') {
          step = simCtrl.choosePartnerSkill(simCtrl.getPartnerSkillOptions()[0]?.id ?? null);
          continue;
        }
        const p = step.prompt;
        if (!p) break;
        if (!isStemTier(p.item.tier)) {
          throw new Error(`Case 09 served non-STEM item "${p.item.id}" (tier=${p.item.tier})`);
        }
        stemPromptsServed += 1;
        if (p.inputMode === 'choice' && p.choices) {
          const right = p.choices.find((c) => c.isCorrect)!;
          simCtrl.submitChoiceAnswer(right.id, { rtMs: 1300 });
        } else {
          simCtrl.submitProductionAnswer(p.expectedAnswer ?? p.item.headword, { rtMs: 2100 });
        }
        step = simCtrl.advanceAfterFeedback();
      }
      if (step.phase !== 'episode_complete' || !step.summary) {
        throw new Error(`Case 09 failed to complete (phase=${step.phase})`);
      }
      const unlockedStemPioneer = step.summary.newlyUnlockedBadges.some((b) => b.id === 'stem_pioneer');
      if (!unlockedStemPioneer || stemPromptsServed < 20 || !step.summary.isStemCase) {
        throw new Error('Case 09 completion failed STEM checks or stem_pioneer badge unlock');
      }
      return `v2.4.0 untimed+KopiFocus ok, Day-1 Case09/10 unlocked, scopes 24/32/8/56 ok, Case09 ${stemPromptsServed} STEM prompts + stem_pioneer badge`;
    });

    // 13. v2.2 Library Review Center (Flashcards, Full Manual Spelling + LCS Diff, Focused Quiz, Audio Playlist & FSRS Sync)
    test('review_center_flashcard_spelling_diff_and_fsrs', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Empty bank');

      // 13a. LCS Character-Level Diff + BrE/AmE manual spelling grader
      const synMitigate: VocabItem = {
        ...sample,
        id: 'sg4_diff_mitigate',
        headword: 'mitigate',
        olevel_cloze: {
          ...sample.olevel_cloze,
          answer: 'mitigate',
          accepted_forms: ['mitigate', 'mitigated'],
        },
      };
      const synSceptical: VocabItem = {
        ...sample,
        id: 'sg4_diff_sceptical',
        headword: 'sceptical',
        olevel_cloze: {
          ...sample.olevel_cloze,
          answer: 'sceptical',
          accepted_forms: ['sceptical'],
        },
      };
      // Regression check: AmE listed inside `accepted_forms` (like STEM `factorise/factorize`) MUST still trigger BrE nudge!
      const synFactorise: VocabItem = {
        ...sample,
        id: 'sg4_math_factorise_v',
        headword: 'factorise',
        olevel_cloze: {
          ...sample.olevel_cloze,
          answer: 'factorise',
          accepted_forms: ['factorise', 'factorize', 'factorised'],
        },
      };

      const gExact = gradeManualSpelling('  Mitigate  ', synMitigate, ukUsVariants);
      const gAmE = gradeManualSpelling('skeptical', synSceptical, ukUsVariants);
      const gFactoriseAmE = gradeManualSpelling('factorize', synFactorise, ukUsVariants);
      const gFactoriseInflect = gradeManualSpelling('factorised', synFactorise, ukUsVariants);
      const gOmit = gradeManualSpelling('mitgate', synMitigate, ukUsVariants);
      const gSub = gradeManualSpelling('mitagate', synMitigate, ukUsVariants);
      const mask0 = buildProgressiveSpellingMask('mitigate', 0);
      const mask2 = buildProgressiveSpellingMask('mitigate', 2);

      if (
        !gExact.correct ||
        !gExact.exactMatch ||
        gExact.softUsWarning !== null ||
        !gAmE.correct ||
        gAmE.exactMatch ||
        !gAmE.softUsWarning?.includes('sceptical') ||
        !gFactoriseAmE.correct ||
        gFactoriseAmE.exactMatch ||
        !gFactoriseAmE.softUsWarning?.includes('factorise') ||
        !gFactoriseInflect.correct ||
        !gFactoriseInflect.exactMatch ||
        gFactoriseInflect.softUsWarning !== null ||
        gOmit.correct ||
        gOmit.diffSegments.map((s) => `${s.status}:${s.text}`).join('|') !==
          'match:mit|missing:i|match:gate' ||
        gSub.correct ||
        gSub.diffSegments.map((s) => `${s.status}:${s.text}`).join('|') !==
          'match:mit|wrong:a|match:gate' ||
        mask0 !== '_ _ _ _ _ _ _ _' ||
        mask2 !== 'm i _ _ _ _ _ _'
      ) {
        throw new Error(
          `Manual spelling diff/mask mismatch: omit=${JSON.stringify(gOmit.diffSegments)}, sub=${JSON.stringify(gSub.diffSegments)}, mask2=${mask2}`,
        );
      }

      // 13b. ReviewController on mixed mini-bank with warmup preview + strictly learned filtering + Flashcards + Spelling + Quiz
      const miniBank: VocabItem[] = [];
      for (let i = 0; i < 12; i += 1) {
        const isStem = i >= 8;
        miniBank.push({
          ...sample,
          id: isStem ? `stem_rev_${i}` : `eng_rev_${i}`,
          headword: isStem ? `refraction${i}` : `mitigate${i}`,
          tier: isStem ? 'STEM_Physics' : 'P0',
          category: isStem ? 'stem_physics' : 'expository_academic',
          olevel_cloze: {
            ...sample.olevel_cloze,
            answer: isStem ? `refraction${i}` : `mitigate${i}`,
            accepted_forms: [isStem ? `refraction${i}` : `mitigate${i}`],
          },
          confusable_distractors: [
            { word: `revTrapA${i}`, trap_type: 'semantic_near', why_wrong: 'x' },
            { word: `revTrapB${i}`, trap_type: 'morphological', why_wrong: 'y' },
            { word: `revTrapC${i}`, trap_type: 'phonetic', why_wrong: 'z' },
          ],
        });
      }
      const miniIdx = {
        version: 1,
        byPos: { [sample.pos]: miniBank.map((x) => x.id) },
        byCategory: {},
        byTier: {},
      };
      const aud = new AudioEngine();
      aud.init({ version: 1, sprites: {}, clips: {} }, true, true);
      const storage = new StorageService();
      const simState = createEmptyPersistedState(new Date('2026-12-02T00:00:00Z'));
      const simCtrl = new EpisodeController({
        bank: miniBank,
        distractorIndex: miniIdx,
        ukUsVariants,
        state: simState,
        storage,
        audio: aud,
      });
      const revCtrl = new ReviewController({
        controller: simCtrl,
        ukUsVariants,
        storage,
        audio: aud,
      });

      // Empty state warmup preview returns 10 seed items with isWarmupPreview=true
      const warmup = revCtrl.getFilteredItems({
        bucket: 'due',
        subject: 'all',
        allowWarmupPreview: true,
      });
      if (!warmup.isWarmupPreview || warmup.items.length !== 10) {
        throw new Error(`Expected 10 warmup preview items, got ${warmup.items.length}`);
      }

      // Seed 10 learned words (3 due, 1 missed) and verify strict learned-only filtering
      const pastDue = new Date(Date.now() - 86400_000).toISOString();
      const futureDue = new Date(Date.now() + 86400_000 * 5).toISOString();
      for (let i = 0; i < 10; i += 1) {
        const w = miniBank[i];
        const card = createInitialLearnerCard(w.id);
        card.reviewCount = 2;
        card.status = 'review';
        card.firstSeenDate = '2026-12-02';
        card.lastReviewedAt = new Date().toISOString();
        card.fsrs.due = i < 3 ? pastDue : futureDue;
        card.fsrs.lapses = i === 0 ? 2 : 0;
        simState.cards[w.id] = card;
      }

      const ov = revCtrl.getReviewOverview();
      if (ov.totalLearned !== 10 || ov.dueNowCount !== 3 || ov.missedOrLeechCount !== 1) {
        throw new Error(`ReviewOverview mismatch: ${JSON.stringify(ov)}`);
      }

      // Mode 1: Flashcards with 'forgot' requeue -> FSRS update -> review_keeper unlock
      let fc = revCtrl.startFlashcardSession({ bucket: 'due', subject: 'all' });
      if (!fc || fc.totalUnique !== 3) throw new Error('Flashcard session failed to start');
      fc = revCtrl.flipFlashcard();
      if (!fc?.flipped) throw new Error('Flashcard flip failed');
      const rForgot = revCtrl.rateFlashcard('forgot', { rtMs: 2500 });
      if (!rForgot.requeued || rForgot.fsrsRating !== 1) {
        throw new Error('Flashcard forgot did not requeue or rate Again');
      }
      let fcSummary = rForgot.summary;
      let fcGuard = 0;
      while (!fcSummary && fcGuard < 12) {
        fcGuard += 1;
        const step = revCtrl.rateFlashcard('solid', { rtMs: 1800 });
        fcSummary = step.summary;
      }
      if (!fcSummary || !fcSummary.newlyUnlockedBadges.some((b) => b.id === 'review_keeper')) {
        throw new Error('Flashcard finish failed to unlock review_keeper badge');
      }

      // Mode 2: Full Manual Spelling Dictation across 10 learned words -> hint + wrong requeue + spelling_master badge!
      const spStart = revCtrl.startSpellingSession({ bucket: 'all_learned', subject: 'all' });
      if (!spStart || spStart.totalUnique !== 10) {
        throw new Error('Spelling session failed to start on 10 learned words');
      }
      const hinted = revCtrl.requestSpellingHint();
      if (!hinted?.usedHint || hinted.hintRevealCount !== 1) {
        throw new Error('Progressive spelling hint failed');
      }
      // First word with hint -> Hard (2), does not increment clean spellingCorrectTotal
      const hintedRes = revCtrl.submitManualSpelling(hinted.item.headword, { rtMs: 3000 });
      if (!hintedRes.grade.correct || hintedRes.fsrsRating !== 2) {
        throw new Error('Hinted manual spelling should cap FSRS at Hard(2)');
      }
      let spAdv = revCtrl.advanceSpellingCard();
      // Second word: intentionally misspell once -> LCS diff + requeue, then spell all remaining cleanly
      let misspelledOnce = false;
      let spSummary = spAdv.summary;
      let spGuard = 0;
      while (!spSummary && spAdv.nextCard && spGuard < 25) {
        spGuard += 1;
        const cur = spAdv.nextCard;
        if (!misspelledOnce) {
          misspelledOnce = true;
          const wrongRes = revCtrl.submitManualSpelling('wrongspell', { rtMs: 2800 });
          if (wrongRes.grade.correct || !wrongRes.requeued) {
            throw new Error('Misspelled word must be marked wrong and requeued');
          }
        } else {
          const okRes = revCtrl.submitManualSpelling(cur.item.headword, { rtMs: 2400 });
          if (!okRes.grade.correct) throw new Error('Clean spelling should pass');
        }
        spAdv = revCtrl.advanceSpellingCard();
        spSummary = spAdv.summary;
      }
      if (!spSummary || simState.story.spellingCorrectTotal < 9) {
        throw new Error(`Spelling session summary failed (spellingCorrectTotal=${simState.story.spellingCorrectTotal})`);
      }

      // Spell 1 more word cleanly -> hits 10 total -> unlocks spelling_master badge!
      const sp2 = revCtrl.startSpellingSession({ bucket: 'all_learned', subject: 'all', limit: 1 });
      if (!sp2) throw new Error('Second 1-word spelling session failed');
      revCtrl.submitManualSpelling(sp2.item.headword, { rtMs: 2100 });
      const sp2Done = revCtrl.advanceSpellingCard();
      if (!sp2Done.summary?.newlyUnlockedBadges.some((b) => b.id === 'spelling_master')) {
        throw new Error('Expected spelling_master badge at 10 clean spellings');
      }

      // Mode 3: No-Story Focused Quiz + Mode 4 Audio Playlist + Mode 5 Search
      let qp = revCtrl.startQuizSession({ bucket: 'all_learned', subject: 'all', limit: 2 }, 'cloze_iyow');
      if (!qp) throw new Error('Focused quiz failed to start');
      let qSummary;
      let qGuard = 0;
      while (qp && !qSummary && qGuard < 8) {
        qGuard += 1;
        if (qp.inputMode === 'choice' && qp.choices) {
          const right = qp.choices.find((c) => c.isCorrect)!;
          revCtrl.submitQuizChoice(right.id, { rtMs: 2000 });
        } else {
          revCtrl.submitQuizProduction(qp.expectedAnswer ?? qp.item.headword, { rtMs: 2500 });
        }
        const adv = revCtrl.advanceQuizPrompt();
        qp = adv.nextPrompt;
        qSummary = adv.summary;
      }
      const playlist = revCtrl.buildAudioPlaylist({ bucket: 'all_learned', subject: 'physics' });
      const searchHits = revCtrl.searchLearnedWords('refraction', { subject: 'physics' });
      if (!qSummary || playlist.items.length !== 2 || searchHits.length !== 2) {
        throw new Error('Quiz / Audio playlist / Search verification failed');
      }

      return `LCS diff ok, warmup=10, flashcards+review_keeper ok, spelling(${simState.story.spellingCorrectTotal})+spelling_master ok, quiz/audio/search ok`;
    });

    // 14. v2.3 Daily Vocabulary Stats + Legacy BGM 4->6 Migration + Multi-Device Daily Log Merge
    test('daily_word_stats_and_6track_bgm_migration', () => {
      const musicTracks = BGM_PRESETS.filter((p) => p.id !== 'off');
      if (musicTracks.length !== 6 || DEFAULT_BGM_PRESET !== 'morning_piano') {
        throw new Error(`Expected 6 BGM music tracks + default morning_piano, got ${musicTracks.length}`);
      }

      // 14a. Legacy v2.2 preset migration
      const legacyCases: Array<[string, BgmPresetId]> = [
        ['baroque', 'morning_piano'],
        ['rainy_lofi', 'cafe_marimba'],
        ['library_harp', 'nylon_breeze'],
        ['soft_rain', 'bamboo_kalimba'],
        ['off', 'off'],
      ];
      for (const [oldPreset, expectedNew] of legacyCases) {
        const base = createEmptyPersistedState(new Date('2026-12-05T10:00:00+08:00'));
        const raw = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
        (raw.profile as Record<string, unknown>).bgmPreset = oldPreset;
        const norm = normalizePersistedState(raw).state;
        if (norm.profile.bgmPreset !== expectedNew) {
          throw new Error(`Expected legacy BGM "${oldPreset}" -> "${expectedNew}", got "${norm.profile.bgmPreset}"`);
        }
      }

      // 14b. Daily word deduplication, new vs reviewed split, goal tracking & streak calculation
      const day1 = new Date('2026-12-05T10:00:00');
      const day2 = new Date('2026-12-06T10:00:00');
      const st = createEmptyPersistedState(day1);
      st.profile.dailyWordGoal = 10;

      recordDailyWordActivity(st, { wordId: 'sg4_a', isNew: true, correct: true, now: day1 });
      recordDailyWordActivity(st, { wordId: 'sg4_a', isNew: false, correct: true, isSpellingPass: true, now: day1 });
      recordDailyWordActivity(st, { wordId: 'sg4_b', isNew: true, correct: false, now: day1 });

      recordDailyWordActivity(st, { wordId: 'sg4_a', isNew: false, correct: true, now: day2 });
      recordDailyWordActivity(st, { wordId: 'sg4_c', isNew: true, correct: true, isSpellingPass: true, now: day2 });

      const snap = buildDailyStatsSnapshot(st, controller.bankById, day2);
      if (
        snap.today.uniqueWords !== 2 ||
        snap.today.newWords !== 1 ||
        snap.today.reviewedWords !== 1 ||
        snap.today.spelledWords !== 1 ||
        snap.today.goalProgressPct !== 20 ||
        snap.today.goalReached ||
        snap.currentStreakDays !== 2 ||
        snap.longestStreakDays !== 2 ||
        snap.last14Days.length !== 14 ||
        snap.last30Days.length !== 30
      ) {
        throw new Error(`DailyStatsSnapshot mismatch: ${JSON.stringify(snap.today)}, streak=${snap.currentStreakDays}`);
      }

      // Add 8 more unique words on day2 -> reaches 10/10 daily goal!
      for (let i = 0; i < 8; i += 1) {
        recordDailyWordActivity(st, { wordId: `sg4_extra_${i}`, isNew: true, correct: true, now: day2 });
      }
      const snapGoal = buildDailyStatsSnapshot(st, controller.bankById, day2);
      if (snapGoal.today.uniqueWords !== 10 || !snapGoal.today.goalReached) {
        throw new Error(`Expected daily goal reached at 10/10, got ${JSON.stringify(snapGoal.today)}`);
      }

      // 14c. Cross-device dailyStudyLogs merge preserves both devices' unique words
      const svc = new StorageService();
      const stOther = createEmptyPersistedState(day2);
      recordDailyWordActivity(stOther, { wordId: 'sg4_d', isNew: true, correct: true, now: day2 });
      const { merged } = svc.mergeImportedState(st, stOther);
      const mergedSnap = buildDailyStatsSnapshot(merged, controller.bankById, day2);
      if (mergedSnap.today.uniqueWords !== 11 || mergedSnap.today.newWords !== 10) {
        throw new Error(`Merged dailyStudyLogs mismatch: ${JSON.stringify(mergedSnap.today)}`);
      }

      return `6 new BGM tracks + legacy migration ok, daily stats dedup/goal/2d-streak/merge ok`;
    });

    // 15. v2.4 Wrong-Answer Strict BrE Remediation Grading & Whole-Sentence CN Translation Coverage
    test('wrong_answer_remediation_strict_bre_and_cn_translation', () => {
      const sample = controller.bank[0];
      if (!sample) throw new Error('Word bank empty');

      const synAnalyse: VocabItem = {
        ...sample,
        id: 'sg4_rem_analyse',
        headword: 'analyse',
        olevel_cloze: {
          ...sample.olevel_cloze,
          answer: 'analyse',
          accepted_forms: ['analyse', 'analysed', 'analyze'],
        },
      };

      const rUs = gradeRemediationSpelling(
        'analyze',
        synAnalyse,
        'analyse',
        synAnalyse.olevel_cloze.accepted_forms,
        ukUsVariants,
      );
      if (rUs.passed || !rUs.isUsSpellingRejection || !rUs.message.includes('analyse')) {
        throw new Error(`Expected AmE "analyze" rejection for "analyse", got ${JSON.stringify(rUs)}`);
      }

      const synColour: VocabItem = {
        ...sample,
        id: 'sg4_rem_colour',
        headword: 'colour',
        olevel_cloze: {
          ...sample.olevel_cloze,
          answer: 'colour',
          accepted_forms: ['colour', 'color'],
        },
      };
      const rColor = gradeRemediationSpelling(
        'color',
        synColour,
        'colour',
        synColour.olevel_cloze.accepted_forms,
        ukUsVariants,
      );
      if (rColor.passed || !rColor.isUsSpellingRejection || !rColor.message.includes('colour')) {
        throw new Error(`Expected AmE "color" rejection for "colour", got ${JSON.stringify(rColor)}`);
      }

      const rTypo = gradeRemediationSpelling(
        'analise',
        synAnalyse,
        'analyse',
        synAnalyse.olevel_cloze.accepted_forms,
        ukUsVariants,
      );
      const hasDiffMarker = rTypo.diffSegments.some((seg) => seg.status !== 'match');
      if (rTypo.passed || rTypo.isUsSpellingRejection || !hasDiffMarker) {
        throw new Error(`Expected typo "analise" LCS diff failure, got ${JSON.stringify(rTypo)}`);
      }

      const rExact = gradeRemediationSpelling(
        'Analyse',
        synAnalyse,
        'analyse',
        synAnalyse.olevel_cloze.accepted_forms,
        ukUsVariants,
      );
      const rInflect = gradeRemediationSpelling(
        'analysed',
        synAnalyse,
        'analyse',
        synAnalyse.olevel_cloze.accepted_forms,
        ukUsVariants,
      );
      if (!rExact.passed || rExact.isUsSpellingRejection || !rInflect.passed || rInflect.isUsSpellingRejection) {
        throw new Error(`Expected exact BrE & inflected BrE pass, got exact=${JSON.stringify(rExact)} inflect=${JSON.stringify(rInflect)}`);
      }

      let missingCnCount = 0;
      let firstMissingId = '';
      for (const it of controller.bank) {
        const cn = it.olevel_cloze?.sentence_cn;
        if (typeof cn !== 'string' || !cn.trim() || !/[\u4e00-\u9fff]/.test(cn) || cn.includes('____')) {
          missingCnCount += 1;
          if (!firstMissingId) firstMissingId = it.id;
        }
      }
      if (missingCnCount > 0) {
        throw new Error(`${missingCnCount} bank item(s) missing valid olevel_cloze.sentence_cn (first: ${firstMissingId})`);
      }

      return `Strict BrE remediation (AmE rejected, typo LCS diff, BrE+inflected pass) & ${controller.bank.length} sentence_cn items verified`;
    });

    const passed = results.every((r) => r.passed);
    return { passed, count: results.length, results };
  };

  const bridge: OmGameBridge = { getState, getStats, sendAction, runSelfTests };
  if (typeof window !== 'undefined') {
    window.__omGame = bridge;
  }
  return bridge;
}
