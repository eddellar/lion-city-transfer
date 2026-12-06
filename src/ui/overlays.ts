import { renderCharacterSvg } from '../art/characters-svg';
import { renderSceneSvg } from '../art/scenes-svg';
import { BADGES, type BadgeId } from '../story/badges';
import { CHARACTERS } from '../story/characters';
import {
  BGM_PRESETS,
  type BgmPresetId,
  type DiagnosticItem,
  type DiagnosticResult,
  type EpisodeSummary,
  type EvidenceNotebookData,
  type EvidenceNotebookEntry,
  type ImportMergeSummary,
  type PartnerSkillDef,
  type PartnerSkillId,
  type PromptChoice,
  type VocabItem,
} from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTierShort(tier: EvidenceNotebookEntry['tier']): string {
  switch (tier) {
    case 'STEM_Math':
      return '数学 Math';
    case 'STEM_Physics':
      return '物理 Physics';
    case 'STEM_Chem':
      return '化学 Chem';
    case 'STEM_Lab':
      return '实验 Lab';
    default:
      return tier;
  }
}

/* ============================================================================
   1. Ms Tan's Calm Untimed Red-Pen Leech Contrast Card
   ============================================================================ */

export class RedPenLeechModal {
  readonly element: HTMLElement;
  private readonly item: VocabItem;
  private readonly onPlayAudio: (wordId: string) => void;
  private readonly onContinue: () => void;

  private closed = false;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    item: VocabItem,
    callbacks: { onPlayAudio: (wordId: string) => void; onContinue: () => void }
  ) {
    this.item = item;
    this.onPlayAudio = callbacks.onPlayAudio;
    this.onContinue = callbacks.onContinue;

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', `陈老师红笔精讲卡：${item.headword}`);

    this.onKeyBound = (e: KeyboardEvent) => {
      if (this.closed) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        this.onPlayAudio(this.item.id);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.finish();
      }
    };

    this.render();
    window.addEventListener('keydown', this.onKeyBound);
  }

  private render(): void {
    const it = this.item;
    const familyHtml =
      it.word_family && it.word_family.length > 0
        ? it.word_family.map((w) => `<span class="pill pill-sky">${escapeHtml(w)}</span>`).join(' ')
        : `<span style="color:var(--text-dark-sub)">${escapeHtml(it.pos)}</span>`;

    const trapsHtml = it.confusable_distractors
      .slice(0, 3)
      .map(
        (d) =>
          `<div style="font-size:0.84rem"><strong style="color:var(--crimson)">&ne; ${escapeHtml(d.word)}</strong> <span class="pill pill-ink" style="font-size:0.68rem">${escapeHtml(d.trap_type.replace('_', ' '))}</span> ${escapeHtml(d.why_wrong)}</div>`
      )
      .join('');

    this.element.innerHTML = `
      <div class="modal-card">
        <div class="redpen-banner">
          <div class="redpen-avatar" aria-hidden="true">${renderCharacterSvg('mstan', 'serious', { uid: 'leech_mstan' })}</div>
          <div style="flex:1">
            <span class="pill pill-crimson">陈老师红笔精讲 &middot; 自主慢读卡</span>
            <h2 class="modal-title" style="margin-top:4px">${escapeHtml(it.headword)} <span class="ipa" style="color:var(--sky);font-size:0.94rem">${escapeHtml(it.uk_ipa)}</span></h2>
          </div>
          <span class="pill pill-emerald">无倒计时</span>
        </div>

        <div class="redpen-section">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div>
              <div style="font-weight:900;font-size:0.96rem">${escapeHtml(it.cn_gloss)}</div>
              <div style="font-size:0.86rem;color:var(--text-dark-sub)">${escapeHtml(it.en_definition)}</div>
            </div>
            <button type="button" class="btn btn-sm" data-rp="audio">🔊 听英式发音 (R)</button>
          </div>
        </div>

        <div class="redpen-section">
          <div class="redpen-section-title">词根词族 Word Family</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px">${familyHtml}</div>
        </div>

        <div class="redpen-section">
          <div class="redpen-section-title">O-Level 易混陷阱 Confusable Traps</div>
          ${trapsHtml}
        </div>

        <div class="redpen-section">
          <div class="redpen-section-title">陈老师用法批注</div>
          <div style="font-size:0.84rem">${escapeHtml(it.synonym_register_notes.usage_note)}</div>
          ${it.synonym_register_notes.paraphrase_bridge ? `<div style="font-size:0.84rem"><strong>Paper 2 改写：</strong>${escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</div>` : ''}
          ${it.uk_spelling_note ? `<div style="font-size:0.84rem;color:#92400E"><strong>英式拼写：</strong>${escapeHtml(it.uk_spelling_note)}</div>` : ''}
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-hero" data-rp="continue">看明白了，继续 &rarr;</button>
        </div>
      </div>
    `;

    this.element.querySelector('[data-rp="audio"]')?.addEventListener('click', () => {
      this.onPlayAudio(this.item.id);
    });
    this.element.querySelector('[data-rp="continue"]')?.addEventListener('click', () => {
      this.finish();
    });
  }

  private finish(): void {
    if (this.closed) return;
    this.destroy();
    this.onContinue();
  }

  destroy(): void {
    this.closed = true;
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   2. Act 3 Partner Skill 1-of-3 Draft Modal (Untimed — Calm Selection)
   ============================================================================ */

export class PartnerSkillModal {
  readonly element: HTMLElement;
  private readonly options: PartnerSkillDef[];
  private readonly onSelect: (id: PartnerSkillId) => void;

  private closed = false;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(options: PartnerSkillDef[], onSelect: (id: PartnerSkillId) => void) {
    this.options = options.slice(0, 3);
    this.onSelect = onSelect;

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '选择伙伴支援技能');

    this.onKeyBound = (e: KeyboardEvent) => {
      if (this.closed) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const picked = this.options[Number(e.key) - 1];
        if (picked) {
          e.preventDefault();
          this.choose(picked.id);
        }
      }
    };

    this.render();
    window.addEventListener('keydown', this.onKeyBound);
  }

  private render(): void {
    const cardsHtml = this.options
      .map((sk, idx) => {
        const owner = CHARACTERS[sk.owner];
        const chargeText = sk.charges < 50 ? `${sk.charges} 次生效` : '本集全程生效';
        return `
          <button type="button" class="skill-card" data-skill-id="${escapeHtml(sk.id)}">
            <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px">
              <div style="display:flex;align-items:center;gap:7px">
                <div class="bond-avatar" style="width:36px;height:36px">${renderCharacterSvg(sk.owner, 'excited', { uid: `sk_${idx}` })}</div>
                <span class="pill pill-crimson">${escapeHtml(owner.nameCn)}</span>
              </div>
              <span class="kbd">${idx + 1}</span>
            </div>
            <div style="font-size:1rem;font-weight:900">${escapeHtml(sk.nameCn)}</div>
            <div style="font-size:0.74rem;font-weight:700;color:var(--text-dark-sub)">${escapeHtml(sk.nameEn)}</div>
            <div style="font-size:0.82rem;line-height:1.4">${escapeHtml(sk.descCn)}</div>
            <div style="margin-top:auto;font-size:0.72rem;font-weight:900;color:var(--crimson)">${chargeText}</div>
          </button>
        `;
      })
      .join('');

    this.element.innerHTML = `
      <div class="modal-card is-wide">
        <div class="modal-header">
          <div>
            <span class="pill pill-gold">幕三 · 伙伴战术支援 (3 选 1)</span>
            <h2 class="modal-title" style="margin-top:5px">从容阅读并选择一项伙伴技能，迎战终极反驳！</h2>
          </div>
          <span class="pill pill-emerald">自主选择</span>
        </div>
        <div class="skill-grid">${cardsHtml}</div>
      </div>
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-skill-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skillId as PartnerSkillId | undefined;
        if (id) this.choose(id);
      });
    });
  }

  private choose(id: PartnerSkillId): void {
    if (this.closed) return;
    this.destroy();
    this.onSelect(id);
  }

  destroy(): void {
    this.closed = true;
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   3. Episode Complete / Case Solved Debrief Modal
   ============================================================================ */

export class EpisodeSummaryModal {
  readonly element: HTMLElement;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    summary: EpisodeSummary,
    callbacks: { onNextEpisode: () => void; onReturnHub: () => void },
    todayProgress?: {
      uniqueWords: number;
      newWords: number;
      reviewedWords: number;
      goal: number;
      goalReached: boolean;
    }
  ) {
    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '案件结案战报');

    const partner = CHARACTERS[summary.partnerId];
    const accPct = Math.round(summary.accuracy * 100);
    const todayBannerHtml = todayProgress
      ? `
          <div class="redpen-section" style="background:${todayProgress.goalReached ? '#ECFDF5' : '#F0F9FF'};border-color:${todayProgress.goalReached ? '#10B981' : '#0284C7'}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <strong style="font-size:0.86rem;color:var(--ink)">📊 今日已背诵 ${todayProgress.uniqueWords} / ${todayProgress.goal} 词</strong>
              <span class="pill ${todayProgress.goalReached ? 'pill-emerald' : 'pill-sky'}" style="font-size:0.72rem">
                ${todayProgress.goalReached ? '🎉 今日目标达成' : `新学 ${todayProgress.newWords} · 复习 ${todayProgress.reviewedWords}`}
              </span>
            </div>
          </div>
        `
      : '';
    const badgesHtml =
      summary.newlyUnlockedBadges.length > 0
        ? `
          <div class="redpen-section" style="background:#FFFBEB;border-color:#F59E0B">
            <div class="redpen-section-title" style="color:#B45309">🎉 解锁新徽章！</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${summary.newlyUnlockedBadges
                .map(
                  (b) =>
                    `<span class="pill pill-gold">${escapeHtml(b.icon)} ${escapeHtml(b.titleCn)} (+${b.rewardCoins} 币)</span>`
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    this.element.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div>
            <span class="pill ${summary.caseJustSolved ? 'pill-emerald' : 'pill-gold'}">
              ${summary.caseJustSolved ? '🏆 案件彻底告破！CASE SOLVED' : '✨ 本幕任务完成'}
            </span>
            <h2 class="modal-title" style="margin-top:6px">${escapeHtml(summary.caseTitleCn)} &middot; ${escapeHtml(summary.episodeTitleCn)}</h2>
            <p class="modal-sub">所有 FSRS-5 记忆曲线与剧情存档已自动保存。</p>
          </div>
        </div>

        <div class="summary-grid">
          <div class="summary-tile">
            <div class="summary-val" style="color:var(--crimson)">${summary.objectionsLanded}</div>
            <div class="summary-lbl">精准异议反驳</div>
          </div>
          <div class="summary-tile">
            <div class="summary-val" style="color:#059669">${accPct}%</div>
            <div class="summary-lbl">${summary.correct}/${summary.retrievals} 正确率</div>
          </div>
          <div class="summary-tile">
            <div class="summary-val" style="color:#0284C7">${summary.arpm.toFixed(1)}</div>
            <div class="summary-lbl">ARPM 词/分</div>
          </div>
          <div class="summary-tile">
            <div class="summary-val" style="color:#D97706">+${summary.coinsEarned} 🪙</div>
            <div class="summary-lbl">校园币 (连击 x${summary.maxCombo})</div>
          </div>
        </div>

        <div class="bond-row" style="background:#FFFBEB;border-color:#F59E0B">
          <div class="bond-avatar">${renderCharacterSvg(summary.partnerId, 'excited', { uid: 'sum_partner' })}</div>
          <div class="bond-info">
            <div class="bond-name-row">
              <span>搭档羁绊：${escapeHtml(partner.nameCn)}</span>
              <span class="pill pill-crimson">
                +${summary.bondXpGained} XP &middot; Lv.${summary.bondLevelAfter}${summary.bondLeveledUp ? ' ⬆ 升级！' : ''}
              </span>
            </div>
            <div style="font-size:0.78rem;color:var(--text-dark-sub)">
              晋升词汇: <strong>${summary.stagePromotions}</strong> &middot;
              考前锁定: <strong style="color:#059669">${summary.examLockedCount}</strong> &middot;
              迷雾清除: <strong>${summary.cluesCleared}</strong>
            </div>
          </div>
        </div>

        ${todayBannerHtml}
        ${badgesHtml}

        <div class="modal-actions">
          <button type="button" class="btn" data-es="hub">返回校园地图</button>
          <button type="button" class="btn btn-hero" data-es="next">继续下一幕 &raquo;</button>
        </div>
      </div>
    `;

    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.destroy();
        callbacks.onReturnHub();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.destroy();
        callbacks.onNextEpisode();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);

    this.element.querySelector('[data-es="hub"]')?.addEventListener('click', () => {
      this.destroy();
      callbacks.onReturnHub();
    });
    this.element.querySelector('[data-es="next"]')?.addEventListener('click', () => {
      this.destroy();
      callbacks.onNextEpisode();
    });
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   4. Evidence Notebook Modal (错词证物本)
   ============================================================================ */

export class EvidenceNotebookModal {
  readonly element: HTMLElement;
  private readonly data: EvidenceNotebookData;
  private readonly onPlayAudio: (wordId: string, headword: string) => void;
  private readonly onClose: () => void;
  private activeTab: 'leeches' | 'recentMissed' | 'mastered' = 'leeches';
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    data: EvidenceNotebookData,
    callbacks: { onPlayAudio: (wordId: string, headword: string) => void; onClose: () => void }
  ) {
    this.data = data;
    this.onPlayAudio = callbacks.onPlayAudio;
    this.onClose = callbacks.onClose;

    if (data.leeches.length === 0 && data.recentMissed.length > 0) {
      this.activeTab = 'recentMissed';
    } else if (data.leeches.length === 0 && data.mastered.length > 0) {
      this.activeTab = 'mastered';
    }

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '错词证物本');

    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);
    this.render();
  }

  private render(): void {
    const entries: EvidenceNotebookEntry[] = this.data[this.activeTab];
    const rowsHtml =
      entries.length === 0
        ? `<div class="redpen-section" style="text-align:center;color:var(--text-dark-sub)">当前分类暂无记录，完成一集校园案件后会自动收录！</div>`
        : entries
            .map(
              (w) => `
                <div class="notebook-row">
                  <div style="min-width:0;flex:1">
                    <div style="display:flex;align-items:baseline;gap:7px;flex-wrap:wrap">
                      <strong style="font-size:1rem">${escapeHtml(w.headword)}</strong>
                      <span class="ipa" style="color:var(--sky);font-size:0.84rem">${escapeHtml(w.ukIpa)}</span>
                      <span class="pill pill-ink" style="font-size:0.68rem">${escapeHtml(formatTierShort(w.tier))} · S${w.stage}</span>
                      ${w.isLeech ? `<span class="pill pill-crimson" style="font-size:0.68rem">红笔顽固</span>` : ''}
                    </div>
                    <div style="font-size:0.86rem;font-weight:700;margin-top:2px">${escapeHtml(w.cnGloss)} &mdash; <span style="font-weight:500;color:var(--text-dark-sub)">${escapeHtml(w.enDefinition)}</span></div>
                    <div style="font-size:0.76rem;color:var(--text-dark-sub);margin-top:2px">${escapeHtml(w.usageNote)}</div>
                  </div>
                  <button type="button" class="btn btn-sm" data-nb-audio="${escapeHtml(w.wordId)}" data-nb-word="${escapeHtml(w.headword)}">🔊</button>
                </div>
              `
            )
            .join('');

    this.element.innerHTML = `
      <div class="modal-card is-wide">
        <div class="modal-header">
          <div>
            <span class="pill pill-crimson">Evidence Notebook</span>
            <h2 class="modal-title" style="margin-top:5px">📒 校园侦探 · 错词证物本</h2>
          </div>
          <button type="button" class="btn btn-sm" data-nb="close">&times;</button>
        </div>

        <div class="notebook-tabs">
          <button type="button" class="btn btn-sm ${this.activeTab === 'leeches' ? 'btn-gold' : ''}" data-nb-tab="leeches">
            红笔顽固词 (${this.data.counts.leeches})
          </button>
          <button type="button" class="btn btn-sm ${this.activeTab === 'recentMissed' ? 'btn-gold' : ''}" data-nb-tab="recentMissed">
            近期迷雾词 (${this.data.counts.recentMissed})
          </button>
          <button type="button" class="btn btn-sm ${this.activeTab === 'mastered' ? 'btn-gold' : ''}" data-nb-tab="mastered">
            已考前锁定 (${this.data.counts.mastered})
          </button>
        </div>

        <div class="notebook-list">${rowsHtml}</div>

        <div class="modal-actions">
          <button type="button" class="btn btn-gold" data-nb="close-btn">关闭</button>
        </div>
      </div>
    `;

    this.element.querySelector('[data-nb="close"]')?.addEventListener('click', () => this.close());
    this.element.querySelector('[data-nb="close-btn"]')?.addEventListener('click', () => this.close());
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-nb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.nbTab as 'leeches' | 'recentMissed' | 'mastered';
        if (tab) {
          this.activeTab = tab;
          this.render();
        }
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-nb-audio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.nbAudio;
        const word = btn.dataset.nbWord;
        if (wid && word) this.onPlayAudio(wid, word);
      });
    });
  }

  private close(): void {
    this.destroy();
    this.onClose();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   5. 12 Collectible Singapore Badges Drawer Modal
   ============================================================================ */

export class BadgesDrawerModal {
  readonly element: HTMLElement;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(unlockedIds: BadgeId[], onClose: () => void) {
    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', `${BADGES.length} 枚狮城徽章收藏墙`);

    const unlockedSet = new Set(unlockedIds);
    const gridHtml = BADGES.map((b) => {
      const owned = unlockedSet.has(b.id);
      return `
        <div class="badge-tile ${owned ? '' : 'is-locked'}">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:1.3rem">${escapeHtml(b.icon)}</span>
            <span class="pill ${owned ? 'pill-emerald' : 'pill-ink'}" style="font-size:0.66rem">${owned ? '已获得' : '未解锁'}</span>
          </div>
          <div style="font-weight:900;font-size:0.86rem">${escapeHtml(b.titleCn)}</div>
          <div style="font-size:0.72rem;color:var(--text-dark-sub)">${escapeHtml(b.descCn)}</div>
          <div style="margin-top:auto;font-size:0.68rem;font-weight:800;color:#B45309">奖励 +${b.rewardCoins} 币</div>
        </div>
      `;
    }).join('');

    this.element.innerHTML = `
      <div class="modal-card is-wide">
        <div class="modal-header">
          <div>
            <span class="pill pill-gold">Campus Achievements</span>
            <h2 class="modal-title" style="margin-top:5px">🏅 狮城转学生 · ${BADGES.length} 枚校园纪念徽章 (${unlockedIds.length}/${BADGES.length})</h2>
          </div>
          <button type="button" class="btn btn-sm" data-bd="close">&times;</button>
        </div>
        <div class="badges-grid">${gridHtml}</div>
        <div class="modal-actions">
          <button type="button" class="btn btn-gold" data-bd="close-btn">关闭</button>
        </div>
      </div>
    `;

    const close = () => {
      this.destroy();
      onClose();
    };
    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);
    this.element.querySelector('[data-bd="close"]')?.addEventListener('click', close);
    this.element.querySelector('[data-bd="close-btn"]')?.addEventListener('click', close);
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) close();
    });
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   6. Backup & Legacy Signal-Breaker Save Import Modal
   ============================================================================ */

export interface BackupModalCallbacks {
  getExportJson: () => string;
  getTransferCode: () => string;
  portableSavePath?: string | null;
  lastSavedAt?: string | null;
  onImportJson: (raw: string) => Promise<ImportMergeSummary>;
  onClose: () => void;
}

export class BackupModal {
  readonly element: HTMLElement;
  private readonly callbacks: BackupModalCallbacks;
  private readonly onKeyBound: (e: KeyboardEvent) => void;
  private statusEl!: HTMLElement;
  private textareaEl!: HTMLTextAreaElement;

  constructor(callbacks: BackupModalCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '备份与导入存档');

    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);
    this.render();
  }

  private render(): void {
    const portableNote = this.callbacks.portableSavePath
      ? `<div class="status-note">便携版自动存档已开启：<strong>${escapeHtml(this.callbacks.portableSavePath)}</strong>${this.callbacks.lastSavedAt ? `（上次保存 ${escapeHtml(this.callbacks.lastSavedAt.slice(0, 19).replace('T', ' '))}）` : ''}。整文件夹拷贝即可跨电脑续玩！</div>`
      : '';

    this.element.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div>
            <span class="pill pill-sky">跨设备同步 &amp; 存档继承</span>
            <h2 class="modal-title" style="margin-top:5px">💾 备份与导入存档</h2>
            <p class="modal-sub">支持电脑/手机间互传 JSON 或 SG4B1 迁移码，且完全兼容导入旧版 Signal-Breaker SG4 存档！</p>
          </div>
          <button type="button" class="btn btn-sm" data-bk="close">&times;</button>
        </div>

        ${portableNote}

        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-gold btn-sm" data-bk="download">下载 .json 存档</button>
          <button type="button" class="btn btn-sm" data-bk="copy">复制 JSON</button>
          <button type="button" class="btn btn-sm" data-bk="copy-code">复制迁移码 SG4B1</button>
          <label class="btn btn-sm" style="margin:0">
            选择 .json 文件导入
            <input type="file" accept=".json,application/json" data-bk="file" style="display:none" />
          </label>
        </div>

        <textarea class="backup-textarea" data-bk="text" spellcheck="false" aria-label="存档 JSON 内容"></textarea>
        <div class="status-note" data-bk="status" style="display:none"></div>

        <div class="modal-actions">
          <button type="button" class="btn" data-bk="close-btn">关闭</button>
          <button type="button" class="btn btn-emerald" data-bk="import">合并导入存档</button>
        </div>
      </div>
    `;

    this.textareaEl = this.element.querySelector('[data-bk="text"]')!;
    this.statusEl = this.element.querySelector('[data-bk="status"]')!;
    this.textareaEl.value = this.callbacks.getExportJson();

    this.element.querySelector('[data-bk="close"]')?.addEventListener('click', () => this.close());
    this.element.querySelector('[data-bk="close-btn"]')?.addEventListener('click', () => this.close());
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });

    this.element.querySelector('[data-bk="download"]')?.addEventListener('click', () => {
      const json = this.callbacks.getExportJson();
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lion-city-transfer-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.showStatus(`已下载 lion-city-transfer-${stamp}.json`, false);
    });

    this.element.querySelector('[data-bk="copy"]')?.addEventListener('click', async () => {
      const json = this.callbacks.getExportJson();
      this.textareaEl.value = json;
      try {
        await navigator.clipboard.writeText(json);
        this.showStatus('已复制存档 JSON 到剪贴板。', false);
      } catch {
        this.textareaEl.select();
        this.showStatus('已全选 JSON，请按 Ctrl+C 复制。', false);
      }
    });

    this.element.querySelector('[data-bk="copy-code"]')?.addEventListener('click', async () => {
      const code = this.callbacks.getTransferCode();
      this.textareaEl.value = code;
      try {
        await navigator.clipboard.writeText(code);
        this.showStatus('已复制 SG4B1 迁移码，可在手机或电脑端粘贴合并。', false);
      } catch {
        this.textareaEl.select();
        this.showStatus('已全选迁移码，请按 Ctrl+C 复制。', false);
      }
    });

    const fileInput = this.element.querySelector<HTMLInputElement>('[data-bk="file"]');
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        this.textareaEl.value = text;
        await this.performImport(text);
      } catch (err) {
        this.showStatus(`读取文件失败：${String(err)}`, true);
      }
    });

    this.element.querySelector('[data-bk="import"]')?.addEventListener('click', async () => {
      await this.performImport(this.textareaEl.value);
    });
  }

  private async performImport(raw: string): Promise<void> {
    if (!raw.trim()) {
      this.showStatus('请先粘贴有效的存档 JSON 或 SG4B1 迁移码。', true);
      return;
    }
    try {
      const res = await this.callbacks.onImportJson(raw);
      const legacyNote = res.importedLegacySignalBreaker
        ? '（已无缝继承旧版 Signal-Breaker 全部 FSRS 词汇进度！）'
        : '';
      this.showStatus(
        `合并成功：新增 ${res.cardsAdded} 词，更新 ${res.cardsMerged} 词，新增 ${res.sessionsAdded} 次记录。${legacyNote}`,
        false
      );
    } catch (err) {
      this.showStatus(`导入失败：${err instanceof Error ? err.message : String(err)}`, true);
    }
  }

  private showStatus(msg: string, isError: boolean): void {
    this.statusEl.style.display = 'block';
    this.statusEl.textContent = msg;
    this.statusEl.classList.toggle('is-error', isError);
  }

  private close(): void {
    this.destroy();
    this.callbacks.onClose();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}

/* ============================================================================
   7. 42-Item Adaptive Placement Diagnostic View (Guided by Ms Tan, Untimed)
   ============================================================================ */

export interface DiagnosticScreenCallbacks {
  onSelectChoice: (choiceId: string, selectedAtMs: number) => void;
  onPlayWordText: (word: string) => void;
  onCancel: () => void;
}

export class DiagnosticScreenView {
  readonly element: HTMLElement;
  private readonly callbacks: DiagnosticScreenCallbacks;
  private item: DiagnosticItem | null = null;
  private meaningChoices: PromptChoice[] = [];
  private unknownChoice: PromptChoice | null = null;
  private pendingChoiceId: string | null = null;
  private pendingSelectedAtMs = 0;

  constructor(callbacks: DiagnosticScreenCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'vn-theater';
  }

  showItem(item: DiagnosticItem, choices: PromptChoice[], idx: number, total: number): void {
    this.item = item;
    this.pendingChoiceId = null;
    this.pendingSelectedAtMs = 0;

    this.unknownChoice = choices.find((c) => c.id === '__unknown__') ?? null;
    this.meaningChoices = choices.filter((c) => c.id !== '__unknown__').slice(0, 4);

    const pct = Math.round((idx / Math.max(1, total)) * 100);
    const choicesHtml = this.meaningChoices
      .map(
        (opt, i) => `
          <button type="button" class="choice-btn" data-diag-opt="${i}" data-choice-id="${escapeHtml(opt.id)}">
            <span class="choice-key">${i + 1}</span>
            <span class="choice-content">
              <span class="choice-primary">${escapeHtml(opt.label)}</span>
              ${opt.subLabel ? `<span class="choice-secondary">${escapeHtml(opt.subLabel)}</span>` : ''}
            </span>
          </button>
        `
      )
      .join('');

    this.element.innerHTML = `
      <section class="vn-stage">
        <div class="vn-scene-layer">${renderSceneSvg('campus')}</div>
        <div class="vn-scene-vignette" aria-hidden="true"></div>

        <header class="vn-hud-wrap">
          <div class="vn-hud-bar">
            <div class="vn-hud-left">
              <span class="act-badge is-investigation">入学分班摸底</span>
              <div class="cred-bar-wrap">
                <div class="cred-bar-meta">
                  <span>陈老师 42 题定级评估</span>
                  <span class="mono">${idx + 1} / ${total}</span>
                </div>
                <div class="cred-bar-track">
                  <div class="cred-bar-fill is-investigation" style="width:${pct}%"></div>
                </div>
              </div>
            </div>
            <div class="vn-hud-right">
              <button type="button" class="hud-pill-btn" data-diag="cancel">返回校园 (Esc)</button>
            </div>
          </div>
        </header>

        <div class="vn-actors-layer is-solo">
          <div class="vn-actor-slot is-speaking">
            ${renderCharacterSvg('mstan', 'serious', { uid: 'diag_mstan' })}
          </div>
        </div>
      </section>

      <section class="vn-deck-shell">
        <div class="vn-deck-inner">
          <div class="duel-meta-row">
            <div class="duel-tags">
              <span class="pill pill-dark-cyan">选择精准词义，不认识或疑似假词请按 0</span>
            </div>
            <div class="duel-tools">
              <button type="button" class="btn btn-sm btn-ghost-dark" data-diag="audio">🔊 UK (R)</button>
              <span class="pill pill-dark-emerald calm-pace-pill">无倒计时</span>
            </div>
          </div>

          <div class="duel-headword-row">
            <h2 class="duel-headword">${escapeHtml(item.headword)}</h2>
            <span class="duel-ipa">${escapeHtml(item.uk_ipa)}</span>
            <span class="pill pill-dark-gold">${escapeHtml(item.pos)}</span>
          </div>

          <div class="choice-grid">${choicesHtml}</div>

          <button type="button" class="btn btn-dark btn-lg" style="width:100%" data-diag="unknown">
            <span class="kbd">0</span> 不认识 / 不是真实英文词 (Not a real word)
          </button>

          <div data-diag="next-slot"></div>
        </div>
      </section>
    `;

    this.element.querySelector('[data-diag="cancel"]')?.addEventListener('click', () => {
      this.callbacks.onCancel();
    });
    this.element.querySelector('[data-diag="audio"]')?.addEventListener('click', () => {
      this.callbacks.onPlayWordText(item.headword);
    });
    this.element.querySelector('[data-diag="unknown"]')?.addEventListener('click', (e) => {
      this.selectOption(
        this.unknownChoice?.id ?? '__unknown__',
        e.currentTarget as HTMLButtonElement
      );
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-diag-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.choiceId;
        if (cid) this.selectOption(cid, btn);
      });
    });
  }

  handleKey(e: KeyboardEvent): boolean {
    if (!this.item) return false;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.callbacks.onCancel();
      return true;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.callbacks.onPlayWordText(this.item.headword);
      return true;
    }
    if (this.pendingChoiceId !== null) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.commitNext();
        return true;
      }
      return false;
    }
    if (e.key === '0') {
      e.preventDefault();
      const btn = this.element.querySelector<HTMLButtonElement>('[data-diag="unknown"]');
      this.selectOption(this.unknownChoice?.id ?? '__unknown__', btn ?? undefined);
      return true;
    }
    if (e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1;
      const opt = this.meaningChoices[idx];
      if (opt) {
        e.preventDefault();
        const btn = this.element.querySelector<HTMLButtonElement>(`[data-diag-opt="${idx}"]`);
        this.selectOption(opt.id, btn ?? undefined);
        return true;
      }
    }
    return false;
  }

  private selectOption(choiceId: string, selectedBtn?: HTMLButtonElement): void {
    if (!this.item || this.pendingChoiceId !== null) return;
    this.pendingChoiceId = choiceId;
    this.pendingSelectedAtMs = performance.now();

    this.element.querySelectorAll<HTMLButtonElement>('[data-diag-opt], [data-diag="unknown"]').forEach((b) => {
      b.disabled = true;
      if (b === selectedBtn) {
        b.style.borderColor = 'var(--gold-bright)';
        b.style.background = 'rgba(251, 191, 36, 0.22)';
      } else {
        b.classList.add('is-dimmed');
      }
    });

    const nextSlot = this.element.querySelector<HTMLElement>('[data-diag="next-slot"]');
    if (nextSlot) {
      nextSlot.innerHTML = `
        <div class="feedback-actions" style="margin-top:4px">
          <button type="button" class="btn btn-dark feedback-audio-btn" data-diag="review-audio">
            🔊 重听英音 (R)
          </button>
          <button type="button" class="btn btn-hero duel-next-btn" data-diag="next-btn">
            下一题 · 继续 &rarr; <span class="kbd desktop-only-kbd">Enter</span>
          </button>
        </div>
      `;
      nextSlot.querySelector('[data-diag="review-audio"]')?.addEventListener('click', () => {
        if (this.item) this.callbacks.onPlayWordText(this.item.headword);
      });
      const nextBtn = nextSlot.querySelector<HTMLButtonElement>('[data-diag="next-btn"]');
      nextBtn?.addEventListener('click', () => this.commitNext());
      if (nextBtn) {
        window.requestAnimationFrame(() => {
          nextBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
    }
  }

  private commitNext(): void {
    if (this.pendingChoiceId === null) return;
    const cid = this.pendingChoiceId;
    const ts = this.pendingSelectedAtMs;
    this.pendingChoiceId = null;
    this.callbacks.onSelectChoice(cid, ts);
  }

  destroy(): void {
    this.element.remove();
  }
}

export class DiagnosticReportModal {
  readonly element: HTMLElement;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    result: DiagnosticResult,
    callbacks: { onStartCase: () => void; onReturnHub: () => void }
  ) {
    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');

    const bandsHtml = ([1, 2, 3, 4] as const)
      .map((b) => {
        const s = result.bandScores[b];
        return `
          <div class="summary-tile">
            <div class="summary-val">${Math.round(s.accuracy * 100)}%</div>
            <div class="summary-lbl">Band ${b} (${s.correct}/${s.total}) ${s.skipped ? '· 跳过' : ''}</div>
          </div>
        `;
      })
      .join('');

    this.element.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div>
            <span class="pill pill-emerald">定级完成 · Placement Ready</span>
            <h2 class="modal-title" style="margin-top:6px">推荐路线：Track ${escapeHtml(result.track)} &middot; 预估 ${escapeHtml(result.estimatedCefr)}</h2>
            <p class="modal-sub">${escapeHtml(result.summaryText)}</p>
          </div>
        </div>
        <div class="summary-grid">${bandsHtml}</div>
        <div class="modal-actions">
          <button type="button" class="btn" data-dr="hub">查看校园主页</button>
          <button type="button" class="btn btn-hero" data-dr="start">立即开始校园案件 &raquo;</button>
        </div>
      </div>
    `;

    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.destroy();
        callbacks.onReturnHub();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.destroy();
        callbacks.onStartCase();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);

    this.element.querySelector('[data-dr="hub"]')?.addEventListener('click', () => {
      this.destroy();
      callbacks.onReturnHub();
    });
    this.element.querySelector('[data-dr="start"]')?.addEventListener('click', () => {
      this.destroy();
      callbacks.onStartCase();
    });
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}


export function getBgmPresetShortLabel(preset: BgmPresetId): string {
  const meta = BGM_PRESETS.find((p) => p.id === preset);
  if (!meta || preset === 'off') return '🎵 轻音乐关';
  return `🎵 ${meta.shortLabelCn}`;
}

export function getBgmPresetCompactHudLabel(preset: BgmPresetId): string {
  const meta = BGM_PRESETS.find((p) => p.id === preset);
  if (!meta || preset === 'off') return '🎵 关';
  return `🎵 ${meta.icon}`;
}

export class BgmPresetModal {
  readonly element: HTMLElement;
  private activePreset: BgmPresetId;
  private readonly callbacks: {
    onSelectPreset: (preset: BgmPresetId) => void;
    onClose: () => void;
  };
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    currentPreset: BgmPresetId,
    callbacks: {
      onSelectPreset: (preset: BgmPresetId) => void;
      onClose: () => void;
    }
  ) {
    this.activePreset = currentPreset;
    this.callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '助学轻音乐曲库切换');

    this.render();

    this.onKeyBound = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.onKeyBound);

    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });
  }

  private render(): void {
    const musicTracks = BGM_PRESETS.filter((p) => p.id !== 'off');
    const offPreset = BGM_PRESETS.find((p) => p.id === 'off')!;

    const renderRow = (p: (typeof BGM_PRESETS)[number], extraCls = ''): string => {
      const isActive = p.id === this.activePreset;
      return `
        <button
          type="button"
          class="bgm-preset-row ${isActive ? 'is-active' : ''} ${extraCls}"
          data-bgm-preset="${p.id}"
          aria-pressed="${isActive}"
        >
          <span class="bgm-preset-icon" aria-hidden="true">${p.icon}</span>
          <span class="bgm-preset-text">
            <strong>${escapeHtml(p.labelCn)}</strong>
            <span class="bgm-preset-sub">${escapeHtml(p.labelEn)} &middot; ${escapeHtml(p.descCn)}</span>
          </span>
          <span class="bgm-preset-status">${isActive ? (p.id === 'off' ? '已关闭 ✓' : '播放中 ✓') : p.id === 'off' ? '关闭' : '试听'}</span>
        </button>
      `;
    };

    const tracksHtml = musicTracks.map((p) => renderRow(p)).join('');
    const offHtml = renderRow(offPreset, 'is-off-row');

    this.element.innerHTML = `
      <div class="modal-card bgm-picker-card" data-bgm-picker="panel">
        <div class="modal-header">
          <div>
            <span class="pill pill-sky">🎧 6 首全新助学轻音乐</span>
            <h2 class="modal-title" style="margin-top:5px">选择学习背景轻音乐</h2>
            <p class="modal-sub">6 首全新纯音乐已按 -22 dB 柔和调校；播放英式单词读音时自动轻柔闪避，专注不干扰听力。</p>
          </div>
          <button type="button" class="btn btn-sm" data-bgm-picker="close" aria-label="关闭轻音乐面板">✕</button>
        </div>
        <div class="bgm-preset-grid" role="group" aria-label="轻音乐曲目列表">
          ${tracksHtml}
        </div>
        <div class="bgm-preset-off-wrap">
          ${offHtml}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-hero" data-bgm-picker="done" style="min-height:46px;width:100%">
            ✓ 完成
          </button>
        </div>
      </div>
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-bgm-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.bgmPreset as BgmPresetId | undefined;
        if (!id) return;
        this.activePreset = id;
        this.callbacks.onSelectPreset(id);
        this.render();
      });
    });

    this.element.querySelector('[data-bgm-picker="close"]')?.addEventListener('click', () => this.close());
    this.element.querySelector('[data-bgm-picker="done"]')?.addEventListener('click', () => this.close());
  }

  private close(): void {
    this.destroy();
    this.callbacks.onClose();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyBound);
    this.element.remove();
  }
}
