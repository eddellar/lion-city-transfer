import { gradeRemediationSpelling } from '../engine/spelling-diff';
import type {
  GamePrompt,
  PromptFormat,
  RemediationSpellingGrade,
  UkUsVariantsData,
  VocabItem,
} from '../types';

export function clearRemediationBodyMask(): void {
  if (typeof document !== 'undefined') {
    document.body.classList.remove('is-remediation-masked');
  }
}

export function escapeRemediationHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns true if the question stem ALREADY renders a full English example sentence
 * (so wrong-answer remediation fills its blank + injects sentence_cn directly below it),
 * vs non-sentence formats (which inject a full bilingual example box below the stem).
 */
export function stemHasFullEnglishSentence(format: PromptFormat): boolean {
  return format === '2A_cloze' || format === '3A_typing' || format === '3B_nuance';
}

export function getSentenceCnDisplay(item: VocabItem): string {
  return item.olevel_cloze?.sentence_cn?.trim() || item.cn_gloss?.trim() || '';
}

export function buildRemediationSentenceCnHtml(item: VocabItem): string {
  const cn = getSentenceCnDisplay(item);
  if (!cn) return '';
  return `<div class="remediation-sentence-cn" data-remediation="sentence-cn">${escapeRemediationHtml(cn)}</div>`;
}

export function buildRemediationExampleBoxHtml(item: VocabItem): string {
  const answer = item.olevel_cloze?.answer || item.headword;
  const escaped = escapeRemediationHtml(item.olevel_cloze?.sentence || '');
  const filledSentence = escaped.replace(
    /_{3,}/g,
    `<span class="cloze-blank is-filled" data-remediation-mask="word">${escapeRemediationHtml(answer)}</span>`,
  );
  const cnHtml = buildRemediationSentenceCnHtml(item);
  return `
    <div class="remediation-example-box" data-remediation="example-box">
      <div class="remediation-example-label">语境例句 · Context</div>
      <p class="remediation-example-en">${filledSentence}</p>
      ${cnHtml}
    </div>
  `;
}

/**
 * Wraps any occurrence of the target English token(s) in `text` with
 * `<span data-remediation-mask="word">...</span>` while HTML-escaping safely.
 */
export function maskWordOccurrencesHtml(text: string, words: string[]): string {
  if (!text) return '';
  const uniqueTokens = Array.from(
    new Set(
      words
        .map((w) => w.trim())
        .filter((w) => w.length >= 3),
    ),
  ).sort((a, b) => b.length - a.length);

  if (uniqueTokens.length === 0) {
    return escapeRemediationHtml(text);
  }

  const patternParts = uniqueTokens.map((tok) => {
    const escaped = escapeRegExp(tok);
    const prefix = /^[a-z0-9]/i.test(tok) ? '\\b' : '';
    const suffix = /[a-z0-9]$/i.test(tok) ? '\\b' : '';
    return `${prefix}${escaped}${suffix}`;
  });
  const re = new RegExp(`(${patternParts.join('|')})`, 'gi');

  let out = '';
  let lastIndex = 0;
  for (const match of text.matchAll(re)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      out += escapeRemediationHtml(text.slice(lastIndex, idx));
    }
    out += `<span data-remediation-mask="word">${escapeRemediationHtml(match[0])}</span>`;
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    out += escapeRemediationHtml(text.slice(lastIndex));
  }
  return out;
}

export function resolvePromptRemediationTarget(
  prompt: GamePrompt,
  correctDisplay?: string,
): { expectedWord: string; acceptedForms: string[] } {
  const item = prompt.item;
  const expectedWord = stemHasFullEnglishSentence(prompt.format)
    ? (prompt.expectedAnswer ?? (item.olevel_cloze.answer || item.headword))
    : (prompt.expectedAnswer ?? item.headword);

  const forms = [
    item.headword,
    expectedWord,
    item.olevel_cloze?.answer ?? '',
    ...(item.olevel_cloze?.accepted_forms ?? []),
    ...(prompt.acceptedForms ?? []),
  ];
  if (prompt.format === '2C_collocation' && correctDisplay) {
    forms.push(correctDisplay);
  }

  return {
    expectedWord,
    acceptedForms: Array.from(new Set(forms.map((s) => s.trim()).filter(Boolean))),
  };
}

export function buildRemediationBoxHtml(
  expectedWord: string,
  passed = false,
  lastEntered = '',
): string {
  return `
    <div class="remediation-spell-box ${passed ? 'is-passed' : ''}" data-remediation="box">
      <div class="remediation-head">
        <span class="remediation-title">✍️ 错题即时巩固 · 看一眼拼写，输入首字母自动遮罩盲拼一次</span>
        <button
          type="button"
          class="btn btn-sm btn-ghost-dark remediation-peek-btn"
          data-remediation="peek-btn"
          aria-pressed="false"
          ${passed ? 'disabled' : ''}
        >
          👀 看一眼
        </button>
      </div>
      <form class="remediation-form" data-remediation="form" autocomplete="off">
        <input
          type="text"
          class="remediation-input ${passed ? 'is-correct' : ''}"
          data-remediation="input"
          value="${passed ? escapeRemediationHtml(lastEntered || expectedWord) : ''}"
          placeholder="手动输入英式标准拼写 (BrE) 解锁下一题..."
          autocomplete="off"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          inputmode="latin"
          enterkeyhint="done"
          aria-label="错题拼写纠错输入"
          ${passed ? 'disabled' : ''}
        />
        <button
          type="submit"
          class="btn btn-gold remediation-submit-btn"
          data-remediation="submit-btn"
          ${passed ? 'disabled' : ''}
        >
          核对拼写 <span class="kbd desktop-only-kbd">Enter</span>
        </button>
      </form>
      <div class="remediation-feedback" data-remediation="feedback" aria-live="polite">
        ${passed ? '<div class="remediation-pass-msg">✅ 拼写纠错通过！已解锁下一题</div>' : ''}
      </div>
    </div>
  `;
}

function buildRemediationDiffFeedbackHtml(
  grade: RemediationSpellingGrade,
  item: VocabItem,
): string {
  const segsHtml = grade.diffSegments
    .map((seg) => `<span class="diff-seg diff-${seg.status}">${escapeRemediationHtml(seg.text)}</span>`)
    .join('');
  const toneCls = grade.isUsSpellingRejection ? 'is-bre-reject' : 'is-retry';
  const msgHtml = maskWordOccurrencesHtml(grade.message, [
    grade.expected,
    item.headword,
    item.olevel_cloze?.answer ?? '',
  ]);
  return `
    <div class="remediation-diff-card ${toneCls}" data-remediation="diff-card">
      <div class="remediation-diff-msg">${msgHtml}</div>
      <div class="spelling-diff-strip remediation-diff-strip" data-remediation-mask="word" aria-label="纠错逐字母对比">${segsHtml}</div>
    </div>
  `;
}

export interface WireRemediationOptions {
  containerEl: HTMLElement;
  rootEl: HTMLElement;
  nextBtn: HTMLButtonElement | null;
  item: VocabItem;
  expectedWord: string;
  acceptedForms: string[];
  ukUsVariants?: UkUsVariantsData;
  initiallyPassed?: boolean;
  onPass: (grade: RemediationSpellingGrade) => void;
}

export function wireRemediationBox(opts: WireRemediationOptions): void {
  const {
    containerEl,
    rootEl,
    nextBtn,
    item,
    expectedWord,
    acceptedForms,
    ukUsVariants,
    onPass,
  } = opts;

  const boxEl = rootEl.querySelector<HTMLElement>('[data-remediation="box"]');
  const formEl = rootEl.querySelector<HTMLFormElement>('[data-remediation="form"]');
  const inputEl = rootEl.querySelector<HTMLInputElement>('[data-remediation="input"]');
  const submitBtn = rootEl.querySelector<HTMLButtonElement>('[data-remediation="submit-btn"]');
  const peekBtn = rootEl.querySelector<HTMLButtonElement>('[data-remediation="peek-btn"]');
  const feedbackEl = rootEl.querySelector<HTMLElement>('[data-remediation="feedback"]');

  if (!boxEl || !formEl || !inputEl || !submitBtn || !peekBtn || !feedbackEl) return;

  let isPassed = Boolean(opts.initiallyPassed);
  let isPeeking = false;

  const syncMask = () => {
    const shouldMask = !isPassed && !isPeeking && inputEl.value.length > 0;
    containerEl.classList.toggle('is-remediation-masked', shouldMask);
    document.body.classList.toggle('is-remediation-masked', shouldMask);
  };

  if (nextBtn) {
    nextBtn.disabled = !isPassed;
  }
  containerEl.classList.remove('is-remediation-masked');
  clearRemediationBodyMask();

  // Anti-cheat: block paste and drag-drop into the remediation input
  inputEl.addEventListener('paste', (e) => {
    e.preventDefault();
  });
  inputEl.addEventListener('drop', (e) => {
    e.preventDefault();
  });

  inputEl.addEventListener('input', () => {
    if (isPassed) return;
    isPeeking = false;
    peekBtn.setAttribute('aria-pressed', 'false');
    peekBtn.classList.remove('is-active');
    inputEl.classList.remove('is-wrong');
    syncMask();
  });

  peekBtn.addEventListener('click', () => {
    if (isPassed) return;
    isPeeking = !isPeeking;
    peekBtn.setAttribute('aria-pressed', String(isPeeking));
    peekBtn.classList.toggle('is-active', isPeeking);
    syncMask();
    inputEl.focus();
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isPassed) return;

    const raw = inputEl.value.trim();
    if (!raw) {
      inputEl.focus();
      return;
    }

    const grade = gradeRemediationSpelling(
      raw,
      item,
      expectedWord,
      acceptedForms,
      ukUsVariants,
    );

    if (grade.passed) {
      isPassed = true;
      isPeeking = false;
      containerEl.classList.remove('is-remediation-masked');
      clearRemediationBodyMask();
      boxEl.classList.add('is-passed');
      inputEl.classList.remove('is-wrong');
      inputEl.classList.add('is-correct');
      inputEl.disabled = true;
      submitBtn.disabled = true;
      peekBtn.disabled = true;
      peekBtn.setAttribute('aria-pressed', 'false');
      peekBtn.classList.remove('is-active');
      feedbackEl.innerHTML = `<div class="remediation-pass-msg">${escapeRemediationHtml(grade.message)}</div>`;
      if (nextBtn) nextBtn.disabled = false;
      inputEl.blur();
      onPass(grade);
      return;
    }

    // Wrong remediation attempt: keep Next locked, temporarily reveal so user sees LCS diff & BrE prompt,
    // and re-mask automatically on the next `input` event.
    isPeeking = true;
    peekBtn.setAttribute('aria-pressed', 'true');
    peekBtn.classList.add('is-active');
    containerEl.classList.remove('is-remediation-masked');
    clearRemediationBodyMask();
    inputEl.classList.add('is-wrong');
    feedbackEl.innerHTML = buildRemediationDiffFeedbackHtml(grade, item);
    inputEl.focus();
  });

  const isDesktop = window.matchMedia && window.matchMedia('(min-width: 640px)').matches;
  const isMobile = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
  if (isDesktop && !isPassed) {
    window.setTimeout(() => {
      if (!isPassed && document.body.contains(inputEl)) {
        inputEl.focus();
      }
    }, 20);
  } else if (isMobile && !isPassed) {
    window.requestAnimationFrame(() => {
      if (!isPassed && document.body.contains(boxEl)) {
        boxEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }
}
