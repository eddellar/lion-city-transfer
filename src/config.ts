// Single central tuning object for Lion City Transfer Student (狮城转学生)
// Zero external URLs; OpenGame-compatible static bundle config

import type { MasteryStage, PriorityTier, PromptFormat, SprintMode, SprintTrack } from './types';

export const GAME_CONFIG = {
  appId: 'lion-city-transfer',
  version: '2.3.0',
  appVersion: '2.3.0',
  fixedPort: 4176,

  // v2.1 Calm Untimed & Manual-Advance Pacing (no forced countdown timers or auto-flip!)
  timing: {
    manualAdvance: true,
    timersEnabled: false,
    hitAdvanceMs: 0,
    objectionBannerMs: 320,
    missPauseMs: 0,
    missEarlySkipGuardMs: 0,
    leechCardMinMs: 0,
    partnerSkillTimeoutMs: 0,
    antiMashFloorMs: 450,
    velocityFastTrackStage1Ms: 3200,
    velocityFastTrackStage2Ms: 5000,
  },

  // Soft reference durations (ms) retained for telemetry/analytics only — never enforce timeouts!
  promptBudgetsMs: {
    '1A_recog': 5200,
    '1B_audio': 5800,
    '2A_cloze': 8800,
    '2B_iyow': 8800,
    '2C_collocation': 7800,
    '3A_typing': 13000,
    '3B_nuance': 9200,
    '3C_summary': 12500,
  } as Record<PromptFormat, number>,

  // Implicit telemetry-to-FSRS rating thresholds (relaxed calm-reading RT windows in untimed mode)
  implicitGrading: {
    easyRatio: 0.35,
    goodRatio: 0.70,
    untimedEasyMaxMs: 4500,  // <4.5s effortless recall -> Easy (4)
    untimedGoodMaxMs: 12000, // 4.5s..12s calm recall -> Good (3); >=12s -> Hard (2)
  },

  // FSRS-5 sprint scheduler parameters
  fsrs: {
    retentionByMode: {
      '14d': 0.92,
      '30d': 0.90,
    } as Record<SprintMode, number>,
    defaultExamDaysByMode: {
      '14d': 14,
      '30d': 30,
    } as Record<SprintMode, number>,
    minMaxIntervalDays: 5,
    absoluteMaxIntervalDays: 30,
    examHorizonFactor: 0.7,
    examLockedStabilityDays: 14,
    stage2MinStabilityDays: 3,
    stage1InterSessionGapMs: 4 * 60 * 60 * 1000,
    fastTrackInitialStabilityDays: 8,
    verifiedSkipStabilityDays: 21,
  },

  // Daily sprint pacing & Track A/B/C tier order
  sprint: {
    dailyNewTargetByMode: {
      '14d': 45,
      '30d': 47,
    } as Record<SprintMode, number>,
    softThrottleDueThreshold: 150,
    hardThrottleDueThreshold: 180,
    softThrottleMinNew: 15,
    hardThrottleMinNew: 10,
    runMix: {
      dueRatio: 0.70,
      newRatio: 0.25,
      probeRatio: 0.05,
    },
    tierOrderByTrack: {
      A: ['Bridge', 'P0', 'P1', 'P2'],
      B: ['P0', 'P1', 'P2'],
      C: ['P1', 'P2', 'P0'],
    } as Record<SprintTrack, PriorityTier[]>,
  },

  // 4-Act Visual Novel + Ace Attorney Episode cadence (~28-36 active retrievals in ~3.5-4.5 min)
  acts: {
    investigationCount: 11,      // Act 1: Stage 1 Recognition & UK Listening (10-12)
    crossExamCount: 11,          // Act 2: Stage 2 Cloze / IYOW / Collocation (10-12)
    bossRebuttalStrikes: 5,      // Act 4: Stage 3 TAKE THAT! Production / Nuance / Summary (4-5)
    audioOnlyRatioInAct1: 0.22,
    stemAudioOnlyRatioInAct1: 0.35, // Higher UK lecture-listening checks for STEM Math/Physics/Chem
  },

  // Suspicion Clues (Quarantine) expanding micro-spacing (+30s -> +2m -> Final Rebuttal Sweep)
  quarantine: {
    step1MinPrompts: 3,
    step1MaxPrompts: 4,
    step1DelayMs: 28_000,
    step2MinPrompts: 10,
    step2MaxPrompts: 13,
    step2DelayMs: 105_000,
    leechRunMissThreshold: 3,
    leechLifetimeLapseThreshold: 5,
  },

  // Diagnostic triage thresholds (42 items: 38 real + 4 LexTALE pseudowords, untimed in v2.1)
  diagnostic: {
    timersEnabled: false,
    skipAccuracyThreshold: 0.85,
    skipAvgRtThresholdMs: 5500,
    maxAllowedPseudowordBluffs: 1,
    itemTimeBudgetMs: 6500,
  },

  // Scoring, Campus Coins & Bond XP rewards
  scoring: {
    baseByStage: {
      1: 100,
      2: 170,
      3: 260,
    } as Record<MasteryStage, number>,
    critBonusMultiplier: 1.5,
    maxComboMultiplier: 8,
    overclockPerHit: 12,
    overclockPerCrit: 18,
    baseEpisodeBondXp: 35,
    bondXpPerPerfectBonus: 15,
    bondXpPerLevel: 100,
    maxBondLevel: 10,
    baseEpisodeCoins: 60,
  },

  // v2.2 Library Review Center (图书馆复习中心) tuning
  review: {
    warmupPreviewCount: 10,
    requeueMinOffset: 3,
    requeueMaxOffset: 5,
    coinsPerCard: 3,
    minSessionCoins: 15,
    maxSessionCoins: 80,
    bondXpPerSession: 20,
  },

  // v2.3 Daily Vocabulary Recitation Statistics (每日背词统计)
  dailyStats: {
    defaultDailyWordGoal: 50,
    goalPresets: [30, 50, 80, 100] as readonly number[],
    minDailyWordGoal: 10,
    maxDailyWordGoal: 300,
    maxHistoryDaysStored: 180,
  },

  // Storage identifiers (distinct from signal-breaker so both games coexist peacefully!)
  storage: {
    idbName: 'lion_city_transfer_v1',
    idbVersion: 1,
    localStorageKey: 'lion_city_transfer_state_v1',
    maxSessionLogs: 150,
  },
} as const;
