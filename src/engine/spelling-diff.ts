/**
 * Full Manual Spelling Dictation Grader & LCS Character-Level Diff Engine
 * for 《狮城转学生：校园大侦探》 v2.2 Library Review Center.
 *
 * Zero external dependencies, zero external URLs.
 */

import type {
  ManualSpellingGrade,
  RemediationSpellingGrade,
  SpellingDiffSegment,
  SpellingDiffStatus,
  UkUsVariantsData,
  VocabItem,
} from '../types';
import { checkSpellingAttempt, normalizeSpellInput } from './bre-spelling';

export type {
  ManualSpellingGrade,
  RemediationSpellingGrade,
  SpellingDiffSegment,
  SpellingDiffStatus,
};

interface RawEditOp {
  type: 'match' | 'extra' | 'missing';
  char: string;
}

function pushMergedSegment(
  out: SpellingDiffSegment[],
  text: string,
  status: SpellingDiffStatus,
): void {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.status === status) {
    last.text += text;
  } else {
    out.push({ text, status });
  }
}

/**
 * Computes a clean character-level LCS (Longest Common Subsequence) diff between
 * `enteredRaw` (learner input) and `expectedRaw` (canonical British headword).
 *
 * Contiguous `extra` + `missing` runs between matching anchors are paired into `'wrong'`
 * substitutions (carrying the mistyped character), followed by any leftover `'missing'`
 * expected characters or `'extra'` surplus characters.
 *
 * Because LCS anchors on the longest matching letter subsequence, a 1-letter omission,
 * insertion, or transposition never shifts the entire trailing tail red!
 */
export function computeSpellingDiff(
  enteredRaw: string,
  expectedRaw: string,
): SpellingDiffSegment[] {
  const a = normalizeSpellInput(enteredRaw);
  const b = normalizeSpellInput(expectedRaw);

  if (b.length === 0) {
    return a.length > 0 ? [{ text: a, status: 'extra' }] : [];
  }
  if (a.length === 0) {
    return [{ text: b, status: 'missing' }];
  }
  if (a === b) {
    return [{ text: b, status: 'match' }];
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = 1; i <= m; i += 1) {
    const chA = a[i - 1];
    for (let j = 1; j <= n; j += 1) {
      if (chA === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
      }
    }
  }

  // Backtrack from (m, n) to (0, 0)
  const rawOps: RawEditOp[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      rawOps.push({ type: 'match', char: b[j - 1] });
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || dp[i - 1][j] >= dp[i][j - 1])) {
      rawOps.push({ type: 'extra', char: a[i - 1] });
      i -= 1;
    } else {
      rawOps.push({ type: 'missing', char: b[j - 1] });
      j -= 1;
    }
  }
  rawOps.reverse();

  // Pair contiguous non-match runs into wrong / missing / extra segments
  const segments: SpellingDiffSegment[] = [];
  let idx = 0;
  while (idx < rawOps.length) {
    const op = rawOps[idx];
    if (op.type === 'match') {
      pushMergedSegment(segments, op.char, 'match');
      idx += 1;
      continue;
    }

    const extras: string[] = [];
    const missings: string[] = [];
    while (idx < rawOps.length && rawOps[idx].type !== 'match') {
      if (rawOps[idx].type === 'extra') extras.push(rawOps[idx].char);
      else missings.push(rawOps[idx].char);
      idx += 1;
    }

    const pairedCount = Math.min(extras.length, missings.length);
    for (let k = 0; k < pairedCount; k += 1) {
      pushMergedSegment(segments, extras[k], 'wrong');
    }
    for (let k = pairedCount; k < missings.length; k += 1) {
      pushMergedSegment(segments, missings[k], 'missing');
    }
    for (let k = pairedCount; k < extras.length; k += 1) {
      pushMergedSegment(segments, extras[k], 'extra');
    }
  }

  return segments;
}

/**
 * Counts how many revealable letter/digit slots exist in a headword (ignoring spaces, hyphens, apostrophes).
 */
export function countRevealableLetters(headword: string): number {
  let count = 0;
  for (const ch of headword.trim()) {
    if (ch !== ' ' && ch !== '-' && ch !== "'" && ch !== '’') {
      count += 1;
    }
  }
  return count;
}

/**
 * Builds a progressive letter-by-letter hint mask for Full Manual Spelling Dictation.
 * - `revealCount === 0` -> zero letters revealed (e.g. `_ _ _ _ _ _ _ _`)
 * - `revealCount === 1` -> first letter revealed (e.g. `m _ _ _ _ _ _ _`)
 * - `revealCount === 2` -> first 2 letters revealed (e.g. `m i _ _ _ _ _ _`)
 * Preserves spaces, hyphens, and apostrophes naturally for multi-word STEM terms & phrasal verbs!
 */
export function buildProgressiveSpellingMask(headword: string, revealCount: number): string {
  const safeReveal = Math.max(0, Math.floor(revealCount));
  let revealedSoFar = 0;
  const words = headword.trim().split(/\s+/);

  return words
    .map((word) => {
      const chars = Array.from(word);
      return chars
        .map((ch) => {
          if (ch === '-' || ch === "'" || ch === '’') return ch;
          if (revealedSoFar < safeReveal) {
            revealedSoFar += 1;
            return ch;
          }
          return '_';
        })
        .join(' ');
    })
    .join('   ');
}

/**
 * Grades a full-manual (zero-scaffold) spelling attempt against a VocabItem:
 * - Normalizes whitespace & casing (`trim().toLowerCase().replace(/\s+/g, ' ')`)
 * - Checks canonical `item.headword` & `item.olevel_cloze.accepted_forms` (exact BrE -> `correct: true, softUsWarning: null`)
 * - Checks `ukUsVariants.usToUk` + BrE heuristics (valid AmE -> `correct: true, softUsWarning: "美式拼写已被宽容通过 — 新加坡/英式标准拼写：..."`)
 * - Computes LCS character-level diff segments against `item.headword`
 */
export function gradeManualSpelling(
  rawInput: string,
  item: VocabItem,
  ukUsVariants?: UkUsVariantsData,
): ManualSpellingGrade {
  const entered = rawInput.trim();
  const expected = item.headword;
  const normalizedInput = normalizeSpellInput(rawInput);

  if (!normalizedInput) {
    return {
      correct: false,
      exactMatch: false,
      softUsWarning: null,
      entered: '',
      expected,
      diffSegments: computeSpellingDiff('', expected),
    };
  }

  const candidateForms = Array.from(
    new Set([
      item.headword,
      ...(item.olevel_cloze?.answer ? [item.olevel_cloze.answer] : []),
      ...(item.olevel_cloze?.accepted_forms ?? []),
    ]),
  );

  // 1. Canonical British headword is always an exact match
  if (normalizeSpellInput(expected) === normalizedInput) {
    return {
      correct: true,
      exactMatch: true,
      softUsWarning: null,
      entered,
      expected,
      matchedForm: expected,
      diffSegments: [{ text: expected, status: 'match' }],
    };
  }

  // 2. Delegate to `checkSpellingAttempt`, which checks AmE -> BrE variants BEFORE
  //    accepting other `accepted_forms` entries (so AmE variants listed in `accepted_forms`
  //    like `factorize`, `vapor`, `aluminum` reliably trigger the yellow Singapore BrE nudge!).
  const breCheck = checkSpellingAttempt(rawInput, item, expected, candidateForms, ukUsVariants);
  if (breCheck.softUsWarning) {
    const noteSuffix = item.uk_spelling_note ? `（${item.uk_spelling_note}）` : '';
    return {
      correct: true,
      exactMatch: false,
      softUsWarning: `美式拼写已被宽容通过 — 新加坡/英式标准拼写：${expected}${noteSuffix}`,
      entered,
      expected,
      matchedForm: expected,
      diffSegments: computeSpellingDiff(rawInput, expected),
    };
  }

  if (breCheck.exactMatch) {
    const matchedForm =
      candidateForms.find((form) => normalizeSpellInput(form) === normalizedInput) ?? expected;
    return {
      correct: true,
      exactMatch: true,
      softUsWarning: null,
      entered,
      expected,
      matchedForm,
      diffSegments: [{ text: matchedForm, status: 'match' }],
    };
  }

  // 3. Incorrect -> return crisp LCS letter-level diff against canonical headword
  return {
    correct: false,
    exactMatch: false,
    softUsWarning: null,
    entered,
    expected,
    diffSegments: computeSpellingDiff(rawInput, expected),
  };
}

/**
 * Strict Singapore O-Level BrE grader for mandatory wrong-answer spelling remediation:
 * - AmE spellings (e.g. "analyze", "color", "factorize") are REJECTED with `isUsSpellingRejection: true`
 *   and a clear BrE prompt so the learner practises the exact Singapore O-Level spelling.
 * - Exact BrE match (`item.headword`, `expectedWord`, `olevel_cloze.answer`, or non-AmE `accepted_forms`)
 *   returns `passed: true`.
 * - Any other mismatch returns `passed: false` with LCS character-level `diffSegments`.
 */
export function gradeRemediationSpelling(
  rawInput: string,
  item: VocabItem,
  expectedWord: string = item.headword,
  acceptedForms: string[] = item.olevel_cloze?.accepted_forms ?? [],
  ukUsVariants?: UkUsVariantsData,
): RemediationSpellingGrade {
  const canonicalExpected = expectedWord.trim() || item.headword;
  const entered = rawInput.trim();
  const normalizedInput = normalizeSpellInput(rawInput);

  if (!normalizedInput) {
    return {
      passed: false,
      isUsSpellingRejection: false,
      entered: '',
      expected: canonicalExpected,
      message: '请手动输入目标英式单词（BrE）以解锁下一题',
      diffSegments: computeSpellingDiff('', canonicalExpected),
    };
  }

  const candidateForms = Array.from(
    new Set(
      [
        item.headword,
        canonicalExpected,
        item.olevel_cloze?.answer ?? '',
        ...(item.olevel_cloze?.accepted_forms ?? []),
        ...acceptedForms,
      ].filter(Boolean),
    ),
  );

  const breCheck = checkSpellingAttempt(
    rawInput,
    item,
    canonicalExpected,
    candidateForms,
    ukUsVariants,
  );

  if (breCheck.softUsWarning) {
    return {
      passed: false,
      isUsSpellingRejection: true,
      entered,
      expected: canonicalExpected,
      message: `⚠ 新加坡 O-Level 要求英式拼写（BrE）：请改写为 "${canonicalExpected}"`,
      diffSegments: computeSpellingDiff(rawInput, canonicalExpected),
    };
  }

  if (breCheck.exactMatch) {
    const matchedForm =
      candidateForms.find((form) => normalizeSpellInput(form) === normalizedInput) ??
      canonicalExpected;
    return {
      passed: true,
      isUsSpellingRejection: false,
      entered,
      expected: canonicalExpected,
      matchedForm,
      message: '✅ 拼写纠错通过！已解锁下一题',
      diffSegments: [{ text: matchedForm, status: 'match' }],
    };
  }

  return {
    passed: false,
    isUsSpellingRejection: false,
    entered,
    expected: canonicalExpected,
    message: '拼写还有偏差，对照下方红绿字母再拼一次吧！',
    diffSegments: computeSpellingDiff(rawInput, canonicalExpected),
  };
}
