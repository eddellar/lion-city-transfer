// Canonical TypeScript contracts for 《狮城转学生：校园大侦探》 (Lion City Transfer Student v2.0)
// Supports 2,750 items (2,150 SG Sec 4 O-Level 1184 English + 600 O-Level STEM Math/Physics/Chem/Lab).

import type { BadgeDef, BadgeId } from './story/badges';
import type {
  BackdropId,
  CharacterId,
  DialogueLine,
  DuelQuip,
  EmotionId,
  SpeakerId,
} from './story/characters';

export type {
  BackdropId,
  BadgeDef,
  BadgeId,
  CharacterId,
  DialogueLine,
  DuelQuip,
  EmotionId,
  SpeakerId,
};

export type ItemType = 'word' | 'phrasal_verb' | 'collocation' | 'discourse_marker';
export type EnglishTier = 'Bridge' | 'P0' | 'P1' | 'P2';
export type StemTier = 'STEM_Math' | 'STEM_Physics' | 'STEM_Chem' | 'STEM_Lab';
export type PriorityTier = EnglishTier | StemTier;
export type StudyScope = 'english' | 'stem' | 'all';

export interface StemSubjectFilter {
  math: boolean;
  physics: boolean;
  chem: boolean;
  lab: boolean;
}

export type CefrLevel = 'B1' | 'B2' | 'C1' | 'C2';
export type VocabCategory =
  | 'expository_academic'
  | 'narrative_descriptive'
  | 'tone_attitude'
  | 'summary_paraphrase'
  | 'phrasal_verb'
  | 'collocation'
  | 'confusable_editing'
  | 'uk_convention'
  | 'stem_math'
  | 'stem_physics'
  | 'stem_chem'
  | 'stem_lab_cmd';

export type PaperTag =
  | 'P1_Editing'
  | 'P1_Situational'
  | 'P1_Continuous'
  | 'P2_Visual'
  | 'P2_Narrative'
  | 'P2_Summary_IYOW'
  | 'P3_Listening'
  | 'P4_Oral';

export type ThemeTag =
  | 'digital_ai'
  | 'environment'
  | 'ageing_health'
  | 'heritage_society'
  | 'education_resilience'
  | 'civic_community'
  | 'narrative_general';

export type PartOfSpeech = 'verb' | 'noun' | 'adj' | 'adv' | 'phrasal_verb' | 'phrase' | 'conj';
export type TrapType =
  | 'morphological'
  | 'phonetic'
  | 'semantic_near'
  | 'collocation_mismatch'
  | 'register_mismatch'
  | 'antonym';
export type RegisterType =
  | 'formal_academic'
  | 'neutral_standard'
  | 'literary_descriptive'
  | 'semi_formal_spoken';

export interface OlevelCloze {
  sentence: string;
  sentence_cn?: string;
  answer: string;
  accepted_forms: string[];
  hint_rationale: string;
}

export interface ConfusableDistractor {
  word: string;
  trap_type: TrapType;
  why_wrong: string;
}

export interface SynonymRegisterNotes {
  synonyms: string[];
  antonyms?: string[];
  register: RegisterType;
  paraphrase_bridge?: string;
  usage_note: string;
}

export interface VocabAudioMeta {
  uk_asset: string | null;
  tts_fallback_lang: 'en-GB';
}

export interface VocabItem {
  id: string;
  headword: string;
  item_type: ItemType;
  tier: PriorityTier;
  cefr: CefrLevel;
  category: VocabCategory;
  paper_tags: PaperTag[];
  themes?: ThemeTag[];
  uk_ipa: string;
  pos: PartOfSpeech;
  word_family?: string[];
  en_definition: string;
  cn_gloss: string;
  olevel_cloze: OlevelCloze;
  collocations: string[];
  confusable_distractors: ConfusableDistractor[];
  synonym_register_notes: SynonymRegisterNotes;
  uk_spelling_note?: string | null;
  audio?: VocabAudioMeta;
  license_attribution: string[];
}

export interface DiagnosticItem {
  id: string;
  band: 0 | 1 | 2 | 3 | 4;
  is_pseudoword: boolean;
  headword: string;
  uk_ipa: string;
  pos: string;
  correct_en: string;
  correct_cn: string;
  distractors_en: string[];
  distractors_cn: string[];
}

export interface DiagnosticDataset {
  version: number;
  items: DiagnosticItem[];
}

export interface PackManifestEntry {
  id: string;
  tier: PriorityTier;
  file: string;
  count: number;
}

export interface DataManifest {
  version: number;
  schema: string;
  license: string;
  packs: PackManifestEntry[];
  diagnostic: string;
  distractorIndex: string;
  ukUsVariants: string;
  audioManifest: string;
}

export interface DistractorIndex {
  version: number;
  byPos: Record<string, string[]>;
  byCategory: Record<string, string[]>;
  byTier: Record<string, string[]>;
}

export interface UkUsVariantsData {
  version: number;
  usToUk: Record<string, string>;
}

export interface AudioClipRef {
  sprite: string;
  start: number;
  dur: number;
}

export interface AudioManifest {
  version: number;
  sprites: Record<string, string>;
  clips: Record<string, AudioClipRef>;
}

// ---------- Persistent Learner State, Story Progress & FSRS-5 ----------

export type MasteryStage = 1 | 2 | 3;
export type FsrsRatingNum = 1 | 2 | 3 | 4;
export type CardLifecycleStatus =
  | 'new'
  | 'learning'
  | 'review'
  | 'exam_locked'
  | 'assumed_known'
  | 'skip_pending_verify';

export interface SerializedFsrsCard {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: 0 | 1 | 2 | 3;
  last_review?: string;
}

export interface LearnerCard {
  wordId: string;
  stage: MasteryStage;
  stageStreak: number;
  stage2FormatsCleared: string[];
  status: CardLifecycleStatus;
  fsrs: SerializedFsrsCard;
  avgRtMs: number;
  reviewCount: number;
  isLeech: boolean;
  confusedWith: Record<string, number>;
  firstSeenDate?: string;
  lastReviewedAt?: string;
  lastStage1GoodAt?: string;
}

export type SprintTrack = 'A' | 'B' | 'C';
export type SprintMode = '14d' | '30d';
export type BgmTrackId = 'campus' | 'court' | 'boss';
export type BgmPresetId =
  | 'morning_piano'
  | 'nylon_breeze'
  | 'starlight_musicbox'
  | 'bamboo_kalimba'
  | 'cafe_marimba'
  | 'botanic_strings'
  | 'off';
export const DEFAULT_BGM_PRESET: Exclude<BgmPresetId, 'off'> = 'morning_piano';
export type AppMode = 'hub' | 'diagnostic' | 'episode' | 'review' | 'blossom';

export interface BgmPresetMeta {
  id: BgmPresetId;
  labelCn: string;
  shortLabelCn: string;
  labelEn: string;
  descCn: string;
  icon: string;
  file: string | null;
}

export const BGM_PRESETS: readonly BgmPresetMeta[] = [
  {
    id: 'morning_piano',
    labelCn: '晨光木钢琴',
    shortLabelCn: '晨光钢琴',
    labelEn: 'Morning Courtyard Piano (68 BPM)',
    descCn: 'D大调暖光钢琴与柔弦 · 清晨高效记忆',
    icon: '🌅',
    file: './assets/audio/bgm/bgm-morning-piano.mp3',
  },
  {
    id: 'nylon_breeze',
    labelCn: '午后尼龙吉他',
    shortLabelCn: '尼龙吉他',
    labelEn: 'Afternoon Nylon Guitar (72 BPM)',
    descCn: '木质指弹吉他与低音提琴 · 轻松伴读节奏',
    icon: '🎸',
    file: './assets/audio/bgm/bgm-nylon-breeze.mp3',
  },
  {
    id: 'starlight_musicbox',
    labelCn: '星夜八音盒',
    shortLabelCn: '星夜八音盒',
    labelEn: 'Starlight Music Box (62 BPM)',
    descCn: '温润丝绒八音盒与钢片琴 · 静谧晚间背词',
    icon: '✨',
    file: './assets/audio/bgm/bgm-starlight-musicbox.mp3',
  },
  {
    id: 'bamboo_kalimba',
    labelCn: '清泉拇指琴',
    shortLabelCn: '清泉拇指琴',
    labelEn: 'Bamboo Kalimba & Flute (66 BPM)',
    descCn: '五声清脆拇指琴、竹笛与微泉 · 禅意不犯困',
    icon: '🎋',
    file: './assets/audio/bgm/bgm-bamboo-kalimba.mp3',
  },
  {
    id: 'cafe_marimba',
    labelCn: '咖啡馆木琴漫步',
    shortLabelCn: '咖啡木琴',
    labelEn: 'Study Café Marimba (74 BPM)',
    descCn: '暖木马林巴与爵士颤音琴 · 轻快提神刷词',
    icon: '☕',
    file: './assets/audio/bgm/bgm-cafe-marimba.mp3',
  },
  {
    id: 'botanic_strings',
    labelCn: '植物园大提琴与长笛',
    shortLabelCn: '大提琴长笛',
    labelEn: 'Botanic Chamber Strings (60 BPM)',
    descCn: '60 BPM α波大提琴、长笛与竖琴 · 深度稳固记忆',
    icon: '🎻',
    file: './assets/audio/bgm/bgm-botanic-strings.mp3',
  },
  {
    id: 'off',
    labelCn: '关闭轻音乐',
    shortLabelCn: '轻音乐关',
    labelEn: 'Music Off',
    descCn: '完全静音，仅保留英式发音与交互音效',
    icon: '🔇',
    file: null,
  },
];

export interface DailyStudyLog {
  date: string;
  newWordIds: string[];
  reviewedWordIds: string[];
  spelledWordIds: string[];
  masteredWordIds: string[];
  attempts: number;
  correct: number;
  sessionsCompleted: number;
  studyTimeMs: number;
}

export interface DailyStatsDaySummary {
  date: string;
  shortLabel: string;
  weekdayCn: string;
  uniqueWords: number;
  newWords: number;
  reviewedWords: number;
  spelledWords: number;
  masteredWords: number;
  englishWords: number;
  stemWords: number;
  attempts: number;
  correct: number;
  accuracyPct: number;
  sessionsCompleted: number;
  studyMinutes: number;
  goal: number;
  goalProgressPct: number;
  goalReached: boolean;
  isToday: boolean;
  newWordIds: string[];
  reviewedWordIds: string[];
  spelledWordIds: string[];
}

export interface DailyStatsSnapshot {
  today: DailyStatsDaySummary;
  dailyGoal: number;
  currentStreakDays: number;
  longestStreakDays: number;
  totalActiveDays: number;
  weekTotalWords: number;
  monthTotalWords: number;
  avgDailyWords7d: number;
  avgDailyWordsActive: number;
  bestDay: { date: string; uniqueWords: number } | null;
  totalUniqueLearned: number;
  totalExamLocked: number;
  totalBankItems: number;
  last14Days: DailyStatsDaySummary[];
  last30Days: DailyStatsDaySummary[];
}

export interface BandDiagnosticSummary {
  correct: number;
  total: number;
  accuracy: number;
  avgRtMs: number;
  skipped: boolean;
}

export interface DiagnosticResponse {
  itemId: string;
  band: 0 | 1 | 2 | 3 | 4;
  isPseudoword: boolean;
  correct: boolean;
  bluffedPseudoword: boolean;
  rtMs: number;
}

export interface DiagnosticResult {
  completedAt: string;
  track: SprintTrack;
  bandScores: Record<1 | 2 | 3 | 4, BandDiagnosticSummary>;
  pseudowordBluffs: number;
  pseudowordTotal: number;
  assumedKnownBands: (1 | 2 | 3 | 4)[];
  estimatedCefr: 'B1' | 'B2' | 'C1';
  summaryText: string;
}

export interface LearnerProfile {
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  sprintMode: SprintMode;
  sprintStartDate: string;
  examDate?: string;
  track: SprintTrack;
  includeBridge: boolean;
  studyScope: StudyScope;
  stemFilter: StemSubjectFilter;
  dailyNewTarget: number;
  dailyWordGoal: number;
  muted: boolean;
  bgmMuted: boolean;
  bgmPreset: BgmPresetId;
  showCnGlossInStage2: boolean;
  stageCollapsed: boolean;
  diagnostic?: DiagnosticResult;
  totalRunsCompleted: number;
  totalRetrievals: number;
  currentStreakDays: number;
  lastActiveDate?: string;
  dailyNewIntroduced: Record<string, string[]>;
  dailyStudyLogs: Record<string, DailyStudyLog>;
}

export type UserProfile = LearnerProfile;

export interface StoryProgressState {
  currentCaseIndex: number;
  completedEpisodeIds: string[];
  solvedCaseIds: string[];
  endlessCompletedCount: number;
  stemEpisodesCompleted: number;
  stemCasesSolved: number;
  reviewSessionsCompleted: number;
  spellingCorrectTotal: number;
  bondXp: Record<CharacterId, number>;
  unlockedBadges: BadgeId[];
  campusCoins: number;
  totalObjections: number;
  perfectEpisodes: number;
  bestCombo: number;
  totalCluesCleared: number;
}

export interface SessionLog {
  id: string;
  caseId?: string;
  episodeId?: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  retrievals: number;
  correct: number;
  arpm: number;
  score: number;
  maxCombo: number;
  bossCleared: boolean;
  wordsMastered: number;
  leechesTriggered: number;
}

export interface PersistedState {
  version: 1;
  app?: 'lion-city-transfer' | 'signal-breaker-sg4';
  exportedAt: string;
  profile: LearnerProfile;
  story: StoryProgressState;
  cards: Record<string, LearnerCard>;
  sessions: SessionLog[];
}

export type StorageBackendKind = 'portable-file' | 'indexeddb' | 'localstorage' | 'memory';
export type AudioModeKind = 'mp3-sprites' | 'web-speech';

export interface ImportMergeSummary {
  cardsMerged: number;
  cardsAdded: number;
  sessionsAdded: number;
  importedLegacySignalBreaker: boolean;
}

// ---------- Visual Novel + Ace Attorney Episode Loop ----------

export type EpisodePhase =
  | 'dialogue_intro'
  | 'investigation_scan'
  | 'dialogue_court'
  | 'cross_examination'
  | 'partner_skill_draft'
  | 'dialogue_boss'
  | 'boss_redemption'
  | 'boss_rebuttal'
  | 'dialogue_solved'
  | 'episode_complete';

export type PromptFormat =
  | '1A_recog'
  | '1B_audio'
  | '2A_cloze'
  | '2B_iyow'
  | '2C_collocation'
  | '3A_typing'
  | '3B_nuance'
  | '3C_summary';

export interface PromptChoice {
  id: string;
  label: string;
  subLabel?: string;
  isCorrect: boolean;
  wordId?: string;
  whyWrong?: string;
}

export interface GamePrompt {
  uid: string;
  wordId: string;
  item: VocabItem;
  stage: MasteryStage;
  format: PromptFormat;
  phase: EpisodePhase;
  isSuspicionRetry: boolean;
  suspicionStep?: 1 | 2 | 3;
  isSkipVerification?: boolean;
  isProbe?: boolean;
  timeBudgetMs: number;
  badgeText: string;
  instruction: string;
  stemPrimary: string;
  stemSecondary?: string;
  audioOnly?: boolean;
  inputMode: 'choice' | 'production';
  choices?: PromptChoice[];
  expectedAnswer?: string;
  acceptedForms?: string[];
  prefixMask?: string;
  letterTiles?: string[];
  cnCue?: string;
  rootHint?: string;
}

export interface SuspicionEntry {
  wordId: string;
  headword: string;
  missesInRun: number;
  stageAtMiss: MasteryStage;
  step: 1 | 2 | 3;
  dueAfterPromptCount: number;
  dueAtMs: number;
  leechShown: boolean;
}

export interface SuspicionHudItem {
  wordId: string;
  headword: string;
  step: 1 | 2 | 3;
  readyInSec: number;
  isDue: boolean;
}

export type PartnerSkillId =
  | 'root_magnifier'
  | 'kopi_chrono'
  | 'red_pen_shield'
  | 'listening_focus';

export interface PartnerSkillDef {
  id: PartnerSkillId;
  owner: CharacterId;
  nameCn: string;
  nameEn: string;
  tag: string;
  descCn: string;
  descEn: string;
  charges: number;
}

export interface ActivePartnerSkill {
  id: PartnerSkillId;
  owner: CharacterId;
  nameCn: string;
  nameEn: string;
  tag: string;
  remainingCharges: number;
}

export interface SoftUsSpellingWarning {
  entered: string;
  expectedUk: string;
  note: string;
}

export type CourtCalloutKind =
  | 'EVIDENCE!'
  | 'OBJECTION!'
  | 'CRITICAL OBJECTION!'
  | 'TAKE THAT!'
  | 'CLUE CLEARED!'
  | 'HOLD IT!';

export interface AnswerEvaluation {
  correct: boolean;
  softUsSpellingWarning?: SoftUsSpellingWarning;
  rating: FsrsRatingNum;
  rtMs: number;
  pointsDelta: number;
  combo: number;
  isCrit: boolean;
  velocityFastTracked: boolean;
  shieldAbsorbed: boolean;
  enteredSuspicion: boolean;
  suspicionCleared: boolean;
  triggerLeechCard: boolean;
  leechItem?: VocabItem;
  correctDisplay: string;
  explanation: string;
  ukAudioWordId: string;
  stagePromotedTo?: MasteryStage;
  examLockedNow?: boolean;
  rivalDamage: number;
  callout?: CourtCalloutKind;
  partnerQuip?: DuelQuip;
  rivalQuip?: DuelQuip;
}

export interface ActiveEpisodeMeta {
  caseId: string;
  caseNumber: number;
  caseTitleCn: string;
  caseTitleEn: string;
  episodeId: string;
  episodeNumber: number;
  episodesInCase: number;
  episodeTitleCn: string;
  episodeTitleEn: string;
  isEndlessCommission: boolean;
  isStemCase: boolean;
  backdrop: BackdropId;
  partner: CharacterId;
  rival: CharacterId;
  focusCategories: VocabCategory[];
}

export interface ActiveDialogueState {
  phase: 'dialogue_intro' | 'dialogue_court' | 'dialogue_boss' | 'dialogue_solved';
  lines: readonly DialogueLine[];
  index: number;
  currentLine: DialogueLine;
  isLastLine: boolean;
}

export interface EpisodeSummary {
  caseId: string;
  episodeId: string;
  caseTitleCn: string;
  episodeTitleCn: string;
  isEndlessCommission: boolean;
  isStemCase: boolean;
  caseJustSolved: boolean;
  durationMs: number;
  retrievals: number;
  correct: number;
  accuracy: number;
  arpm: number;
  score: number;
  maxCombo: number;
  objectionsLanded: number;
  cluesCleared: number;
  fastTrackedCount: number;
  stagePromotions: number;
  examLockedCount: number;
  leechesCount: number;
  missedWordIds: string[];
  partnerId: CharacterId;
  bondXpGained: number;
  bondLevelBefore: number;
  bondLevelAfter: number;
  bondLeveledUp: boolean;
  coinsEarned: number;
  newlyUnlockedBadges: BadgeDef[];
}

export interface EpisodeHudSnapshot {
  mode: AppMode;
  phase: EpisodePhase;
  actNumber: number;
  actLabelCn: string;
  actLabelEn: string;
  backdrop: BackdropId;
  partner: CharacterId;
  partnerEmotion: EmotionId;
  rival: CharacterId;
  rivalEmotion: EmotionId;
  actPromptIndex: number;
  actPromptTotal: number;
  totalRetrievals: number;
  correctCount: number;
  score: number;
  combo: number;
  maxCombo: number;
  overclockPct: number;
  rivalHp: number;
  rivalMaxHp: number;
  suspicions: SuspicionHudItem[];
  activeSkill: ActivePartnerSkill | null;
  episodeMeta: ActiveEpisodeMeta | null;
  muted: boolean;
  bgmMuted: boolean;
  bgmPreset: BgmPresetId;
  showCnGlossInStage2: boolean;
  stageCollapsed: boolean;
  audioMode: AudioModeKind;
  mappedClipCount: number;
  isSandboxed: boolean;
  storageBackend: StorageBackendKind;
  elapsedMs: number;
}

export interface TierBreakdownStats {
  total: number;
  locked: number;
  active: number;
  unseen: number;
}

export interface CaseProgressView {
  caseId: string;
  caseNumber: number;
  titleCn: string;
  titleEn: string;
  synopsisCn: string;
  backdrop: BackdropId;
  partner: CharacterId;
  rival: CharacterId;
  focusCategories: VocabCategory[];
  episodesCompleted: number;
  episodesTotal: number;
  unlocked: boolean;
  solved: boolean;
  isStemCase: boolean;
  alwaysUnlocked: boolean;
  nextEpisodeNumber: number;
}

export interface PartnerBondView {
  id: CharacterId;
  xp: number;
  level: number;
  nextLevelXp: number | null;
  progressRatio: number;
  titleCn: string;
  titleEn: string;
  quoteCn: string;
  quoteEn: string;
}

export interface HubMetrics {
  totalBankItems: number;
  activePoolTotal: number;
  englishPoolTotal: number;
  stemPoolTotal: number;
  studyScope: StudyScope;
  stemFilter: StemSubjectFilter;
  includeBridge: boolean;
  showCnGlossInStage2: boolean;
  tierBreakdown: Record<PriorityTier, TierBreakdownStats>;
  stemBreakdown: Record<StemTier, TierBreakdownStats>;
  examLockedCount: number;
  stage3Count: number;
  stage2Count: number;
  stage1Count: number;
  assumedKnownCount: number;
  newRemainingCount: number;
  dueNowCount: number;
  leechCount: number;
  todayNewIntroduced: number;
  todayNewCap: number;
  todayReviewsCompleted: number;
  todayUniqueWords: number;
  todayReviewedWords: number;
  todaySpelledWords: number;
  todayDailyGoal: number;
  todayGoalReached: boolean;
  todayAccuracyPct: number;
  todayStudyMinutes: number;
  weekTotalWords: number;
  longestStreakDays: number;
  avgArpm: number;
  sprintDay: number;
  sprintTotalDays: number;
  daysUntilExam: number;
  storageBackend: StorageBackendKind;
  portableSavePath: string | null;
  lastSavedAt: string | null;
  audioMode: AudioModeKind;
  mappedClipCount: number;
  muted: boolean;
  bgmMuted: boolean;
  bgmPreset: BgmPresetId;
  paperCoverage: Record<'P1' | 'P2' | 'P3' | 'P4', { mastered: number; seen: number; total: number }>;
  // Visual Novel Story Hub telemetry
  cases: CaseProgressView[];
  casesSolvedCount: number;
  englishCasesSolvedCount: number;
  stemCasesSolvedCount: number;
  stemEpisodesCompletedCount: number;
  totalCasesCount: number;
  episodesCompletedCount: number;
  endlessUnlocked: boolean;
  endlessCompletedCount: number;
  campusCoins: number;
  bonds: Record<CharacterId, PartnerBondView>;
  unlockedBadgeIds: BadgeId[];
  totalBadgesCount: number;
}

export interface EvidenceNotebookEntry {
  wordId: string;
  headword: string;
  ukIpa: string;
  pos: PartOfSpeech;
  tier: PriorityTier;
  cnGloss: string;
  enDefinition: string;
  usageNote: string;
  stage: MasteryStage;
  status: CardLifecycleStatus;
  isLeech: boolean;
  lapses: number;
  reviewCount: number;
  lastReviewedAt?: string;
}

export interface EvidenceNotebookData {
  leeches: EvidenceNotebookEntry[];
  recentMissed: EvidenceNotebookEntry[];
  mastered: EvidenceNotebookEntry[];
  counts: { leeches: number; recentMissed: number; mastered: number };
}

// ---------- v2.2 Library Review Center & Full Manual Spelling Dictation ----------

export type SpellingDiffStatus = 'match' | 'wrong' | 'missing' | 'extra';

export interface SpellingDiffSegment {
  text: string;
  status: SpellingDiffStatus;
}

export interface ManualSpellingGrade {
  correct: boolean;
  exactMatch: boolean;
  softUsWarning: string | null;
  entered: string;
  expected: string;
  matchedForm?: string;
  diffSegments: SpellingDiffSegment[];
}

export interface RemediationSpellingGrade {
  passed: boolean;
  isUsSpellingRejection: boolean;
  entered: string;
  expected: string;
  matchedForm?: string;
  message: string;
  diffSegments: SpellingDiffSegment[];
}

export type ReviewBucket = 'today' | 'due' | 'missed' | 'all_learned' | 'locked';
export type ReviewSubject = 'all' | 'english' | 'math' | 'physics' | 'chem' | 'lab';
export type ReviewModeKind = 'flashcards' | 'spelling' | 'quiz' | 'audio';
export type FlashcardRating = 'forgot' | 'fuzzy' | 'solid';
export type ReviewQuizMode = 'mixed' | 'listening' | 'cloze_iyow' | 'spelling_trap';

export interface ReviewFilter {
  bucket: ReviewBucket;
  subject: ReviewSubject;
  limit?: number;
  shuffle?: boolean;
  allowWarmupPreview?: boolean;
}

export interface ReviewSubjectStat {
  learned: number;
  locked: number;
  due: number;
  missed: number;
  today: number;
  total: number;
}

export interface ReviewOverview {
  totalLearned: number;
  todayLearnedCount: number;
  dueNowCount: number;
  missedOrLeechCount: number;
  examLockedCount: number;
  learningCount: number;
  reviewSessionsCompleted: number;
  spellingCorrectTotal: number;
  bySubject: Record<ReviewSubject, ReviewSubjectStat>;
}

export interface ReviewFilteredResult {
  items: VocabItem[];
  totalMatched: number;
  isWarmupPreview: boolean;
}

export interface FlashcardView {
  item: VocabItem;
  card: LearnerCard;
  index: number;
  totalRemaining: number;
  completedCount: number;
  totalUnique: number;
  flipped: boolean;
  isRetry: boolean;
  isWarmupPreview: boolean;
}

export interface SpellingCardView {
  item: VocabItem;
  card: LearnerCard;
  index: number;
  totalRemaining: number;
  completedCount: number;
  totalUnique: number;
  blindAudioOnly: boolean;
  hintRevealCount: number;
  hintMask: string;
  maxHintLetters: number;
  usedHint: boolean;
  isRetry: boolean;
  isWarmupPreview: boolean;
  awaitingContinue: boolean;
  lastGrade: ManualSpellingGrade | null;
}

export interface SpellingSubmitResult {
  grade: ManualSpellingGrade;
  requeued: boolean;
  fsrsRating: FsrsRatingNum;
  usedHint: boolean;
  spellingCorrectTotal: number;
  card: SpellingCardView;
}

export interface ReviewQuizProgress {
  completedCount: number;
  totalRemaining: number;
  totalUnique: number;
  correctCount: number;
  totalAttempts: number;
  isWarmupPreview: boolean;
  quizMode: ReviewQuizMode;
  awaitingContinue: boolean;
}

export interface ReviewQuizResult {
  correct: boolean;
  softUsSpellingWarning?: SoftUsSpellingWarning;
  fsrsRating: FsrsRatingNum;
  requeued: boolean;
  correctDisplay: string;
  explanation: string;
  ukAudioWordId: string;
  progress: ReviewQuizProgress;
}

export interface ReviewSessionSummary {
  mode: ReviewModeKind;
  isWarmupPreview: boolean;
  totalUniqueWords: number;
  totalAttempts: number;
  cleanFirstTryCount: number;
  requeuedCount: number;
  accuracy: number;
  durationMs: number;
  coinsEarned: number;
  partnerId: CharacterId;
  bondXpGained: number;
  bondLevelBefore: number;
  bondLevelAfter: number;
  bondLeveledUp: boolean;
  newlyUnlockedBadges: BadgeDef[];
  reviewSessionsCompleted: number;
  spellingCorrectTotal: number;
}

export interface LearnedWordSearchEntry extends EvidenceNotebookEntry {
  category: VocabCategory;
  retrievability: number;
  isLearned: boolean;
}

// ---------- OpenGame QA Bridge Contract ----------

export interface OmSelfTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface OmGameBridge {
  getState: () => Record<string, unknown>;
  getStats: () => Record<string, unknown>;
  sendAction: (action: { type: string; payload?: unknown }) => Record<string, unknown>;
  runSelfTests: () => { passed: boolean; count: number; results: OmSelfTestResult[] };
}
