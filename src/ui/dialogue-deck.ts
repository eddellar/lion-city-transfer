import { CHARACTERS } from '../story/characters';
import type {
  ActiveDialogueState,
  AnswerEvaluation,
  GamePrompt,
  UkUsVariantsData,
} from '../types';
import {
  buildRemediationBoxHtml,
  buildRemediationExampleBoxHtml,
  buildRemediationSentenceCnHtml,
  clearRemediationBodyMask,
  maskWordOccurrencesHtml,
  resolvePromptRemediationTarget,
  stemHasFullEnglishSentence,
  wireRemediationBox,
} from './remediation';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function speakerSvg(size = 16): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
}

function formatTierBadge(tier: GamePrompt['item']['tier']): string {
  switch (tier) {
    case 'STEM_Math':
      return '数学 Math';
    case 'STEM_Physics':
      return '物理 Physics';
    case 'STEM_Chem':
      return '化学 Chem';
    case 'STEM_Lab':
      return '实验指令 Lab';
    default:
      return tier;
  }
}

function formatSentenceWithBlank(sentence: string, filled?: string, maskFilled = false): string {
  const escaped = escapeHtml(sentence);
  const maskAttr = maskFilled ? ' data-remediation-mask="word"' : '';
  const blankHtml = filled
    ? `<span class="cloze-blank is-filled"${maskAttr}>${escapeHtml(filled)}</span>`
    : `<span class="cloze-blank">____</span>`;
  return escaped.replace(/_{3,}/g, blankHtml);
}

export interface DuelSubmission {
  choiceId?: string;
  typedAnswer?: string;
  timedOut?: boolean;
  rtMs: number;
  usedHint: boolean;
}

export interface DialogueDeckCallbacks {
  onAdvanceDialogue: () => void;
  onSkipDialogue: () => void;
  onTextBlip: () => void;
  onTalkingStateChange: (talking: boolean) => void;
  onSubmitDuel: (sub: DuelSubmission) => void;
  onDuelAdvanceReady: () => void;
  onReplayAudio: (wordId: string) => void;
  onSwiftSkip: () => void;
  ukUsVariants?: UkUsVariantsData;
}

/**
 * Bottom Manga Dialogue & High-Velocity Vocabulary Action Deck.
 * Cleanly transitions between Visual Novel bilingual story beats and zero-latency Stage 1/2/3 duels.
 */
export class DialogueDeckView {
  readonly element: HTMLElement;
  private readonly innerEl: HTMLElement;
  private readonly callbacks: DialogueDeckCallbacks;

  private mode: 'empty' | 'dialogue' | 'duel' = 'empty';
  private dialogueBilingual = true;

  // Story dialogue typewriter state
  private fullCn = '';
  private fullEn = '';
  private typedIdx = 0;
  private typeTimer: number | null = null;
  private cnTextEl: HTMLElement | null = null;
  private enTextEl: HTMLElement | null = null;

  // Vocab duel state (calm untimed + manual continue)
  private prompt: GamePrompt | null = null;
  private muted = false;
  private startedAt = 0;
  private pausedAccumMs = 0;
  private pauseBeganAt: number | null = null;
  private paused = false;
  private locked = false;
  private usedHint = false;
  private awaitingManualAdvance = false;
  private allowKeyboardAdvanceAfter = 0;
  private remediationBlocking = false;

  private feedbackSlotEl: HTMLElement | null = null;
  private hintSlotEl: HTMLElement | null = null;
  private typingInputEl: HTMLInputElement | null = null;
  private usedTileStack: number[] = [];
  private manualFullSpellMode = false;

  constructor(callbacks: DialogueDeckCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('section');
    this.element.className = 'vn-deck-shell';
    this.innerEl = document.createElement('div');
    this.innerEl.className = 'vn-deck-inner';
    this.element.appendChild(this.innerEl);
  }

  getCurrentPrompt(): GamePrompt | null {
    return this.mode === 'duel' ? this.prompt : null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.pauseBeganAt = performance.now();
    } else if (this.pauseBeganAt !== null) {
      this.pausedAccumMs += performance.now() - this.pauseBeganAt;
      this.pauseBeganAt = null;
    }
  }

  // =========================================================================
  // Story Beat Mode (Typewriter Bilingual Manga Dialogue)
  // =========================================================================

  showDialogue(state: ActiveDialogueState): void {
    this.clearTimers();
    this.mode = 'dialogue';
    this.prompt = null;

    const line = state.currentLine;
    const charDef = line.speaker !== 'narrator' ? CHARACTERS[line.speaker] : null;
    const speakerName = charDef
      ? `${charDef.nameCn} · ${charDef.nameEn}`
      : '旁白 · Narrator';
    const plateBg = charDef
      ? `linear-gradient(135deg, ${charDef.accentColor}, #F59E0B)`
      : 'linear-gradient(135deg, #475569, #1E293B)';

    this.fullCn = line.cn;
    this.fullEn = line.en;
    this.typedIdx = 0;

    this.innerEl.innerHTML = `
      <div class="dialogue-box" data-dlg="box" role="button" tabindex="0" aria-label="点击或按空格继续剧情">
        <div class="dialogue-top-row">
          <div class="manga-nameplate" style="background:${plateBg}">
            <span>${escapeHtml(speakerName)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button type="button" class="btn btn-sm btn-ghost-dark" data-dlg="lang" title="切换中英双语或纯英对话">
              ${this.dialogueBilingual ? '中英双语' : '仅英文'}
            </button>
            <button type="button" class="btn btn-sm btn-ghost-dark" data-dlg="skip" title="跳过当前幕剧情直接开战">
              跳过剧情 Skip &raquo;
            </button>
          </div>
        </div>

        <div class="dialogue-text-stack">
          <p class="dialogue-cn" data-dlg="cn" style="${this.dialogueBilingual ? '' : 'display:none'}"></p>
          <p class="dialogue-en" data-dlg="en"></p>
        </div>

        <div class="dialogue-footer">
          <span>剧情第 ${state.index + 1} / ${state.lines.length} 句</span>
          <span class="dialogue-continue-cue">点击或按 <span class="kbd">Space</span> / <span class="kbd">Enter</span> 继续 &#9660;</span>
        </div>
      </div>
    `;

    this.cnTextEl = this.innerEl.querySelector('[data-dlg="cn"]');
    this.enTextEl = this.innerEl.querySelector('[data-dlg="en"]');

    this.innerEl.querySelector('[data-dlg="lang"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dialogueBilingual = !this.dialogueBilingual;
      if (this.cnTextEl) {
        this.cnTextEl.style.display = this.dialogueBilingual ? '' : 'none';
      }
      const btn = this.innerEl.querySelector<HTMLButtonElement>('[data-dlg="lang"]');
      if (btn) btn.textContent = this.dialogueBilingual ? '中英双语' : '仅英文';
      this.finishTypewriterImmediately();
    });

    this.innerEl.querySelector('[data-dlg="skip"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.finishTypewriterImmediately();
      this.callbacks.onSkipDialogue();
    });

    this.innerEl.querySelector('[data-dlg="box"]')?.addEventListener('click', () => {
      this.handleDialogueAdvanceTap();
    });

    this.startTypewriter();
  }

  private startTypewriter(): void {
    const totalLen = Math.max(this.fullCn.length, this.fullEn.length);
    if (totalLen === 0) {
      this.callbacks.onTalkingStateChange(false);
      return;
    }

    this.callbacks.onTalkingStateChange(true);
    let tickCount = 0;

    const step = () => {
      if (this.mode !== 'dialogue') return;
      this.typedIdx += 2;
      tickCount += 1;

      if (this.cnTextEl) {
        this.cnTextEl.textContent = this.fullCn.slice(0, this.typedIdx);
      }
      if (this.enTextEl) {
        // Scale EN reveal smoothly alongside CN length
        const ratio = Math.min(1, this.typedIdx / Math.max(1, this.fullCn.length));
        const enCount = Math.ceil(this.fullEn.length * ratio);
        this.enTextEl.textContent = this.fullEn.slice(0, enCount);
      }

      if (tickCount % 4 === 1) {
        this.callbacks.onTextBlip();
      }

      if (this.typedIdx >= Math.max(this.fullCn.length, 1)) {
        this.finishTypewriterImmediately();
        return;
      }
      this.typeTimer = window.setTimeout(step, 20);
    };

    step();
  }

  private isTypewriterRunning(): boolean {
    return this.typeTimer !== null;
  }

  private finishTypewriterImmediately(): void {
    if (this.typeTimer !== null) {
      window.clearTimeout(this.typeTimer);
      this.typeTimer = null;
    }
    if (this.cnTextEl) this.cnTextEl.textContent = this.fullCn;
    if (this.enTextEl) this.enTextEl.textContent = this.fullEn;
    this.callbacks.onTalkingStateChange(false);
  }

  private handleDialogueAdvanceTap(): void {
    if (this.mode !== 'dialogue') return;
    if (this.isTypewriterRunning()) {
      this.finishTypewriterImmediately();
      return;
    }
    this.callbacks.onAdvanceDialogue();
  }

  // =========================================================================
  // Vocab Duel Mode (Stage 1 / 2 / 3 Zero-Latency Prompts)
  // =========================================================================

  showPrompt(prompt: GamePrompt, muted: boolean): void {
    this.clearTimers();
    this.mode = 'duel';
    this.prompt = prompt;
    this.muted = muted;
    this.startedAt = performance.now();
    this.pausedAccumMs = 0;
    this.pauseBeganAt = null;
    this.paused = false;
    this.locked = false;
    this.usedHint = false;
    this.awaitingManualAdvance = false;
    this.allowKeyboardAdvanceAfter = 0;
    this.remediationBlocking = false;
    this.usedTileStack = [];
    this.innerEl.classList.remove('is-remediation-masked');
    clearRemediationBodyMask();

    this.renderPromptDom(prompt);
    this.element.scrollTop = 0;
  }

  /** Live-updates Stage 2 Chinese hints in-place without resetting timers or choices. */
  refreshCnCue(updated: GamePrompt): void {
    if (this.mode !== 'duel' || !this.prompt || this.prompt.uid !== updated.uid || this.locked) return;
    this.prompt = updated;
    const slot = this.innerEl.querySelector<HTMLElement>('[data-duel="stem-slot"]');
    if (!slot) return;
    slot.innerHTML = this.buildStemHtml(updated);
    slot.querySelector('[data-duel="audio-blind"]')?.addEventListener('click', () => {
      this.callbacks.onReplayAudio(updated.wordId);
    });
  }

  private renderPromptDom(p: GamePrompt): void {
    const canSkip =
      p.stage === 1 && !p.isSuspicionRetry && !p.isSkipVerification && !p.isProbe;
    const badgeCls =
      p.phase === 'boss_rebuttal' || p.phase === 'boss_redemption'
        ? 'pill-dark-crimson'
        : p.isSuspicionRetry
          ? 'pill-dark-gold'
          : 'pill-dark-cyan';

    const stemHtml = this.buildStemHtml(p);
    const inputHtml =
      p.inputMode === 'production' ? this.buildProductionHtml(p) : this.buildChoicesHtml(p);

    this.innerEl.innerHTML = `
      <div class="duel-meta-row">
        <div class="duel-tags">
          <span class="pill ${badgeCls}">${escapeHtml(p.badgeText)}</span>
          <span class="pill pill-dark-gold">${escapeHtml(formatTierBadge(p.item.tier))} &middot; ${escapeHtml(p.item.cefr)}</span>
          ${p.isSuspicionRetry ? `<span class="pill pill-dark-crimson">迷雾复核</span>` : ''}
        </div>
        <div class="duel-tools">
          <button type="button" class="btn btn-sm btn-ghost-dark" data-duel="audio" title="重播英式发音 (R)">
            ${speakerSvg(14)} UK
          </button>
          <button type="button" class="btn btn-sm btn-ghost-dark" data-duel="hint" title="显示提示 (H)">
            提示 H
          </button>
          ${
            canSkip
              ? `<button type="button" class="btn btn-sm btn-ghost-dark" data-duel="skip" title="已掌握，下次验证 (K)">认识 K</button>`
              : ''
          }
          <span class="pill pill-dark-emerald calm-pace-pill" data-duel="pace">无倒计时</span>
        </div>
      </div>

      <div class="duel-stem-box">
        <div data-duel="stem-slot">${stemHtml}</div>
        <div data-duel="hint-slot"></div>
      </div>

      ${inputHtml}

      <div data-duel="feedback-slot"></div>

      <div class="hotkey-strip" aria-hidden="true">
        ${
          p.inputMode === 'production'
            ? `<span class="hotkey-item"><span class="kbd">拼写</span>+<span class="kbd">Enter</span> 提交</span><span class="hotkey-item"><span class="kbd">R</span> 听音</span><span class="hotkey-item"><span class="kbd">H</span> 提示</span>`
            : `<span class="hotkey-item"><span class="kbd">1</span>–<span class="kbd">4</span> 作答</span><span class="hotkey-item"><span class="kbd">R</span> 英式发音</span><span class="hotkey-item"><span class="kbd">H</span> 提示</span>${canSkip ? `<span class="hotkey-item"><span class="kbd">K</span> 已认识</span>` : ''}`
        }
        <span class="hotkey-item"><span class="kbd">Enter</span>/<span class="kbd">Space</span> 下一题</span>
        <span class="hotkey-item"><span class="kbd">V</span> 折叠画面</span>
        <span class="hotkey-item"><span class="kbd">Esc</span> 暂停</span>
      </div>
    `;

    this.feedbackSlotEl = this.innerEl.querySelector('[data-duel="feedback-slot"]');
    this.hintSlotEl = this.innerEl.querySelector('[data-duel="hint-slot"]');
    this.typingInputEl = this.innerEl.querySelector<HTMLInputElement>('[data-duel="typing-input"]');

    if (p.rootHint) {
      this.renderHintStrip(p.rootHint);
    }

    this.innerEl.querySelector('[data-duel="audio"]')?.addEventListener('click', () => {
      this.callbacks.onReplayAudio(p.wordId);
    });
    this.innerEl.querySelector('[data-duel="audio-blind"]')?.addEventListener('click', () => {
      this.callbacks.onReplayAudio(p.wordId);
    });
    this.innerEl.querySelector('[data-duel="hint"]')?.addEventListener('click', () => {
      this.triggerHint();
    });
    this.innerEl.querySelector('[data-duel="skip"]')?.addEventListener('click', () => {
      if (!this.locked) this.callbacks.onSwiftSkip();
    });

    if (p.inputMode === 'choice') {
      this.innerEl.querySelectorAll<HTMLButtonElement>('[data-choice-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.choiceId;
          if (cid) this.submitChoice(cid);
        });
      });
    } else {
      this.wireProductionEvents();
    }
  }

  private buildStemHtml(p: GamePrompt): string {
    if (p.format === '1B_audio' || p.audioOnly) {
      const cue = this.muted
        ? `<p class="duel-cn-cue" style="color:var(--gold-bright)">已静音提示：${escapeHtml(p.item.cn_gloss)} (${escapeHtml(p.item.uk_ipa)})</p>`
        : p.stemSecondary
          ? `<p class="duel-cn-cue">${escapeHtml(p.stemSecondary)}</p>`
          : '';
      return `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <button type="button" class="duel-audio-btn" data-duel="audio-blind">
            ${speakerSvg(20)} 播放英式听力线索 (R)
          </button>
          ${cue}
        </div>
      `;
    }

    if (p.format === '1A_recog') {
      return `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <div class="duel-headword-row">
          <h2 class="duel-headword">${escapeHtml(p.stemPrimary)}</h2>
          <span class="duel-ipa">${escapeHtml(p.item.uk_ipa)}</span>
          <span class="pill pill-dark-cyan">${escapeHtml(p.item.pos)}</span>
        </div>
      `;
    }

    if (p.format === '2B_iyow' || p.format === '3C_summary') {
      const clean = p.stemPrimary.replace(/^["“]+|["”]+$/g, '');
      return `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <p class="duel-sentence">
          <span class="iyow-highlight">&ldquo;${escapeHtml(clean)}&rdquo;</span>
          ${p.stemSecondary ? `<br /><span style="font-size:0.86em;color:#BAE6FD">${escapeHtml(p.stemSecondary)}</span>` : ''}
        </p>
        ${p.cnCue && !p.stemSecondary?.includes(p.cnCue) ? `<p class="duel-cn-cue">${escapeHtml(p.cnCue)}</p>` : ''}
      `;
    }

    return `
      <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
      <p class="duel-sentence" data-duel="sentence">${formatSentenceWithBlank(p.stemPrimary)}</p>
      ${p.stemSecondary ? `<p class="duel-cn-cue">${escapeHtml(p.stemSecondary)}</p>` : ''}
      ${p.cnCue && !p.stemSecondary?.includes(p.cnCue) ? `<p class="duel-cn-cue">${escapeHtml(p.cnCue)}</p>` : ''}
    `;
  }

  private buildChoicesHtml(p: GamePrompt): string {
    const choices = p.choices ?? [];
    const isCompact =
      choices.length > 0 && choices.every((c) => !c.subLabel && c.label.length <= 24);
    const items = choices
      .map(
        (c, idx) => `
          <button type="button" class="choice-btn" data-choice-id="${escapeHtml(c.id)}" data-choice-idx="${idx}">
            <span class="choice-key">${idx + 1}</span>
            <span class="choice-content">
              <span class="choice-primary">${escapeHtml(c.label)}</span>
              ${c.subLabel ? `<span class="choice-secondary">${escapeHtml(c.subLabel)}</span>` : ''}
            </span>
          </button>
        `
      )
      .join('');
    return `<div class="choice-grid${isCompact ? ' is-compact' : ''}" role="group" aria-label="作答选项">${items}</div>`;
  }

  private buildProductionHtml(p: GamePrompt): string {
    const tiles = p.letterTiles ?? [];
    const hasScaffold = Boolean(p.prefixMask || tiles.length > 0);
    const fullManual = this.manualFullSpellMode;
    const tilesHtml = tiles
      .map(
        (t, idx) =>
          `<button type="button" class="tile-btn" data-tile-idx="${idx}" data-tile-val="${escapeHtml(t)}">${escapeHtml(t)}</button>`
      )
      .join('');
    return `
      <div class="production-wrap" data-duel="production-wrap">
        <div class="production-mode-bar">
          ${
            !fullManual && p.prefixMask
              ? `<div class="prefix-mask" data-duel="prefix-mask">${escapeHtml(p.prefixMask)}</div>`
              : `<div class="prefix-mask is-manual" data-duel="prefix-mask">⌨️ 全手动盲拼模式</div>`
          }
          ${
            hasScaffold
              ? `
                <button
                  type="button"
                  class="production-mode-toggle ${fullManual ? 'is-manual' : ''}"
                  data-duel="toggle-spell-mode"
                  aria-pressed="${fullManual}"
                  title="切换键盘全拼模式或字母块辅助模式"
                >
                  ${fullManual ? '⌨️ 键盘全拼' : '🧩 字母块'}
                </button>
              `
              : ''
          }
        </div>
        <form class="typing-row" data-duel="typing-form" autocomplete="off">
          <input
            type="text"
            class="typing-input"
            data-duel="typing-input"
            placeholder="${fullManual ? '键盘全拼：完整输入英式拼写 (BrE)...' : '输入英式标准拼写 (BrE)...'}"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            enterkeyhint="done"
            aria-label="输入英式英语单词"
          />
          <button type="submit" class="btn btn-gold btn-lg">看招！TAKE THAT!</button>
        </form>
        ${
          !fullManual && tiles.length > 0
            ? `
              <div class="tile-dock-row" data-duel="tile-dock">
                <div class="tile-grid">${tilesHtml}</div>
                <div style="display:flex;gap:6px">
                  <button type="button" class="btn btn-sm btn-ghost-dark" data-duel="tile-back">&larr; 退格</button>
                  <button type="button" class="btn btn-sm btn-ghost-dark" data-duel="tile-clear">清空</button>
                </div>
              </div>
            `
            : ''
        }
      </div>
    `;
  }

  private wireProductionEvents(): void {
    const form = this.innerEl.querySelector<HTMLFormElement>('[data-duel="typing-form"]');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitTyped();
    });

    this.innerEl.querySelector('[data-duel="toggle-spell-mode"]')?.addEventListener('click', () => {
      if (this.locked || !this.prompt) return;
      const savedText = this.typingInputEl?.value ?? '';
      this.manualFullSpellMode = !this.manualFullSpellMode;
      this.usedTileStack = [];
      const wrap = this.innerEl.querySelector('[data-duel="production-wrap"]');
      if (wrap) {
        const tmp = document.createElement('div');
        tmp.innerHTML = this.buildProductionHtml(this.prompt);
        const nextWrap = tmp.firstElementChild;
        if (nextWrap) {
          wrap.replaceWith(nextWrap);
          this.typingInputEl = this.innerEl.querySelector<HTMLInputElement>('[data-duel="typing-input"]');
          if (this.typingInputEl) {
            this.typingInputEl.value = savedText;
          }
          this.wireProductionEvents();
          if (this.manualFullSpellMode && this.typingInputEl) {
            this.typingInputEl.focus();
          }
        }
      }
    });

    this.typingInputEl?.addEventListener('input', () => {
      if (this.typingInputEl && this.typingInputEl.value === '' && this.usedTileStack.length > 0) {
        this.usedTileStack = [];
        this.innerEl.querySelectorAll<HTMLButtonElement>('[data-tile-idx]').forEach((b) => {
          b.classList.remove('is-used');
          b.disabled = false;
        });
      }
    });

    const isDesktop = window.matchMedia && window.matchMedia('(min-width: 640px)').matches;
    if (isDesktop && this.typingInputEl) {
      window.setTimeout(() => this.typingInputEl?.focus(), 20);
    }

    this.innerEl.querySelectorAll<HTMLButtonElement>('[data-tile-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.locked || !this.typingInputEl || btn.classList.contains('is-used')) return;
        const idx = Number(btn.dataset.tileIdx);
        const val = btn.dataset.tileVal ?? '';
        btn.classList.add('is-used');
        btn.disabled = true;
        this.usedTileStack.push(idx);
        this.typingInputEl.value = `${this.typingInputEl.value}${val}`;
      });
    });

    this.innerEl.querySelector('[data-duel="tile-back"]')?.addEventListener('click', () => {
      if (this.locked || !this.typingInputEl) return;
      if (this.usedTileStack.length > 0) {
        const lastIdx = this.usedTileStack.pop()!;
        const tileBtn = this.innerEl.querySelector<HTMLButtonElement>(`[data-tile-idx="${lastIdx}"]`);
        if (tileBtn) {
          const val = tileBtn.dataset.tileVal ?? '';
          tileBtn.classList.remove('is-used');
          tileBtn.disabled = false;
          if (this.typingInputEl.value.endsWith(val)) {
            this.typingInputEl.value = this.typingInputEl.value.slice(0, -val.length);
            return;
          }
        }
      }
      this.typingInputEl.value = this.typingInputEl.value.slice(0, -1);
    });

    this.innerEl.querySelector('[data-duel="tile-clear"]')?.addEventListener('click', () => {
      if (this.locked || !this.typingInputEl) return;
      this.typingInputEl.value = '';
      this.usedTileStack = [];
      this.innerEl.querySelectorAll<HTMLButtonElement>('[data-tile-idx]').forEach((b) => {
        b.classList.remove('is-used');
        b.disabled = false;
      });
    });
  }

  private renderHintStrip(text: string): void {
    if (!this.hintSlotEl) return;
    this.hintSlotEl.innerHTML = `<div class="duel-hint-strip">${escapeHtml(text)}</div>`;
  }

  triggerHint(): void {
    if (this.mode !== 'duel' || !this.prompt || this.locked) return;
    this.usedHint = true;
    const p = this.prompt;
    const parts: string[] = [];
    if (p.item.cn_gloss) parts.push(`释义：${p.item.cn_gloss}`);
    if (p.item.olevel_cloze.hint_rationale) parts.push(p.item.olevel_cloze.hint_rationale);
    if (p.item.word_family && p.item.word_family.length > 0) {
      parts.push(`词族：${p.item.word_family.slice(0, 3).join(' · ')}`);
    }
    this.renderHintStrip(`💡 ${parts.join(' · ')}`);
  }

  handleKey(e: KeyboardEvent): boolean {
    if (this.mode === 'dialogue') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.handleDialogueAdvanceTap();
        return true;
      }
      return false;
    }

    if (this.mode !== 'duel' || !this.prompt) return false;

    if (this.locked) {
      const activeTag = document.activeElement?.tagName;
      const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      if (inInput) {
        return false;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        this.callbacks.onReplayAudio(this.prompt.wordId);
        return true;
      }
      if (
        !this.remediationBlocking &&
        this.awaitingManualAdvance &&
        (e.key === ' ' || e.key === 'Enter') &&
        performance.now() >= this.allowKeyboardAdvanceAfter
      ) {
        e.preventDefault();
        this.advanceDuelNow();
        return true;
      }
      return false;
    }

    const inInput = document.activeElement === this.typingInputEl;
    if (this.prompt.inputMode === 'production') {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitTyped();
        return true;
      }
      if (!inInput && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        this.callbacks.onReplayAudio(this.prompt.wordId);
        return true;
      }
      if (!inInput && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        this.triggerHint();
        return true;
      }
      return false;
    }

    const keyLower = e.key.toLowerCase();
    const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, s: 1, d: 2, f: 3 };
    if (keyLower in map) {
      const choice = this.prompt.choices?.[map[keyLower]];
      if (choice) {
        e.preventDefault();
        this.submitChoice(choice.id);
        return true;
      }
    }
    if (keyLower === 'r') {
      e.preventDefault();
      this.callbacks.onReplayAudio(this.prompt.wordId);
      return true;
    }
    if (keyLower === 'h') {
      e.preventDefault();
      this.triggerHint();
      return true;
    }
    if (
      keyLower === 'k' &&
      this.prompt.stage === 1 &&
      !this.prompt.isSuspicionRetry &&
      !this.prompt.isSkipVerification &&
      !this.prompt.isProbe
    ) {
      e.preventDefault();
      this.callbacks.onSwiftSkip();
      return true;
    }
    return false;
  }

  private getElapsedMs(): number {
    const now = this.pauseBeganAt ?? performance.now();
    return Math.max(0, now - this.startedAt - this.pausedAccumMs);
  }

  private submitChoice(choiceId: string): void {
    if (this.locked || !this.prompt) return;
    this.locked = true;
    this.callbacks.onSubmitDuel({
      choiceId,
      rtMs: Math.round(this.getElapsedMs()),
      usedHint: this.usedHint,
    });
  }

  private submitTyped(): void {
    if (this.locked || !this.prompt || !this.typingInputEl) return;
    const raw = this.typingInputEl.value.trim();
    if (!raw) return;
    this.locked = true;
    this.callbacks.onSubmitDuel({
      typedAnswer: raw,
      rtMs: Math.round(this.getElapsedMs()),
      usedHint: this.usedHint,
    });
  }

  /**
   * Calm manual-advance feedback review card for BOTH hits and misses.
   * Never auto-flips the screen: keeps word, UK IPA, CN+EN gloss, rationale, and UK audio replay
   * visible until the student clicks "下一题 · 继续 →" or presses Enter / Space.
   */
  showEvaluation(ev: AnswerEvaluation, pickedChoiceId?: string): void {
    if (this.mode !== 'duel' || !this.prompt) return;
    const isMiss = !ev.correct;
    this.locked = true;
    this.awaitingManualAdvance = true;
    this.remediationBlocking = isMiss;
    this.innerEl.classList.remove('is-remediation-masked');
    // Brief key-bounce guard so the Enter press that submitted Stage 3 spelling never skips review
    this.allowKeyboardAdvanceAfter = performance.now() + 200;

    const p = this.prompt;
    const stemSlot = this.innerEl.querySelector<HTMLElement>('[data-duel="stem-slot"]');
    const sentenceEl = this.innerEl.querySelector('[data-duel="sentence"]');
    if (
      sentenceEl &&
      (p.format === '2A_cloze' || p.format === '2C_collocation' || p.format === '3A_typing' || p.format === '3B_nuance')
    ) {
      sentenceEl.innerHTML = formatSentenceWithBlank(p.stemPrimary, ev.correctDisplay, isMiss);
    }

    if (isMiss && stemSlot) {
      if (p.format === '1A_recog') {
        const hwEl = stemSlot.querySelector<HTMLElement>('.duel-headword');
        if (hwEl) hwEl.setAttribute('data-remediation-mask', 'word');
      }
      stemSlot.querySelectorAll('[data-remediation="sentence-cn"], [data-remediation="example-box"]').forEach((n) => n.remove());
      if (stemHasFullEnglishSentence(p.format) && sentenceEl) {
        const cnHtml = buildRemediationSentenceCnHtml(p.item);
        if (cnHtml) sentenceEl.insertAdjacentHTML('afterend', cnHtml);
      } else {
        stemSlot.insertAdjacentHTML('beforeend', buildRemediationExampleBoxHtml(p.item));
      }
    }

    if (isMiss && this.hintSlotEl && this.hintSlotEl.textContent?.trim()) {
      this.hintSlotEl.setAttribute('data-remediation-mask', 'word');
    }

    const it = p.item;
    const remediationTarget = resolvePromptRemediationTarget(p, ev.correctDisplay);
    const maskWords = Array.from(
      new Set(
        [
          it.headword,
          ev.correctDisplay,
          it.olevel_cloze.answer,
          remediationTarget.expectedWord,
          ...remediationTarget.acceptedForms,
        ].filter(Boolean),
      ),
    );

    if (p.inputMode === 'choice') {
      this.innerEl.querySelectorAll<HTMLButtonElement>('[data-choice-id]').forEach((btn) => {
        btn.disabled = true;
        const cid = btn.dataset.choiceId;
        const c = p.choices?.find((x) => x.id === cid);
        if (c?.isCorrect) {
          btn.classList.add('is-correct');
          if (isMiss) {
            const primaryEl = btn.querySelector<HTMLElement>('.choice-primary');
            if (primaryEl) {
              if (p.format === '1A_recog') {
                primaryEl.innerHTML = maskWordOccurrencesHtml(c.label, maskWords);
              } else {
                primaryEl.setAttribute('data-remediation-mask', 'word');
              }
            }
          }
        } else if (cid === pickedChoiceId && !ev.correct) btn.classList.add('is-wrong');
        else btn.classList.add('is-dimmed');
      });
    } else if (this.typingInputEl) {
      this.typingInputEl.blur();
      this.typingInputEl.disabled = true;
      this.typingInputEl.classList.add(ev.correct ? 'is-correct' : 'is-wrong');
      if (isMiss) {
        const prefixEl = this.innerEl.querySelector<HTMLElement>('[data-duel="prefix-mask"]');
        if (prefixEl) prefixEl.setAttribute('data-remediation-mask', 'word');
        const tileGridEl = this.innerEl.querySelector<HTMLElement>('.tile-grid');
        if (tileGridEl) tileGridEl.setAttribute('data-remediation-mask', 'word');
      }
      this.innerEl.querySelectorAll<HTMLButtonElement>('[data-tile-idx]').forEach((b) => {
        b.disabled = true;
      });
      const toggleModeBtn = this.innerEl.querySelector<HTMLButtonElement>('[data-duel="toggle-spell-mode"]');
      if (toggleModeBtn) toggleModeBtn.disabled = true;
      const submitBtn = this.innerEl.querySelector<HTMLButtonElement>('[data-duel="typing-form"] button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
    }

    const hasAme = Boolean(ev.softUsSpellingWarning);
    const bannerClass = isMiss ? 'is-miss' : hasAme ? 'is-ame' : 'is-hit';

    let headlineHtml = '';
    if (ev.correct && !hasAme) {
      const tags: string[] = [];
      if (ev.callout) tags.push(ev.callout);
      if (ev.velocityFastTracked) tags.push('极速跳级 -> S2');
      if (ev.suspicionCleared) tags.push('迷雾疑点清除');
      if (ev.examLockedNow) tags.push('考前锁定！');
      else if (ev.stagePromotedTo) tags.push(`晋升 Stage ${ev.stagePromotedTo}`);
      headlineHtml = `✓ +${ev.pointsDelta} &middot; ${escapeHtml(tags.join(' · ') || '答对了！')}`;
    } else if (ev.correct && hasAme && ev.softUsSpellingWarning) {
      const w = ev.softUsSpellingWarning;
      headlineHtml = `⚠ 英式拼写提醒：<strong>${escapeHtml(w.expectedUk)}</strong>（新加坡 O-Level 使用英式拼写，已记为过关）`;
    } else {
      const extra = [
        ev.shieldAbsorbed ? '红笔护盾保住连击' : '',
        ev.enteredSuspicion ? '已记入迷雾疑点' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const answerHtml =
        p.format === '1A_recog'
          ? `<strong><span data-remediation-mask="word">${escapeHtml(it.headword)}</span> — ${maskWordOccurrencesHtml(it.en_definition, maskWords)} (${escapeHtml(it.cn_gloss)})</strong>`
          : `<strong data-remediation-mask="word">${escapeHtml(ev.correctDisplay)}</strong>`;
      headlineHtml = `✗ 正确答案：${answerHtml}${extra ? ` &middot; ${escapeHtml(extra)}` : ''}`;
    }

    const enDefHtml = isMiss ? maskWordOccurrencesHtml(it.en_definition, maskWords) : escapeHtml(it.en_definition);
    const explanationHtml = ev.explanation
      ? isMiss
        ? maskWordOccurrencesHtml(ev.explanation, maskWords)
        : escapeHtml(ev.explanation)
      : '';
    const paraphraseLine = it.synonym_register_notes.paraphrase_bridge
      ? `<div class="feedback-extra"><strong>Paper 2 改写：</strong>${
          isMiss
            ? `<span data-remediation-mask="word">${escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</span>`
            : escapeHtml(it.synonym_register_notes.paraphrase_bridge)
        }</div>`
      : '';
    const ukLine = it.uk_spelling_note
      ? `<div class="feedback-extra" style="color:#FDE68A"><strong>英式拼写：</strong>${
          isMiss
            ? `<span data-remediation-mask="word">${escapeHtml(it.uk_spelling_note)}</span>`
            : escapeHtml(it.uk_spelling_note)
        }</div>`
      : '';
    const remediationBoxHtml = isMiss
      ? buildRemediationBoxHtml(remediationTarget.expectedWord)
      : '';

    if (this.feedbackSlotEl) {
      this.feedbackSlotEl.innerHTML = `
        <div class="feedback-card ${bannerClass}" data-duel="feedback-card">
          <div class="feedback-headline">${headlineHtml}</div>
          <div class="feedback-word-line">
            <strong class="feedback-headword"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(it.headword)}</strong>
            <span class="duel-ipa">${escapeHtml(it.uk_ipa)}</span>
            <span class="feedback-cn">${escapeHtml(it.cn_gloss)}</span>
          </div>
          <div class="feedback-detail">${enDefHtml}</div>
          ${explanationHtml ? `<div class="feedback-detail">${explanationHtml}</div>` : ''}
          ${paraphraseLine}
          ${ukLine}
          ${remediationBoxHtml}
          <div class="feedback-actions">
            <button type="button" class="btn btn-dark feedback-audio-btn" data-duel="review-audio" title="重听英式发音 (R)">
              ${speakerSvg(16)} 重听英音 (R)
            </button>
            <button type="button" class="btn btn-hero duel-next-btn" data-duel="next-btn"${isMiss ? ' disabled' : ''}>
              下一题 · 继续 &rarr; <span class="kbd desktop-only-kbd">Enter</span>
            </button>
          </div>
        </div>
      `;

      this.feedbackSlotEl.querySelector('[data-duel="review-audio"]')?.addEventListener('click', () => {
        this.callbacks.onReplayAudio(it.id);
      });

      const nextBtn = this.feedbackSlotEl.querySelector<HTMLButtonElement>('[data-duel="next-btn"]');
      nextBtn?.addEventListener('click', () => this.advanceDuelNow());
      if (isMiss) {
        wireRemediationBox({
          containerEl: this.innerEl,
          rootEl: this.feedbackSlotEl,
          nextBtn,
          item: it,
          expectedWord: remediationTarget.expectedWord,
          acceptedForms: remediationTarget.acceptedForms,
          ukUsVariants: this.callbacks.ukUsVariants,
          onPass: () => {
            this.remediationBlocking = false;
            this.allowKeyboardAdvanceAfter = performance.now() + 220;
            this.callbacks.onReplayAudio(it.id);
          },
        });
      } else if (nextBtn) {
        window.requestAnimationFrame(() => {
          nextBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
    }
  }

  private advanceDuelNow(): void {
    if (!this.awaitingManualAdvance || this.remediationBlocking) return;
    this.awaitingManualAdvance = false;
    this.clearTimers();
    this.callbacks.onDuelAdvanceReady();
  }

  clearTimers(): void {
    if (this.typeTimer !== null) {
      window.clearTimeout(this.typeTimer);
      this.typeTimer = null;
    }
  }

  destroy(): void {
    this.clearTimers();
    clearRemediationBodyMask();
    this.element.remove();
  }
}
