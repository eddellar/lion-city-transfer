import { recordDailySessionFinished, recordDailyWordActivity } from '../engine/daily-stats';
import { createInitialLearnerCard, isCardDue, reviewLearnerCard } from '../engine/fsrs';
import { CHARACTERS } from '../story/characters';
import type {
  CharacterId,
  PersistedState,
  PriorityTier,
  ThemeTag,
  UkUsVariantsData,
  VocabItem,
} from '../types';

export const LION_BLOSSOM_MAX_HEARTS = 3;
export const LION_BLOSSOM_INITIAL_HINTS = 2;

export type LionBlossomRuleMode = 'random' | 'chain' | 'chunk' | 'theme';
export type LionBlossomResolvedRule = 'chain' | 'chunk' | 'theme';
export type LionBlossomTimeLimitSec = 15 | 25 | 0;

export type LionBlossomThemeId =
  | ThemeTag
  | 'stem_math'
  | 'stem_physics'
  | 'stem_chem'
  | 'stem_lab_cmd';

export interface LionBlossomDictBundle {
  version: number;
  wordCount: number;
  words: string;
  irregularStems: Record<string, string>;
  themeExtras: Record<string, string[]>;
}

export interface LionBlossomChunkDef {
  id: string;
  value: string;
  label: string;
  badge: string;
  prompt: string;
  mode: 'substring' | 'double_letter';
}

export interface LionBlossomThemeDef {
  id: LionBlossomThemeId;
  icon: string;
  label: string;
  group: 'english' | 'stem';
  desc: string;
}

export const LION_BLOSSOM_THEMES: readonly LionBlossomThemeDef[] = [
  { id: 'environment', icon: '🌿', label: '环境与生态', group: 'english', desc: '气候变化、自然生态、低碳环保与可持续发展' },
  { id: 'digital_ai', icon: '🤖', label: '科技与数字 AI', group: 'english', desc: '人工智能、互联网隐私、科技革新与数字生活' },
  { id: 'ageing_health', icon: '🩺', label: '健康与医学', group: 'english', desc: '身心健康、医疗护理、老龄化社会与生活方式' },
  { id: 'education_resilience', icon: '🎓', label: '教育与成长', group: 'english', desc: '校园学习、坚毅品格、逆境成长与未来规划' },
  { id: 'civic_community', icon: '🏛️', label: '社会与公民', group: 'english', desc: '公共治理、社区互助、公平正义与公民责任' },
  { id: 'heritage_society', icon: '🏮', label: '文化与传承', group: 'english', desc: '传统文化、多元族群、历史遗产与身份认同' },
  { id: 'narrative_general', icon: '📖', label: '叙事与描写', group: 'english', desc: '人物心理、神态动作、氛围光影与高分写作词' },
  { id: 'stem_math', icon: '📐', label: 'STEM · 数学 Math', group: 'stem', desc: 'E-Math / A-Math 代数、几何、函数与概率术语' },
  { id: 'stem_physics', icon: '⚡', label: 'STEM · 物理 Physics', group: 'stem', desc: '力学、热学、光波电与能量单位术语' },
  { id: 'stem_chem', icon: '🧪', label: 'STEM · 化学 Chemistry', group: 'stem', desc: '原子键、酸碱盐、反应速率、金属与有机化学' },
  { id: 'stem_lab_cmd', icon: '🔬', label: 'STEM · 实验与审题', group: 'stem', desc: 'SEAB 理科审题指令词与实验室仪器操作词' },
];

export const LION_BLOSSOM_THEME_MAP: Record<LionBlossomThemeId, LionBlossomThemeDef> =
  Object.fromEntries(LION_BLOSSOM_THEMES.map((t) => [t.id, t])) as Record<
    LionBlossomThemeId,
    LionBlossomThemeDef
  >;

export const LION_BLOSSOM_CHUNKS: readonly LionBlossomChunkDef[] = [
  { id: 're', value: 're', label: '含「re」', badge: '令 · re', prompt: '打出包含「re」的英文词（如 resilient / reflect / reduce）', mode: 'substring' },
  { id: 'con', value: 'con', label: '含「con」', badge: '令 · con', prompt: '打出包含「con」的英文词（如 conserve / concept / constant）', mode: 'substring' },
  { id: 'in', value: 'in', label: '含「in」', badge: '令 · in', prompt: '打出包含「in」的英文词（如 inspire / linear / inertia）', mode: 'substring' },
  { id: 'pre', value: 'pre', label: '含「pre」', badge: '令 · pre', prompt: '打出包含「pre」的英文词（如 preserve / pressure / predict）', mode: 'substring' },
  { id: 'ex', value: 'ex', label: '含「ex」', badge: '令 · ex', prompt: '打出包含「ex」的英文词（如 expand / explain / exothermic）', mode: 'substring' },
  { id: 'de', value: 'de', label: '含「de」', badge: '令 · de', prompt: '打出包含「de」的英文词（如 deduce / density / debate）', mode: 'substring' },
  { id: 'pro', value: 'pro', label: '含「pro」', badge: '令 · pro', prompt: '打出包含「pro」的英文词（如 promote / proton / proof）', mode: 'substring' },
  { id: 'dis', value: 'dis', label: '含「dis」', badge: '令 · dis', prompt: '打出包含「dis」的英文词（如 distinct / dissolve / distance）', mode: 'substring' },
  { id: 'tion', value: 'tion', label: '含「tion」', badge: '令 · tion', prompt: '打出包含名词后缀「tion」的英文词（如 equation / friction / solution）', mode: 'substring' },
  { id: 'ment', value: 'ment', label: '含「ment」', badge: '令 · ment', prompt: '打出包含「ment」的英文词（如 element / argument / environment）', mode: 'substring' },
  { id: 'ive', value: 'ive', label: '含「ive」', badge: '令 · ive', prompt: '打出包含「ive」的英文词（如 objective / reactive / derive）', mode: 'substring' },
  { id: 'ous', value: 'ous', label: '含「ous」', badge: '令 · ous', prompt: '打出包含「ous」的英文词（如 cautious / porous / luminous）', mode: 'substring' },
  { id: 'al', value: 'al', label: '含「al」', badge: '令 · al', prompt: '打出包含「al」的英文词（如 thermal / neutral / ethical）', mode: 'substring' },
  { id: 'ate', value: 'ate', label: '含「ate」', badge: '令 · ate', prompt: '打出包含「ate」的英文词（如 mitigate / advocate / carbonate）', mode: 'substring' },
  { id: 'able', value: 'able', label: '含「able」', badge: '令 · able', prompt: '打出包含「able」的英文词（如 sustainable / variable / reliable）', mode: 'substring' },
  { id: 'ea', value: 'ea', label: '含「ea」', badge: '令 · ea', prompt: '打出包含「ea」的英文词（如 measure / heat / feature）', mode: 'substring' },
  { id: 'ch', value: 'ch', label: '含「ch」', badge: '令 · ch', prompt: '打出包含「ch」的英文词（如 chemical / charge / challenge）', mode: 'substring' },
  { id: 'th', value: 'th', label: '含「th」', badge: '令 · th', prompt: '打出包含「th」的英文词（如 theory / thermal / empathy）', mode: 'substring' },
  { id: 'ph', value: 'ph', label: '含「ph」', badge: '令 · ph', prompt: '打出包含「ph」的英文词（如 graph / physics / atmosphere）', mode: 'substring' },
  { id: 'er', value: 'er', label: '含「er」', badge: '令 · er', prompt: '打出包含「er」的英文词（如 energy / filter / preserve）', mode: 'substring' },
  { id: 'or', value: 'or', label: '含「or」', badge: '令 · or', prompt: '打出包含「or」的英文词（如 force / orbit / vector）', mode: 'substring' },
  { id: 'ar', value: 'ar', label: '含「ar」', badge: '令 · ar', prompt: '打出包含「ar」的英文词（如 carbon / linear / parallel）', mode: 'substring' },
  { id: 'ing', value: 'ing', label: '含「ing」', badge: '令 · ing', prompt: '打出包含「ing」的英文词（如 spring / boiling / compelling）', mode: 'substring' },
  { id: 'double', value: 'double', label: '双写字母令', badge: '令 · 双写', prompt: '打出包含连续双写字母的英文词（如 parallel / mass / diffusion / assess）', mode: 'double_letter' },
];

export const LION_BLOSSOM_CHUNK_MAP: Record<string, LionBlossomChunkDef> = Object.fromEntries(
  LION_BLOSSOM_CHUNKS.map((c) => [c.id, c]),
);

export interface LionBossProfile {
  id: CharacterId;
  difficultyLabel: string;
  tierBadge: string;
  preferredTiers: PriorityTier[];
  baseStumbleRate: number;
  stumblePerTurn: number;
  maxStumbleRate: number;
  minDelayMs: number;
  maxDelayMs: number;
  examPreference: number;
  introQuote: string;
  onPlayerCrit: string;
  onAiStumble: string;
  onWin: string;
  onLose: string;
}

export const LION_BOSS_PROFILES: Record<CharacterId, LionBossProfile> = {
  weilin: {
    id: 'weilin',
    difficultyLabel: '热身级 · 班长陪练',
    tierBadge: 'Bridge / P0',
    preferredTiers: ['Bridge', 'P0'],
    baseStumbleRate: 0.14,
    stumblePerTurn: 0.028,
    maxStumbleRate: 0.46,
    minDelayMs: 2000,
    maxDelayMs: 3800,
    examPreference: 0.62,
    introQuote: '别紧张，先用最顺手的词找找飞花节奏，我随时陪你热身！',
    onPlayerCrit: '漂亮！这个考纲词用得太精准了，笔记记下来！',
    onAiStumble: '唔……我卡壳了！这回合算你占先机！',
    onWin: '哇，完全跟不上你的词速了！你今天状态太棒！',
    onLose: '差一点点就能翻盘啦，喝口水我们再来一局！',
  },
  aisha: {
    id: 'aisha',
    difficultyLabel: '进阶组 · 辩论搭档',
    tierBadge: 'P0 / P1',
    preferredTiers: ['P0', 'P1', 'Bridge'],
    baseStumbleRate: 0.09,
    stumblePerTurn: 0.02,
    maxStumbleRate: 0.34,
    minDelayMs: 1700,
    maxDelayMs: 3200,
    examPreference: 0.78,
    introQuote: '欢迎来到鱼尾狮辩论社！接得住我的话题词和论述动词吗？',
    onPlayerCrit: 'Objection 级别的考纲暴击！你的词汇量在飞速上涨！',
    onAiStumble: '竟然被你逼进死胡同了……不愧是我的王牌搭档！',
    onWin: '精彩绝伦的对决！你已经具备辩论社主力的底气了！',
    onLose: '这局节奏很快，复盘一下刚才那几个高分词，下局赢回来！',
  },
  marcus: {
    id: 'marcus',
    difficultyLabel: '硬核组 · 学科宿敌',
    tierBadge: 'P1 / P2 + STEM',
    preferredTiers: ['P1', 'P2', 'STEM_Math', 'STEM_Physics', 'STEM_Chem', 'STEM_Lab'],
    baseStumbleRate: 0.05,
    stumblePerTurn: 0.015,
    maxStumbleRate: 0.24,
    minDelayMs: 1400,
    maxDelayMs: 2700,
    examPreference: 0.88,
    introQuote: '哼，光会日常词可赢不了我——数理化术语和高阶词一起上吧！',
    onPlayerCrit: '啧……有点东西，居然连这个 O-Level 词都甩得出来。',
    onAiStumble: '可恶，脑子突然短路了……算你走运！',
    onWin: '……我认输。你的词汇储备确实超过我预期了。',
    onLose: '还差得远呢！把复盘列表里的词记熟再来挑战我吧。',
  },
  mstan: {
    id: 'mstan',
    difficultyLabel: '宗师级 · 陈老师守擂',
    tierBadge: '全库 C1/C2 终极',
    preferredTiers: ['P2', 'P1', 'P0', 'STEM_Chem', 'STEM_Physics', 'STEM_Math', 'STEM_Lab'],
    baseStumbleRate: 0.025,
    stumblePerTurn: 0.01,
    maxStumbleRate: 0.16,
    minDelayMs: 1200,
    maxDelayMs: 2300,
    examPreference: 0.94,
    introQuote: '来吧，检验一下你的 O-Level 词汇主动提取速度——记得注意英式拼写规范哦。',
    onPlayerCrit: 'Exemplary! 考官看到这个精准用词一定会眼前一亮！',
    onAiStumble: '哈哈，后生可畏，老师这一回合甘拜下风！',
    onWin: '太出色了！你已经能把考纲词汇自如地化为己用！',
    onLose: '很棒的拉锯战！把刚才出现的高阶词顺手听一遍，收获就到手了。',
  },
};

export interface LionBlossomTokenState {
  rule: LionBlossomResolvedRule;
  label: string;
  prompt: string;
  badge: string;
  letter?: string;
  chunkId?: string;
  chunkValue?: string;
  themeId?: LionBlossomThemeId;
  hintNote?: string;
}

export interface LionBlossomUsReminder {
  entered: string;
  expectedUk: string;
  note: string;
}

export interface LionBlossomHistoryEntry {
  turnNumber: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  isBot: boolean;
  word: string;
  displayWord: string;
  tier: 'exam_crit' | 'common_ok' | 'parent_override';
  points: number;
  vocabItem?: VocabItem;
  usReminder?: LionBlossomUsReminder;
  tokenBadge: string;
  timestamp: number;
}

export interface LionBlossomHintPayload {
  cnGloss: string;
  firstLetter: string;
  letterCount: number;
  tierLabel: string;
}

const FRIENDLY_START_LETTERS = 'abcdefghiklmnoprstw'.split('');

const STEM_PROTECTED_WORDS = new Set([
  'as', 'is', 'us', 'his', 'this', 'yes', 'bus', 'gas', 'plus', 'thus', 'lens',
  'news', 'glass', 'grass', 'class', 'dress', 'chess', 'press', 'stress', 'bless',
  'guess', 'mess', 'less', 'cross', 'boss', 'loss', 'toss', 'moss', 'pass', 'mass',
  'bass', 'miss', 'kiss', 'hiss', 'bliss', 'series', 'species', 'focus', 'bonus',
  'virus', 'campus', 'status', 'radius', 'genius', 'chaos', 'atlas', 'canvas',
  'king', 'ring', 'sing', 'wing', 'bring', 'spring', 'string', 'thing', 'swing',
  'sting', 'cling', 'fling', 'sling', 'wring', 'during', 'morning', 'evening',
  'ceiling', 'building', 'feeling', 'meaning', 'wedding', 'pudding', 'nothing',
  'something', 'anything', 'everything', 'bed', 'red', 'fed', 'led', 'shed', 'sled',
  'speed', 'seed', 'need', 'feed', 'weed', 'bleed', 'breed', 'greed', 'reed', 'steed',
  'her', 'per', 'water', 'winter', 'summer', 'letter', 'butter', 'better', 'river',
  'silver', 'finger', 'dinner', 'corner', 'flower', 'shower', 'tower', 'power',
  'paper', 'tiger', 'spider', 'mother', 'father', 'brother', 'sister', 'teacher',
  'number', 'member', 'center', 'centre', 'master', 'poster', 'monster', 'matter',
  'forest', 'honest', 'interest', 'harvest', 'contest', 'modest', 'chest', 'guest',
  'nest', 'rest', 'test', 'west', 'best', 'east', 'axis', 'basis', 'crisis', 'analysis',
]);

export interface LionBlossomIndex {
  dictSet: Set<string>;
  irregularStems: Record<string, string>;
  examSingleWords: VocabItem[];
  examByLower: Map<string, VocabItem>;
  examByTheme: Record<LionBlossomThemeId, VocabItem[]>;
  themeAllowedSet: Record<LionBlossomThemeId, Set<string>>;
  variants: UkUsVariantsData;
  ukToUs: Record<string, string>;
}

function emptyThemeRecord<T>(factory: () => T): Record<LionBlossomThemeId, T> {
  return {
    environment: factory(),
    digital_ai: factory(),
    ageing_health: factory(),
    education_resilience: factory(),
    civic_community: factory(),
    heritage_society: factory(),
    narrative_general: factory(),
    stem_math: factory(),
    stem_physics: factory(),
    stem_chem: factory(),
    stem_lab_cmd: factory(),
  };
}

export function buildLionBlossomIndex(
  bank: VocabItem[],
  variants: UkUsVariantsData,
  dictBundle: LionBlossomDictBundle,
): LionBlossomIndex {
  const dictSet = new Set<string>();
  for (const w of dictBundle.words.split(/\s+/)) {
    const clean = w.trim().toLowerCase();
    if (clean) dictSet.add(clean);
  }

  const examSingleWords: VocabItem[] = [];
  const examByLower = new Map<string, VocabItem>();
  const examByTheme = emptyThemeRecord<VocabItem[]>(() => []);
  const themeAllowedSet = emptyThemeRecord<Set<string>>(() => new Set<string>());

  for (const [themeId, extras] of Object.entries(dictBundle.themeExtras || {})) {
    const set = themeAllowedSet[themeId as LionBlossomThemeId];
    if (!set) continue;
    for (const w of extras) {
      const low = w.trim().toLowerCase();
      if (low) {
        set.add(low);
        dictSet.add(low);
      }
    }
  }

  const ukToUs: Record<string, string> = {};
  for (const [us, uk] of Object.entries(variants.usToUk || {})) {
    const usLow = us.trim().toLowerCase();
    const ukLow = uk.trim().toLowerCase();
    if (usLow && ukLow && !ukToUs[ukLow]) {
      ukToUs[ukLow] = usLow;
    }
  }

  for (const item of bank) {
    const low = item.headword.trim().toLowerCase();
    if (!/^[a-z]{2,24}$/.test(low)) continue;
    examSingleWords.push(item);
    dictSet.add(low);
    if (!examByLower.has(low)) examByLower.set(low, item);

    const usTwin = ukToUs[low];
    const ukTwin = variants.usToUk?.[low]?.toLowerCase();
    if (usTwin && /^[a-z]+$/.test(usTwin)) {
      dictSet.add(usTwin);
      if (!examByLower.has(usTwin)) examByLower.set(usTwin, item);
    }
    if (ukTwin && /^[a-z]+$/.test(ukTwin)) {
      dictSet.add(ukTwin);
      if (!examByLower.has(ukTwin)) examByLower.set(ukTwin, item);
    }

    // Tag into STEM category themes
    if (
      item.category === 'stem_math' ||
      item.category === 'stem_physics' ||
      item.category === 'stem_chem' ||
      item.category === 'stem_lab_cmd'
    ) {
      examByTheme[item.category].push(item);
      themeAllowedSet[item.category].add(low);
      if (usTwin) themeAllowedSet[item.category].add(usTwin);
    } else {
      for (const th of item.themes ?? []) {
        if (examByTheme[th]) {
          examByTheme[th].push(item);
          themeAllowedSet[th].add(low);
          if (usTwin) themeAllowedSet[th].add(usTwin);
        }
      }
    }
  }

  return {
    dictSet,
    irregularStems: dictBundle.irregularStems || {},
    examSingleWords,
    examByLower,
    examByTheme,
    themeAllowedSet,
    variants,
    ukToUs,
  };
}

function detectUsToUkSpellings(
  low: string,
  variants: UkUsVariantsData,
): string | null {
  const mapped = variants.usToUk?.[low]?.toLowerCase();
  if (mapped && mapped !== low) return mapped;

  if (low.includes('color')) return low.replace(/color/g, 'colour');
  if (low.includes('favor')) return low.replace(/favor/g, 'favour');
  if (low.includes('behavior')) return low.replace(/behavior/g, 'behaviour');
  if (low.includes('labor')) return low.replace(/labor/g, 'labour');
  if (low.includes('center')) return low.replace(/center/g, 'centre');
  if (low.includes('vapor')) return low.replace(/vapor/g, 'vapour');
  if (low.includes('aluminum')) return low.replace(/aluminum/g, 'aluminium');
  if (low.includes('defense')) return low.replace(/defense/g, 'defence');
  if (low.includes('offense')) return low.replace(/offense/g, 'offence');
  if (low.includes('skeptic')) return low.replace(/skeptic/g, 'sceptic');
  if (low === 'meter' || low === 'meters') return low.replace('meter', 'metre');
  if (low === 'liter' || low === 'liters') return low.replace('liter', 'litre');
  if (/ize(s|d)?$/.test(low)) return low.replace(/ize(s|d)?$/, 'ise$1');
  if (/izing$/.test(low)) return low.replace(/izing$/, 'ising');
  if (/ization(s)?$/.test(low)) return low.replace(/ization(s)?$/, 'isation$1');
  if (/yze(s|d)?$/.test(low)) return low.replace(/yze(s|d)?$/, 'yse$1');
  if (/yzing$/.test(low)) return low.replace(/yzing$/, 'ysing');
  return null;
}

export function getLionInflectionStem(word: string, index: LionBlossomIndex): string {
  const low = word.trim().toLowerCase();
  if (!low || low.length <= 2) return low;

  const ukForm = detectUsToUkSpellings(low, index.variants) || low;
  const canonical = index.ukToUs[ukForm] || ukForm;
  if (index.irregularStems[canonical]) return index.irregularStems[canonical];
  if (index.irregularStems[low]) return index.irregularStems[low];
  if (STEM_PROTECTED_WORDS.has(canonical) || STEM_PROTECTED_WORDS.has(low)) return low;

  const hasBase = (cand: string): boolean => cand.length >= 3 && index.dictSet.has(cand);

  if (canonical.length >= 5 && canonical.endsWith('ies')) {
    const cand = `${canonical.slice(0, -3)}y`;
    if (hasBase(cand)) return cand;
  }
  if (canonical.length >= 5 && /(?:ch|sh|x|z|s|o)es$/.test(canonical)) {
    const cand = canonical.slice(0, -2);
    if (hasBase(cand)) return cand;
  }
  if (
    canonical.length >= 4 &&
    canonical.endsWith('s') &&
    !canonical.endsWith('ss') &&
    !canonical.endsWith('us') &&
    !canonical.endsWith('is')
  ) {
    const cand = canonical.slice(0, -1);
    if (hasBase(cand)) return cand;
  }
  if (canonical.length >= 5 && canonical.endsWith('ied')) {
    const cand = `${canonical.slice(0, -3)}y`;
    if (hasBase(cand)) return cand;
  }
  if (canonical.length >= 5 && canonical.endsWith('ed')) {
    const noEd = canonical.slice(0, -2);
    if (hasBase(noEd)) return noEd;
    const noD = canonical.slice(0, -1);
    if (hasBase(noD)) return noD;
    if (noEd.length >= 4 && noEd[noEd.length - 1] === noEd[noEd.length - 2]) {
      const undoubled = noEd.slice(0, -1);
      if (hasBase(undoubled)) return undoubled;
    }
  }
  if (canonical.length >= 6 && canonical.endsWith('ing')) {
    const base = canonical.slice(0, -3);
    if (hasBase(base)) return base;
    if (hasBase(`${base}e`)) return `${base}e`;
    if (base.length >= 4 && base[base.length - 1] === base[base.length - 2]) {
      const undoubled = base.slice(0, -1);
      if (hasBase(undoubled)) return undoubled;
    }
  }
  return canonical;
}

export function lionWordMatchesToken(
  word: string,
  token: LionBlossomTokenState,
  index: LionBlossomIndex,
): boolean {
  const low = word.trim().toLowerCase();
  if (!low) return false;
  if (token.rule === 'chain') {
    return Boolean(token.letter && low.startsWith(token.letter.toLowerCase()));
  }
  if (token.rule === 'chunk') {
    const def = token.chunkId ? LION_BLOSSOM_CHUNK_MAP[token.chunkId] : undefined;
    if (!def) return false;
    if (def.mode === 'double_letter') return /([a-z])\1/.test(low);
    return low.includes(def.value);
  }
  if (token.rule === 'theme' && token.themeId) {
    const set = index.themeAllowedSet[token.themeId];
    if (!set) return false;
    if (set.has(low)) return true;
    const uk = detectUsToUkSpellings(low, index.variants);
    if (uk && set.has(uk)) return true;
    const stem = getLionInflectionStem(low, index);
    return set.has(stem);
  }
  return false;
}

export function createLionChainToken(letter: string, note?: string): LionBlossomTokenState {
  const ch = letter.trim().toUpperCase().slice(0, 1) || 'S';
  return {
    rule: 'chain',
    letter: ch.toLowerCase(),
    label: `首字母「${ch}」接龙`,
    badge: `接龙 · ${ch}`,
    prompt: `打出以字母「${ch}」开头的英文词（命中 O-Level / STEM 考纲词双倍暴击）`,
    hintNote: note,
  };
}

export function createLionChunkToken(chunkId: string): LionBlossomTokenState {
  const def = LION_BLOSSOM_CHUNK_MAP[chunkId] ?? LION_BLOSSOM_CHUNKS[0];
  return {
    rule: 'chunk',
    chunkId: def.id,
    chunkValue: def.value,
    label: def.label,
    badge: def.badge,
    prompt: def.prompt,
  };
}

export function createLionThemeToken(themeId: LionBlossomThemeId): LionBlossomTokenState {
  const def = LION_BLOSSOM_THEME_MAP[themeId] ?? LION_BLOSSOM_THEMES[0];
  return {
    rule: 'theme',
    themeId: def.id,
    label: `${def.icon} ${def.label}`,
    badge: `${def.group === 'stem' ? 'STEM' : '话题'} · ${def.label.replace(/^STEM · /, '').slice(0, 5)}`,
    prompt: `围绕【${def.label}】（${def.desc}）轮流出词`,
  };
}

export function pickLionInitialToken(
  ruleMode: LionBlossomRuleMode,
  rng: () => number = Math.random,
  specific?: { chunkId?: string; themeId?: LionBlossomThemeId; letter?: string },
  excludeBadge?: string,
): LionBlossomTokenState {
  const resolved: LionBlossomResolvedRule =
    ruleMode === 'random'
      ? (['chain', 'chunk', 'theme'] as LionBlossomResolvedRule[])[Math.floor(rng() * 3) % 3]
      : ruleMode;

  if (resolved === 'chain') {
    if (specific?.letter && /^[a-zA-Z]$/.test(specific.letter)) {
      return createLionChainToken(specific.letter);
    }
    const pool = FRIENDLY_START_LETTERS.filter((l) => `接龙 · ${l.toUpperCase()}` !== excludeBadge);
    return createLionChainToken(pool[Math.floor(rng() * pool.length)] || 's');
  }

  if (resolved === 'chunk') {
    if (specific?.chunkId && LION_BLOSSOM_CHUNK_MAP[specific.chunkId]) {
      return createLionChunkToken(specific.chunkId);
    }
    const pool = LION_BLOSSOM_CHUNKS.filter((c) => c.badge !== excludeBadge);
    const chosen = pool[Math.floor(rng() * pool.length)] || LION_BLOSSOM_CHUNKS[0];
    return createLionChunkToken(chosen.id);
  }

  if (specific?.themeId && LION_BLOSSOM_THEME_MAP[specific.themeId]) {
    return createLionThemeToken(specific.themeId);
  }
  const pool = LION_BLOSSOM_THEMES.filter((t) => createLionThemeToken(t.id).badge !== excludeBadge);
  const chosen = pool[Math.floor(rng() * pool.length)] || LION_BLOSSOM_THEMES[0];
  return createLionThemeToken(chosen.id);
}

export function advanceLionChainToken(
  word: string,
  usedWords: Set<string>,
  index: LionBlossomIndex,
): LionBlossomTokenState {
  const low = word.trim().toLowerCase();
  const tail = low[low.length - 1] || 'e';

  const countAvail = (letter: string): number => {
    let n = 0;
    for (const w of index.dictSet) {
      if (w.startsWith(letter) && !usedWords.has(w)) {
        n += 1;
        if (n >= 8) return n;
      }
    }
    return n;
  };

  if (tail !== 'x' && tail !== 'z' && tail !== 'q' && countAvail(tail) >= 5) {
    return createLionChainToken(tail);
  }
  if (countAvail(tail) >= 8) {
    return createLionChainToken(tail);
  }
  for (let i = low.length - 2; i >= 0; i -= 1) {
    const alt = low[i];
    if (alt !== 'x' && alt !== 'z' && alt !== 'q' && countAvail(alt) >= 5) {
      return createLionChainToken(
        alt,
        `尾字母「${tail.toUpperCase()}」稀有，自动顺延为「${alt.toUpperCase()}」`,
      );
    }
  }
  return createLionChainToken('e', `尾字母「${tail.toUpperCase()}」词量耗尽，自动切为「E」`);
}

export interface LionBlossomValidationResult {
  ok: boolean;
  penalizeHeart: boolean;
  reason?: string;
  allowParentOverride?: boolean;
  word: string;
  canonicalWord: string;
  stem: string;
  tier?: 'exam_crit' | 'common_ok';
  vocabItem?: VocabItem;
  usReminder?: LionBlossomUsReminder;
  points: number;
}

export function validateLionBlossomSubmission(params: {
  rawInput: string;
  token: LionBlossomTokenState;
  usedWords: Set<string>;
  usedStems: Map<string, string>;
  streak: number;
  index: LionBlossomIndex;
}): LionBlossomValidationResult {
  const raw = String(params.rawInput || '').trim();
  if (!raw) {
    return {
      ok: false,
      penalizeHeart: false,
      reason: '请先输入一个英文单词再出招！',
      word: '',
      canonicalWord: '',
      stem: '',
      points: 0,
    };
  }
  if (!/^[a-zA-Z]+$/.test(raw)) {
    return {
      ok: false,
      penalizeHeart: false,
      reason: '请仅输入纯英文字母（不含空格或符号）',
      word: raw.toLowerCase(),
      canonicalWord: raw.toLowerCase(),
      stem: '',
      points: 0,
    };
  }
  const low = raw.toLowerCase();
  if (low.length < 2) {
    return {
      ok: false,
      penalizeHeart: false,
      reason: '单词至少需要 2 个字母哦！',
      word: low,
      canonicalWord: low,
      stem: low,
      points: 0,
    };
  }

  // Gentle Singapore BrE detection: accepts US spelling without breaking flow,
  // resolves to canonical BrE exam item if applicable, and surfaces an amber reminder!
  const ukCandidate = detectUsToUkSpellings(low, params.index.variants);
  const ukExists = Boolean(
    ukCandidate &&
      ukCandidate !== low &&
      (params.index.examByLower.has(ukCandidate) || params.index.dictSet.has(ukCandidate)),
  );
  const canonicalWord = ukExists && ukCandidate ? ukCandidate : low;
  const stem = getLionInflectionStem(canonicalWord, params.index);

  if (params.usedWords.has(low) || params.usedWords.has(canonicalWord)) {
    return {
      ok: false,
      penalizeHeart: false,
      reason: `「${low}」本局已经用过啦，换一个词吧！`,
      word: low,
      canonicalWord,
      stem,
      points: 0,
    };
  }
  const prevByStem = params.usedStems.get(stem);
  if (prevByStem) {
    return {
      ok: false,
      penalizeHeart: false,
      reason: `「${low}」与已用词「${prevByStem}」为同一词形变化，不能重复刷分，请换词！`,
      word: low,
      canonicalWord,
      stem,
      points: 0,
    };
  }

  const vocabItem =
    params.index.examByLower.get(canonicalWord) ?? params.index.examByLower.get(low);
  const inDict =
    Boolean(vocabItem) ||
    params.index.dictSet.has(low) ||
    params.index.dictSet.has(canonicalWord);

  if (!inDict) {
    return {
      ok: false,
      penalizeHeart: true,
      reason: `词典未收录「${low}」，检查一下拼写哦（-1 ❤）`,
      allowParentOverride: params.token.rule === 'theme',
      word: low,
      canonicalWord,
      stem,
      points: 0,
    };
  }

  const matched =
    lionWordMatchesToken(low, params.token, params.index) ||
    lionWordMatchesToken(canonicalWord, params.token, params.index);

  if (!matched) {
    if (params.token.rule === 'chain') {
      return {
        ok: false,
        penalizeHeart: true,
        reason: `「${low}」不是以字母「${(params.token.letter || '').toUpperCase()}」开头（-1 ❤）`,
        word: low,
        canonicalWord,
        stem,
        points: 0,
      };
    }
    if (params.token.rule === 'chunk') {
      return {
        ok: false,
        penalizeHeart: true,
        reason: `「${low}」不符合当前令牌【${params.token.label}】（-1 ❤）`,
        word: low,
        canonicalWord,
        stem,
        points: 0,
      };
    }
    return {
      ok: false,
      penalizeHeart: true,
      reason: `「${low}」暂不在【${params.token.label}】主题词池中（-1 ❤）`,
      allowParentOverride: true,
      word: low,
      canonicalWord,
      stem,
      points: 0,
    };
  }

  let usReminder: LionBlossomUsReminder | undefined;
  if (ukExists && ukCandidate && ukCandidate !== low) {
    usReminder = {
      entered: low,
      expectedUk: vocabItem?.headword || ukCandidate,
      note:
        vocabItem?.uk_spelling_note ||
        `新加坡 O-Level 英式规范：${low} → ${vocabItem?.headword || ukCandidate}（本回合已判对，考场写作请用英式拼写）`,
    };
  }

  const tier: 'exam_crit' | 'common_ok' = vocabItem ? 'exam_crit' : 'common_ok';
  const basePoints = tier === 'exam_crit' ? 200 : 100;
  const lengthBonus = Math.max(0, canonicalWord.length - 4) * (tier === 'exam_crit' ? 25 : 15);
  const streakBonus = Math.min(200, params.streak * 25);

  return {
    ok: true,
    penalizeHeart: false,
    word: low,
    canonicalWord: vocabItem ? vocabItem.headword.toLowerCase() : canonicalWord,
    stem,
    tier,
    vocabItem,
    usReminder,
    points: basePoints + lengthBonus + streakBonus,
  };
}

export function buildLionBlossomHint(params: {
  token: LionBlossomTokenState;
  usedWords: Set<string>;
  usedStems: Map<string, string>;
  index: LionBlossomIndex;
  rng?: () => number;
}): LionBlossomHintPayload | null {
  const rng = params.rng ?? Math.random;
  const basePool =
    params.token.rule === 'theme' && params.token.themeId
      ? params.index.examByTheme[params.token.themeId]
      : params.index.examSingleWords;

  const candidates = basePool.filter((item) => {
    const low = item.headword.toLowerCase();
    if (params.usedWords.has(low)) return false;
    const stem = getLionInflectionStem(low, params.index);
    if (params.usedStems.has(stem)) return false;
    return lionWordMatchesToken(low, params.token, params.index);
  });

  if (candidates.length === 0) return null;
  const picked = candidates[Math.floor(rng() * candidates.length)];
  return {
    cnGloss: picked.cn_gloss || picked.en_definition,
    firstLetter: picked.headword[0].toUpperCase(),
    letterCount: picked.headword.length,
    tierLabel: picked.tier,
  };
}

export interface LionAiMove {
  willStumble: boolean;
  word: string | null;
  delayMs: number;
  vocabItem?: VocabItem;
}

export function pickLionBossMove(params: {
  bossId: CharacterId;
  turnNumber: number;
  token: LionBlossomTokenState;
  usedWords: Set<string>;
  usedStems: Map<string, string>;
  index: LionBlossomIndex;
  rng?: () => number;
}): LionAiMove {
  const rng = params.rng ?? Math.random;
  const profile = LION_BOSS_PROFILES[params.bossId] ?? LION_BOSS_PROFILES.aisha;
  const delayMs = Math.round(
    profile.minDelayMs + rng() * (profile.maxDelayMs - profile.minDelayMs),
  );

  const stumbleProb =
    params.turnNumber <= 2
      ? 0
      : Math.min(
          profile.maxStumbleRate,
          profile.baseStumbleRate + Math.max(0, params.turnNumber - 2) * profile.stumblePerTurn,
        );

  const isUnused = (low: string): boolean => {
    if (params.usedWords.has(low)) return false;
    const stem = getLionInflectionStem(low, params.index);
    return !params.usedStems.has(stem);
  };

  if (rng() < stumbleProb) {
    return { willStumble: true, word: null, delayMs };
  }

  const baseExamPool =
    params.token.rule === 'theme' && params.token.themeId
      ? params.index.examByTheme[params.token.themeId]
      : params.index.examSingleWords;

  const prefSet = new Set(profile.preferredTiers);
  let examCandidates = baseExamPool.filter(
    (item) =>
      prefSet.has(item.tier) &&
      isUnused(item.headword.toLowerCase()) &&
      lionWordMatchesToken(item.headword, params.token, params.index),
  );
  if (examCandidates.length === 0) {
    examCandidates = baseExamPool.filter(
      (item) =>
        isUnused(item.headword.toLowerCase()) &&
        lionWordMatchesToken(item.headword, params.token, params.index),
    );
  }

  if (examCandidates.length > 0 && rng() <= profile.examPreference) {
    const picked = examCandidates[Math.floor(rng() * examCandidates.length)];
    return {
      willStumble: false,
      word: picked.headword.toLowerCase(),
      delayMs,
      vocabItem: picked,
    };
  }

  const commonPool =
    params.token.rule === 'theme' && params.token.themeId
      ? Array.from(params.index.themeAllowedSet[params.token.themeId])
      : Array.from(params.index.dictSet);
  const commonMatches: string[] = [];
  for (const w of commonPool) {
    if (w.length < 3 || w.length > 11) continue;
    if (
      !params.index.examByLower.has(w) &&
      isUnused(w) &&
      lionWordMatchesToken(w, params.token, params.index)
    ) {
      commonMatches.push(w);
      if (commonMatches.length >= 60) break;
    }
  }
  if (commonMatches.length > 0) {
    return {
      willStumble: false,
      word: commonMatches[Math.floor(rng() * commonMatches.length)],
      delayMs,
    };
  }
  if (examCandidates.length > 0) {
    const picked = examCandidates[Math.floor(rng() * examCandidates.length)];
    return {
      willStumble: false,
      word: picked.headword.toLowerCase(),
      delayMs,
      vocabItem: picked,
    };
  }
  return { willStumble: true, word: null, delayMs };
}

/**
 * Positive-only FSRS-5 & Daily Stats integration for an exam word hit by the learner
 * during Debate Club Word-Blossom. Never penalizes FSRS on miss/timeout!
 */
export function applyBlossomExamWordLearning(
  state: PersistedState,
  item: VocabItem,
  now: Date = new Date(),
): { isNew: boolean; fsrsReinforced: boolean } {
  const existing = state.cards[item.id];
  const isNew = !existing;
  let card = existing ?? createInitialLearnerCard(item.id, now);
  let fsrsReinforced = false;

  if (isNew || isCardDue(card, now) || card.status !== 'exam_locked') {
    const updated = reviewLearnerCard(card, {
      profile: state.profile,
      rating: 3,
      rtMs: 3200,
      format: '3A_typing',
      now,
    });
    card = updated.card;
    fsrsReinforced = true;
  }

  state.cards[item.id] = card;
  state.profile.totalRetrievals += 1;
  state.profile.updatedAt = now.toISOString();

  recordDailyWordActivity(state, {
    wordId: item.id,
    isNew,
    correct: true,
    isSpellingPass: true,
    examLockedNow: card.status === 'exam_locked',
    now,
  });

  return { isNew, fsrsReinforced };
}

export function finalizeBlossomSessionLearning(
  state: PersistedState,
  params: {
    bossId: CharacterId | null;
    won: boolean;
    examCrits: number;
    durationMs: number;
    now?: Date;
  },
): { bondXpGained: number; coinsGained: number; bossName: string | null } {
  const now = params.now ?? new Date();
  recordDailySessionFinished(state, params.durationMs, now);

  let bondXpGained = 0;
  let bossName: string | null = null;
  if (params.bossId) {
    bondXpGained = Math.min(60, (params.won ? 30 : 15) + params.examCrits * 3);
    state.story.bondXp[params.bossId] = (state.story.bondXp[params.bossId] ?? 0) + bondXpGained;
    bossName = CHARACTERS[params.bossId]?.nameCn ?? null;
  }

  const coinsGained = (params.won ? 18 : 8) + params.examCrits * 2;
  state.story.campusCoins = (state.story.campusCoins ?? 0) + coinsGained;
  state.profile.updatedAt = now.toISOString();

  return { bondXpGained, coinsGained, bossName };
}
