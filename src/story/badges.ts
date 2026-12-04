/**
 * 16 collectible Singapore-themed achievement badges (12 English + 2 STEM Lab +
 * 2 Library Review Center & Manual Spelling Dictation) with declarative unlock
 * conditions and a pure evaluator helper for 《狮城转学生：校园大侦探》.
 *
 * Self-contained module (zero external URLs, zero engine imports).
 */

export type BadgeId =
  | 'changi_freshman'
  | 'kopi_regular'
  | 'objection_ace'
  | 'flawless_debater'
  | 'combo_merlion'
  | 'fog_breaker'
  | 'bridge_crosser'
  | 'red_pen_approved'
  | 'bond_bloom'
  | 'bond_max'
  | 'merlion_detective'
  | 'olevel_scholar'
  | 'stem_pioneer'
  | 'lab_master'
  | 'review_keeper'
  | 'spelling_master';

export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BadgeMetric =
  | 'episodesCompleted'
  | 'casesSolved'
  | 'caseSolved'
  | 'totalObjections'
  | 'perfectEpisodes'
  | 'bestCombo'
  | 'cluesCleared'
  | 'bridgeMasteredCount'
  | 'ukMasteredCount'
  | 'maxBondLevel'
  | 'masteredCount'
  | 'stemEpisodesCompleted'
  | 'stemCasesSolved'
  | 'reviewSessionsCompleted'
  | 'spellingCorrectTotal';

export interface BadgeCondition {
  metric: BadgeMetric;
  target: number;
  /** Required only when metric === 'caseSolved'. */
  caseId?: string;
}

export interface BadgeDef {
  id: BadgeId;
  titleCn: string;
  titleEn: string;
  descCn: string;
  descEn: string;
  icon: string;
  accentColor: string;
  rarity: BadgeRarity;
  rewardCoins: number;
  condition: BadgeCondition;
}

/** Snapshot passed by the engine when evaluating newly unlocked badges. */
export interface BadgeProgressSnapshot {
  episodesCompleted: number;
  casesSolved: number;
  solvedCaseIds: readonly string[];
  totalObjections: number;
  perfectEpisodes: number;
  bestCombo: number;
  cluesCleared: number;
  bridgeMasteredCount: number;
  ukMasteredCount: number;
  maxBondLevel: number;
  masteredCount: number;
  stemEpisodesCompleted?: number;
  stemCasesSolved?: number;
  reviewSessionsCompleted?: number;
  spellingCorrectTotal?: number;
}

export const BADGES: readonly BadgeDef[] = [
  {
    id: 'changi_freshman',
    titleCn: '樟宜见习生',
    titleEn: 'Changi Freshman',
    descCn: '完成第 1 集鱼尾狮中学校园案件',
    descEn: 'Complete your very first campus mystery episode.',
    icon: '✈️',
    accentColor: '#38bdf8',
    rarity: 'common',
    rewardCoins: 40,
    condition: { metric: 'episodesCompleted', target: 1 },
  },
  {
    id: 'kopi_regular',
    titleCn: '食堂 Kopi 通',
    titleEn: 'Canteen Kopi Regular',
    descCn: '完整侦破第 2 章《食堂消失的秘制食谱》',
    descEn: 'Solve Case 2: The Missing Canteen Secret Recipe.',
    icon: '☕',
    accentColor: '#d97706',
    rarity: 'common',
    rewardCoins: 60,
    condition: { metric: 'caseSolved', caseId: 'case-02', target: 1 },
  },
  {
    id: 'objection_ace',
    titleCn: '异议达人',
    titleEn: 'Objection Ace',
    descCn: '在庭审交锋中累计打出 50 次精准反驳',
    descEn: 'Land 50 accurate cross-examination strikes.',
    icon: '⚖️',
    accentColor: '#f97316',
    rarity: 'rare',
    rewardCoins: 80,
    condition: { metric: 'totalObjections', target: 50 },
  },
  {
    id: 'flawless_debater',
    titleCn: '零失误辩手',
    titleEn: 'Flawless Debater',
    descCn: '以 0 失误完美通关任意一集校园案件',
    descEn: 'Complete any episode with zero misses.',
    icon: '💎',
    accentColor: '#22d3ee',
    rarity: 'rare',
    rewardCoins: 100,
    condition: { metric: 'perfectEpisodes', target: 1 },
  },
  {
    id: 'combo_merlion',
    titleCn: '鱼尾狮连击王',
    titleEn: 'Merlion Streak',
    descCn: '单局辩论连击数达到 12 连胜',
    descEn: 'Reach a 12x unbroken debate combo streak.',
    icon: '🦁',
    accentColor: '#eab308',
    rarity: 'rare',
    rewardCoins: 90,
    condition: { metric: 'bestCombo', target: 12 },
  },
  {
    id: 'fog_breaker',
    titleCn: '迷雾终结者',
    titleEn: 'Fog Breaker',
    descCn: '累计洗清 15 个迷雾疑点词（错题逆转）',
    descEn: 'Redeem 15 Suspicion Clues during investigations.',
    icon: '🔍',
    accentColor: '#10b981',
    rarity: 'rare',
    rewardCoins: 80,
    condition: { metric: 'cluesCleared', target: 15 },
  },
  {
    id: 'bridge_crosser',
    titleCn: '新中跨桥先锋',
    titleEn: 'Bridge Crosser',
    descCn: '扎实掌握 100 个初三→中四基础衔接词',
    descEn: 'Master 100 China G9 → SG4 Bridge words.',
    icon: '🌉',
    accentColor: '#14b8a6',
    rarity: 'epic',
    rewardCoins: 120,
    condition: { metric: 'bridgeMasteredCount', target: 100 },
  },
  {
    id: 'red_pen_approved',
    titleCn: '红笔英式认证',
    titleEn: 'Red-Pen Approved',
    descCn: '掌握 20 个英式/新加坡规范拼写与用法词',
    descEn: 'Master 20 British / Singapore English convention items.',
    icon: '✒️',
    accentColor: '#f43f5e',
    rarity: 'epic',
    rewardCoins: 120,
    condition: { metric: 'ukMasteredCount', target: 20 },
  },
  {
    id: 'bond_bloom',
    titleCn: '默契拍档',
    titleEn: 'Trusted Partner',
    descCn: '任意一名校园伙伴羁绊提升至 Lv.5',
    descEn: 'Reach Bond Level 5 with any campus companion.',
    icon: '🤝',
    accentColor: '#60a5fa',
    rarity: 'epic',
    rewardCoins: 100,
    condition: { metric: 'maxBondLevel', target: 5 },
  },
  {
    id: 'bond_max',
    titleCn: '羁绊满心',
    titleEn: 'Soulbound Squad',
    descCn: '任意一名校园伙伴羁绊达到满级 Lv.10',
    descEn: 'Reach max Bond Level 10 with any companion.',
    icon: '🌟',
    accentColor: '#f472b6',
    rarity: 'legendary',
    rewardCoins: 200,
    condition: { metric: 'maxBondLevel', target: 10 },
  },
  {
    id: 'merlion_detective',
    titleCn: '鱼尾狮大侦探',
    titleEn: 'Merlion Master Detective',
    descCn: '侦破全部 8 章鱼尾狮中学主线案件',
    descEn: 'Solve all 8 main Merlion Heights story cases.',
    icon: '🏆',
    accentColor: '#fbbf24',
    rarity: 'legendary',
    rewardCoins: 250,
    condition: { metric: 'casesSolved', target: 8 },
  },
  {
    id: 'olevel_scholar',
    titleCn: 'O-Level 词汇侦探',
    titleEn: 'O-Level Vocab Detective',
    descCn: '累计掌握 300 个新加坡中四核心词汇',
    descEn: 'Master 300 SG Sec 4 vocabulary items across all packs.',
    icon: '🎓',
    accentColor: '#a855f7',
    rarity: 'legendary',
    rewardCoins: 300,
    condition: { metric: 'masteredCount', target: 300 },
  },
  {
    id: 'stem_pioneer',
    titleCn: '理科破冰者',
    titleEn: 'STEM Pioneer',
    descCn: '完成任意 1 集数理化 STEM 实验室推理案件',
    descEn: 'Complete any 1 STEM Lab mystery episode.',
    icon: '🔬',
    accentColor: '#06b6d4',
    rarity: 'rare',
    rewardCoins: 80,
    condition: { metric: 'stemEpisodesCompleted', target: 1 },
  },
  {
    id: 'lab_master',
    titleCn: '狮城实验达人',
    titleEn: 'SG Lab Master',
    descCn: '完整侦破物理透镜案（Case 09）与化学滴定案（Case 10）',
    descEn: 'Solve both STEM Lab cases (Case 09 & Case 10).',
    icon: '⚗️',
    accentColor: '#10b981',
    rarity: 'epic',
    rewardCoins: 180,
    condition: { metric: 'stemCasesSolved', target: 2 },
  },
  {
    id: 'review_keeper',
    titleCn: '温故知新',
    titleEn: 'Review Keeper',
    descCn: '完成 1 次图书馆自习室专题复习',
    descEn: 'Complete 1 focused Library Review Center session.',
    icon: '📚',
    accentColor: '#0ea5e9',
    rarity: 'common',
    rewardCoins: 50,
    condition: { metric: 'reviewSessionsCompleted', target: 1 },
  },
  {
    id: 'spelling_master',
    titleCn: '默写达人',
    titleEn: 'Spelling Ace',
    descCn: '在全手动拼写听写模式累计精准拼对 10 个词汇',
    descEn: 'Spell 10 words accurately in Full Manual Spelling Dictation.',
    icon: '✍️',
    accentColor: '#ec4899',
    rarity: 'rare',
    rewardCoins: 90,
    condition: { metric: 'spellingCorrectTotal', target: 10 },
  },
];

export const BADGE_BY_ID: Record<BadgeId, BadgeDef> = Object.fromEntries(
  BADGES.map((b) => [b.id, b]),
) as Record<BadgeId, BadgeDef>;

/** Check whether a single badge condition is met by the current progress snapshot. */
export function isBadgeConditionMet(
  badge: BadgeDef,
  snapshot: BadgeProgressSnapshot,
): boolean {
  const { metric, target, caseId } = badge.condition;
  switch (metric) {
    case 'caseSolved':
      return Boolean(caseId && snapshot.solvedCaseIds.includes(caseId));
    case 'episodesCompleted':
      return snapshot.episodesCompleted >= target;
    case 'casesSolved':
      return snapshot.casesSolved >= target;
    case 'totalObjections':
      return snapshot.totalObjections >= target;
    case 'perfectEpisodes':
      return snapshot.perfectEpisodes >= target;
    case 'bestCombo':
      return snapshot.bestCombo >= target;
    case 'cluesCleared':
      return snapshot.cluesCleared >= target;
    case 'bridgeMasteredCount':
      return snapshot.bridgeMasteredCount >= target;
    case 'ukMasteredCount':
      return snapshot.ukMasteredCount >= target;
    case 'maxBondLevel':
      return snapshot.maxBondLevel >= target;
    case 'masteredCount':
      return snapshot.masteredCount >= target;
    case 'stemEpisodesCompleted':
      return (snapshot.stemEpisodesCompleted ?? 0) >= target;
    case 'stemCasesSolved':
      return (snapshot.stemCasesSolved ?? 0) >= target;
    case 'reviewSessionsCompleted':
      return (snapshot.reviewSessionsCompleted ?? 0) >= target;
    case 'spellingCorrectTotal':
      return (snapshot.spellingCorrectTotal ?? 0) >= target;
    default:
      return false;
  }
}

/** Return badges newly unlocked by `snapshot` that are not yet in `alreadyUnlocked`. */
export function evaluateNewBadges(
  snapshot: BadgeProgressSnapshot,
  alreadyUnlocked: readonly string[],
): BadgeDef[] {
  const unlockedSet = new Set(alreadyUnlocked);
  return BADGES.filter(
    (badge) => !unlockedSet.has(badge.id) && isBadgeConditionMet(badge, snapshot),
  );
}
