import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createEmptyPersistedState } from '../src/engine/storage.ts';
import {
  advanceLionChainToken,
  applyBlossomExamWordLearning,
  buildLionBlossomHint,
  buildLionBlossomIndex,
  createLionChainToken,
  createLionChunkToken,
  createLionThemeToken,
  finalizeBlossomSessionLearning,
  getLionInflectionStem,
  LION_BLOSSOM_CHUNKS,
  LION_BLOSSOM_THEMES,
  lionWordMatchesToken,
  pickLionBossMove,
  validateLionBlossomSubmission,
  type LionBlossomDictBundle,
} from '../src/game/blossom-engine.ts';
import type { UkUsVariantsData, VocabItem } from '../src/types.ts';

const dataDir = path.resolve('public/data');
const packFiles = [
  'p0-bridge.json',
  'p0-core.json',
  'p1-distinction.json',
  'p2-polish.json',
  'stem-math.json',
  'stem-physics.json',
  'stem-chem.json',
  'stem-lab.json',
];
const bank: VocabItem[] = [];
for (const f of packFiles) {
  bank.push(...(JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')) as VocabItem[]));
}
const variants = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'uk-us-variants.json'), 'utf8'),
) as UkUsVariantsData;
const dictBundle = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'blossom-dict.json'), 'utf8'),
) as LionBlossomDictBundle;

const INDEX = buildLionBlossomIndex(bank, variants, dictBundle);

test('all 24 academic chunks and 11 English+STEM themes have abundant valid words', () => {
  for (const ch of LION_BLOSSOM_CHUNKS) {
    const tok = createLionChunkToken(ch.id);
    const examCount = INDEX.examSingleWords.filter((w) =>
      lionWordMatchesToken(w.headword, tok, INDEX),
    ).length;
    assert.ok(examCount >= 12, `Chunk ${ch.id} only has ${examCount} exam words`);
  }
  for (const th of LION_BLOSSOM_THEMES) {
    const examCount = INDEX.examByTheme[th.id].length;
    const totalCount = INDEX.themeAllowedSet[th.id].size;
    assert.ok(examCount >= 20, `Theme ${th.id} only has ${examCount} exam words`);
    assert.ok(totalCount >= 60, `Theme ${th.id} only has ${totalCount} total allowed words`);
  }
});

test('US spelling is accepted without breaking streak and surfaces Singapore BrE reminder', () => {
  const tok = createLionChainToken('v');
  const res = validateLionBlossomSubmission({
    rawInput: 'vapor',
    token: tok,
    usedWords: new Set(),
    usedStems: new Map(),
    streak: 1,
    index: INDEX,
  });
  assert.equal(res.ok, true);
  assert.equal(res.penalizeHeart, false);
  assert.ok(res.usReminder, 'Expected Singapore BrE reminder for US spelling "vapor"');
  assert.equal(res.usReminder?.expectedUk.toLowerCase(), 'vapour');
});

test('STEM theme accepts both foundation everyday terms and O-Level STEM crit terms', () => {
  const chemTok = createLionThemeToken('stem_chem');

  // Foundation word: acid
  const r1 = validateLionBlossomSubmission({
    rawInput: 'acid',
    token: chemTok,
    usedWords: new Set(),
    usedStems: new Map(),
    streak: 0,
    index: INDEX,
  });
  assert.equal(r1.ok, true);

  // Exam STEM word: diffusion
  const r2 = validateLionBlossomSubmission({
    rawInput: 'diffusion',
    token: chemTok,
    usedWords: new Set(['acid']),
    usedStems: new Map([['acid', 'acid']]),
    streak: 1,
    index: INDEX,
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.tier, 'exam_crit');
  assert.equal(r2.vocabItem?.headword.toLowerCase(), 'diffusion');
  assert.ok(r2.points >= 200);
});

test('inflection duplicates blocked softly; bosses, hints, and chain fallback work', () => {
  const used = new Set<string>(['mitigate']);
  const stems = new Map<string, string>([
    [getLionInflectionStem('mitigate', INDEX), 'mitigate'],
  ]);
  const dup = validateLionBlossomSubmission({
    rawInput: 'mitigated',
    token: createLionChainToken('m'),
    usedWords: used,
    usedStems: stems,
    streak: 2,
    index: INDEX,
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.penalizeHeart, false);

  const hint = buildLionBlossomHint({
    token: createLionThemeToken('stem_physics'),
    usedWords: new Set(),
    usedStems: new Map(),
    index: INDEX,
  });
  assert.ok(hint && hint.firstLetter.length === 1 && hint.letterCount >= 2);

  const ai = pickLionBossMove({
    bossId: 'marcus',
    turnNumber: 1,
    token: createLionThemeToken('stem_chem'),
    usedWords: new Set(),
    usedStems: new Map(),
    index: INDEX,
    rng: () => 0.3,
  });
  assert.equal(ai.willStumble, false);
  assert.ok(ai.word);

  const chainNext = advanceLionChainToken('flux', new Set(['flux']), INDEX);
  assert.equal(chainNext.rule, 'chain');
  assert.ok(chainNext.letter);
});

test('positive-only FSRS-5, Daily Stats, and Bond XP integration updates state cleanly', () => {
  const state = createEmptyPersistedState(new Date('2026-12-23T10:00:00Z'));
  const target = INDEX.examByLower.get('mitigate');
  assert.ok(target);

  const learned = applyBlossomExamWordLearning(state, target!, new Date('2026-12-23T10:05:00Z'));
  assert.equal(learned.isNew, true);
  assert.equal(learned.fsrsReinforced, true);
  assert.ok(state.cards[target!.id]);
  assert.equal(state.profile.totalRetrievals, 1);
  assert.ok(state.profile.dailyStudyLogs['2026-12-23']?.newWordIds.includes(target!.id));

  const rewards = finalizeBlossomSessionLearning(state, {
    bossId: 'aisha',
    won: true,
    examCrits: 4,
    durationMs: 95_000,
    now: new Date('2026-12-23T10:07:00Z'),
  });
  assert.ok(rewards.bondXpGained >= 30);
  assert.ok(state.story.bondXp.aisha >= 30);
  assert.equal(state.profile.dailyStudyLogs['2026-12-23']?.sessionsCompleted, 1);
});
