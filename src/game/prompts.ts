import { GAME_CONFIG } from '../config';
import { buildPrefixMask, generateLetterTiles } from '../engine/bre-spelling';
import type { DistractorEngine } from '../engine/distractor';
import type {
  ActivePartnerSkill,
  EpisodePhase,
  GamePrompt,
  LearnerCard,
  MasteryStage,
  PromptFormat,
  VocabItem,
} from '../types';
import {
  getSkillBonusTimerMs,
  tryConsumeKopiCue,
  tryConsumeRootMagnifier,
} from './partner-skills';

let promptCounter = 0;

function nextPromptUid(wordId: string): string {
  promptCounter += 1;
  return `ep_p_${promptCounter}_${wordId}`;
}

export interface ParaphraseBridgeParts {
  plainPhrase: string;
  targetPhrase: string;
}

export function parseParaphraseBridge(bridge?: string): ParaphraseBridgeParts | null {
  if (!bridge) return null;
  const parts = bridge.split(/→|->/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  return { plainPhrase: parts[0], targetPhrase: parts[1] };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCollocationBlank(item: VocabItem): { blanked: string; expected: string } | null {
  if (!item.collocations || item.collocations.length === 0) return null;

  const headLower = item.headword.toLowerCase();
  const baseStem = headLower.length >= 6 ? headLower.slice(0, headLower.length - 1) : headLower;

  for (const col of item.collocations) {
    const exactRe = new RegExp(`\\b${escapeRegExp(item.headword)}\\b`, 'i');
    const exactMatch = col.match(exactRe);
    if (exactMatch) {
      return { blanked: col.replace(exactRe, '____'), expected: exactMatch[0] };
    }
    if (baseStem.length >= 4 && !headLower.includes(' ')) {
      const stemRe = new RegExp(`\\b${escapeRegExp(baseStem)}[a-z]*\\b`, 'i');
      const stemMatch = col.match(stemRe);
      if (stemMatch) {
        return { blanked: col.replace(stemRe, '____'), expected: stemMatch[0] };
      }
    }
  }
  return null;
}

export interface PromptBuildOptions {
  item: VocabItem;
  card?: LearnerCard;
  stage: MasteryStage;
  format: PromptFormat;
  phase: EpisodePhase;
  distractors: DistractorEngine;
  muted: boolean;
  showCnGlossInStage2: boolean;
  activeSkill: ActivePartnerSkill | null;
  isSuspicionRetry?: boolean;
  suspicionStep?: 1 | 2 | 3;
  isSkipVerification?: boolean;
  isProbe?: boolean;
}

export function choosePromptFormat(
  item: VocabItem,
  stage: MasteryStage,
  opts: {
    muted: boolean;
    preferAudio?: boolean;
    preferBossFormat?: boolean;
    suspicionStep?: 1 | 2 | 3;
    clearedStage2?: string[];
  },
): PromptFormat {
  if (stage === 1) {
    if (!opts.muted && (opts.preferAudio || opts.suspicionStep === 2)) {
      return '1B_audio';
    }
    return '1A_recog';
  }

  if (stage === 2) {
    const cleared = new Set(opts.clearedStage2 ?? []);
    const hasBridge = Boolean(parseParaphraseBridge(item.synonym_register_notes.paraphrase_bridge));
    const hasCollocation = Boolean(buildCollocationBlank(item));
    const candidates: PromptFormat[] = ['2A_cloze'];
    if (hasBridge || item.synonym_register_notes.synonyms.length > 0) candidates.push('2B_iyow');
    if (hasCollocation) candidates.push('2C_collocation');

    const uncleared = candidates.filter((c) => !cleared.has(c.slice(0, 2)));
    const pool = uncleared.length > 0 ? uncleared : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const hasBridge = Boolean(parseParaphraseBridge(item.synonym_register_notes.paraphrase_bridge));
  const hasRichConfusables = item.confusable_distractors.length >= 3;

  if (opts.preferBossFormat) {
    const roll = Math.random();
    if (roll < 0.45) return '3A_typing';
    if (roll < 0.78 && hasRichConfusables) return '3B_nuance';
    if (hasBridge) return '3C_summary';
    return '3A_typing';
  }

  if (opts.suspicionStep === 3) {
    return hasRichConfusables ? '3B_nuance' : '3A_typing';
  }

  return hasRichConfusables && Math.random() < 0.45 ? '3B_nuance' : '3A_typing';
}

export function buildGamePrompt(opts: PromptBuildOptions): GamePrompt {
  const { item, card, phase, distractors, activeSkill } = opts;

  let format: PromptFormat = opts.format;
  if (format === '1B_audio' && opts.muted) {
    format = '1A_recog';
  }

  const stage: MasteryStage = format.startsWith('1') ? 1 : format.startsWith('2') ? 2 : 3;
  const timeBudgetMs = GAME_CONFIG.promptBudgetsMs[format] + getSkillBonusTimerMs(activeSkill, stage);

  let rootHint: string | undefined;
  if (
    item.word_family &&
    item.word_family.length > 0 &&
    tryConsumeRootMagnifier(activeSkill, stage)
  ) {
    rootHint = `艾莎词根放大镜：${item.word_family.slice(0, 3).join(' · ')}`;
  } else if (tryConsumeKopiCue(activeSkill, stage)) {
    const familyText =
      item.word_family && item.word_family.length > 0
        ? `词族 ${item.word_family.slice(0, 3).join(' · ')} · `
        : '';
    const contextCue = item.olevel_cloze.hint_rationale || item.synonym_register_notes.usage_note;
    rootHint = `林伟冰美式灵感：${familyText}${contextCue}`;
  }

  const badgePrefix = opts.isSuspicionRetry
    ? opts.suspicionStep === 3
      ? '迷雾清零 · 终极复核'
      : opts.suspicionStep === 2
        ? '迷雾疑点 +2m'
        : '迷雾疑点 +30s'
    : opts.isSkipVerification
      ? '熟词语境核验'
      : opts.isProbe
        ? '记忆抽查'
        : phase === 'investigation_scan'
          ? '幕一 · 现场搜证'
          : phase === 'cross_examination'
            ? '幕二 · 庭审质证'
            : '幕四 · 终极反驳';

  if (format === '1A_recog') {
    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 1,
      format,
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · 证物识词`,
      instruction: '锁定最精准释义，收集本案关键证物',
      stemPrimary: item.headword,
      stemSecondary: `${item.uk_ipa}  ·  ${item.pos}`,
      audioOnly: false,
      inputMode: 'choice',
      choices: distractors.buildStage1MeaningChoices(item, card),
    };
  }

  if (format === '1B_audio') {
    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 1,
      format,
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · 英式听证`,
      instruction: '听清英式录音，选出对应单词（按 R 重听）',
      stemPrimary: '现场英式证词录音播放中…',
      stemSecondary: `${item.pos}  ·  ${item.cn_gloss}`,
      audioOnly: true,
      inputMode: 'choice',
      choices: distractors.buildStage1AudioWordChoices(item, card),
    };
  }

  if (format === '2C_collocation') {
    const col = buildCollocationBlank(item);
    if (col) {
      return {
        uid: nextPromptUid(item.id),
        wordId: item.id,
        item,
        stage: 2,
        format: '2C_collocation',
        phase,
        isSuspicionRetry: Boolean(opts.isSuspicionRetry),
        suspicionStep: opts.suspicionStep,
        isSkipVerification: opts.isSkipVerification,
        isProbe: opts.isProbe,
        timeBudgetMs,
        badgeText: `${badgePrefix} · 地道搭配`,
        instruction: '补全地道 O-Level 搭配，提出异议！',
        stemPrimary: `"${col.blanked}"`,
        stemSecondary: opts.showCnGlossInStage2
          ? `${item.en_definition} (${item.cn_gloss})`
          : item.en_definition,
        cnCue: opts.showCnGlossInStage2 ? item.cn_gloss : undefined,
        inputMode: 'choice',
        choices: distractors.buildContextualWordChoices(item, col.expected, card, false),
        rootHint,
      };
    }
    format = '2A_cloze';
  }

  if (format === '2B_iyow') {
    const bridge = parseParaphraseBridge(item.synonym_register_notes.paraphrase_bridge);
    const stemPrimary = bridge ? `"${bridge.plainPhrase}"` : item.en_definition;
    const correctLabel = bridge
      ? item.headword
      : (item.synonym_register_notes.synonyms[0] ?? item.headword);

    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 2,
      format: '2B_iyow',
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · Paper 2 改写`,
      instruction: '用更精准的 O-Level 表达替换划线的平白说法！',
      stemPrimary,
      stemSecondary: opts.showCnGlossInStage2
        ? `${item.cn_gloss}  ·  ${item.pos}`
        : `${item.pos}  ·  ${item.synonym_register_notes.register.replace(/_/g, ' ')}`,
      cnCue: opts.showCnGlossInStage2 ? item.cn_gloss : undefined,
      inputMode: 'choice',
      choices: distractors.buildIyowParaphraseChoices(item, correctLabel, card),
      rootHint,
    };
  }

  if (format === '2A_cloze') {
    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 2,
      format: '2A_cloze',
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · 语境举证`,
      instruction: '选出契合句意与语域的关键词，击穿证词！',
      stemPrimary: item.olevel_cloze.sentence,
      stemSecondary: opts.showCnGlossInStage2 ? `${item.cn_gloss}  ·  ${item.pos}` : item.pos,
      cnCue: opts.showCnGlossInStage2 ? item.cn_gloss : undefined,
      inputMode: 'choice',
      choices: distractors.buildContextualWordChoices(item, item.olevel_cloze.answer, card, false),
      rootHint,
    };
  }

  if (format === '3B_nuance') {
    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 3,
      format: '3B_nuance',
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · 易混辨析`,
      instruction: 'TAKE THAT! 识破考官最狡猾的近义/形近陷阱！',
      stemPrimary: item.olevel_cloze.sentence,
      stemSecondary: item.en_definition,
      inputMode: 'choice',
      choices: distractors.buildContextualWordChoices(item, item.olevel_cloze.answer, card, true),
      rootHint,
    };
  }

  if (format === '3C_summary') {
    const bridge = parseParaphraseBridge(item.synonym_register_notes.paraphrase_bridge);
    const expected = item.headword;
    return {
      uid: nextPromptUid(item.id),
      wordId: item.id,
      item,
      stage: 3,
      format: '3C_summary',
      phase,
      isSuspicionRetry: Boolean(opts.isSuspicionRetry),
      suspicionStep: opts.suspicionStep,
      isSkipVerification: opts.isSkipVerification,
      isProbe: opts.isProbe,
      timeBudgetMs,
      badgeText: `${badgePrefix} · 80词总结压缩`,
      instruction: 'TAKE THAT! 用 1 个英式高阶词精准浓缩整句！',
      stemPrimary: bridge ? `"${bridge.plainPhrase}"` : item.en_definition,
      stemSecondary: `${item.cn_gloss}  ·  ${item.pos}`,
      inputMode: 'production',
      expectedAnswer: expected,
      acceptedForms: Array.from(
        new Set([expected, item.olevel_cloze.answer, ...item.olevel_cloze.accepted_forms]),
      ),
      prefixMask: buildPrefixMask(expected),
      letterTiles: generateLetterTiles(expected),
      cnCue: item.cn_gloss,
      rootHint,
    };
  }

  const expected = item.olevel_cloze.answer || item.headword;
  return {
    uid: nextPromptUid(item.id),
    wordId: item.id,
    item,
    stage: 3,
    format: '3A_typing',
    phase,
    isSuspicionRetry: Boolean(opts.isSuspicionRetry),
    suspicionStep: opts.suspicionStep,
    isSkipVerification: opts.isSkipVerification,
    isProbe: opts.isProbe,
    timeBudgetMs,
    badgeText: `${badgePrefix} · 英式主动拼写`,
    instruction: 'TAKE THAT! 键盘输入或点按词块拼出英式答案！',
    stemPrimary: item.olevel_cloze.sentence,
    stemSecondary: item.en_definition,
    inputMode: 'production',
    expectedAnswer: expected,
    acceptedForms: Array.from(
      new Set([expected, item.headword, ...item.olevel_cloze.accepted_forms]),
    ),
    prefixMask: buildPrefixMask(expected),
    letterTiles: generateLetterTiles(expected),
    cnCue: item.cn_gloss,
    rootHint,
  };
}

export function refreshPromptCnHint(
  prompt: GamePrompt,
  showCnGlossInStage2: boolean,
): GamePrompt {
  if (prompt.stage !== 2) return prompt;
  const item = prompt.item;
  if (prompt.format === '2C_collocation') {
    return {
      ...prompt,
      stemSecondary: showCnGlossInStage2
        ? `${item.en_definition} (${item.cn_gloss})`
        : item.en_definition,
      cnCue: showCnGlossInStage2 ? item.cn_gloss : undefined,
    };
  }
  if (prompt.format === '2B_iyow') {
    return {
      ...prompt,
      stemSecondary: showCnGlossInStage2
        ? `${item.cn_gloss}  ·  ${item.pos}`
        : `${item.pos}  ·  ${item.synonym_register_notes.register.replace(/_/g, ' ')}`,
      cnCue: showCnGlossInStage2 ? item.cn_gloss : undefined,
    };
  }
  return {
    ...prompt,
    stemSecondary: showCnGlossInStage2 ? `${item.cn_gloss}  ·  ${item.pos}` : item.pos,
    cnCue: showCnGlossInStage2 ? item.cn_gloss : undefined,
  };
}
