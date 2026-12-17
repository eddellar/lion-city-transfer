import { renderCharacterSvg } from '../art/characters-svg';
import { renderSceneSvg } from '../art/scenes-svg';
import {
  BGM_PRESETS,
  type BackdropId,
  type CharacterId,
  type DuelQuip,
  type EmotionId,
  type EpisodeHudSnapshot,
  type SuspicionHudItem,
} from '../types';
import { getBgmPresetCompactHudLabel } from './overlays';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSuspicionTimer(item: SuspicionHudItem): string {
  if (item.step === 3) return '终极清算';
  if (item.isDue) return '即将复核';
  if (item.readyInSec > 0) {
    if (item.readyInSec >= 60) {
      const m = Math.floor(item.readyInSec / 60);
      const s = item.readyInSec % 60;
      return `${m}m${s > 0 ? `${s}s` : ''}`;
    }
    return `+${item.readyInSec}s`;
  }
  return item.step === 1 ? '+30s' : '+2m';
}

export function createSandboxPill(onOpenBackup: () => void): HTMLElement {
  const pill = document.createElement('div');
  pill.className = 'sandbox-pill';
  pill.setAttribute('role', 'status');
  pill.innerHTML = `
    <span>沙盒预览模式（暂未落盘）&mdash; 请导出存档或双击 <strong>Start-LionCityTransfer.bat</strong> 自动保存到便携文件夹</span>
    <button type="button" class="sandbox-pill-action" data-action="sandbox-export">导出存档</button>
  `;
  pill.querySelector('[data-action="sandbox-export"]')?.addEventListener('click', onOpenBackup);
  return pill;
}

export interface VnStageCallbacks {
  onToggleCnHints: () => void;
  onToggleStageCollapse: () => void;
  onToggleBgm: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export interface ActorPresentation {
  speakingSide: 'left' | 'right' | 'none';
  partnerEmotion?: EmotionId;
  rivalEmotion?: EmotionId;
  talking?: boolean;
  showRival?: boolean;
}

/**
 * Upper Visual Novel & Ace Attorney Courtroom Stage:
 * Renders animated Singapore backdrop, left/right anime portraits, Rival Credibility HP bar,
 * Suspicion Clues tray, and reactive quip bubbles + screen-shake.
 */
export class VnStageView {
  readonly element: HTMLElement;
  private readonly callbacks: VnStageCallbacks;

  private sceneLayerEl!: HTMLElement;
  private actBadgeEl!: HTMLElement;
  private credTitleEl!: HTMLElement;
  private credMetaEl!: HTMLElement;
  private credFillEl!: HTMLElement;
  private skillPillEl!: HTMLElement;
  private comboBadgeEl!: HTMLElement;
  private cnBtnEl!: HTMLButtonElement;
  private stageToggleBtnEl!: HTMLButtonElement;
  private stageDividerTabEl!: HTMLButtonElement;
  private bgmBtnEl!: HTMLButtonElement;
  private muteBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;
  private suspicionTrayEl!: HTMLElement;
  private suspicionLabelEl!: HTMLElement;
  private suspicionChipsEl!: HTMLElement;
  private actorsLayerEl!: HTMLElement;
  private leftSlotEl!: HTMLElement;
  private rightSlotEl!: HTMLElement;

  private isCollapsed = false;
  private currentBackdrop: BackdropId | null = null;
  private currentPartner: CharacterId | null = null;
  private currentRival: CharacterId | null = null;
  private lastLeftKey = '';
  private lastRightKey = '';
  private quipTimer: number | null = null;
  private shakeTimer: number | null = null;

  constructor(callbacks: VnStageCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('section');
    this.element.className = 'vn-stage';
    this.element.setAttribute('aria-label', '校园侦探舞台');
    this.buildDom();
  }

  private buildDom(): void {
    this.element.innerHTML = `
      <div class="vn-scene-layer" data-stage="scene"></div>
      <div class="vn-scene-vignette" aria-hidden="true"></div>

      <header class="vn-hud-wrap">
        <div class="vn-hud-bar">
          <div class="vn-hud-left">
            <span class="act-badge" data-stage="act">幕一 · 现场搜证</span>
            <div class="cred-bar-wrap">
              <div class="cred-bar-meta">
                <span data-stage="cred-title">证物收集进度</span>
                <span class="mono" data-stage="cred-meta">0 / 11</span>
              </div>
              <div class="cred-bar-track">
                <div class="cred-bar-fill" data-stage="cred-fill" style="width: 100%"></div>
              </div>
            </div>
          </div>

          <div class="vn-hud-right">
            <span class="skill-mini-pill" data-stage="skill" style="display:none"></span>
            <span class="combo-badge" data-stage="combo" title="连击倍数与得分">x1 · 0</span>
            <button type="button" class="hud-pill-btn" data-hud="cn-hints" aria-pressed="true" title="切换阶段二中文提示">
              CN: ON
            </button>
            <button type="button" class="hud-pill-btn stage-collapse-btn" data-hud="toggle-stage" aria-pressed="false" aria-expanded="true" title="折叠场景背景与人物立绘，一屏显示更多文字 (V)">
              <span class="stage-collapse-icon" aria-hidden="true">▲</span><span class="stage-collapse-text">折叠<span class="stage-collapse-ext">画面</span></span>
            </button>
            <button type="button" class="hud-pill-btn" data-hud="bgm" aria-pressed="true" title="开关背景音乐">
              ♪
            </button>
            <button type="button" class="hud-pill-btn" data-hud="mute" aria-pressed="false" title="开关语音与音效 (M)">
              🔊
            </button>
            <button type="button" class="hud-pill-btn" data-hud="pause" title="暂停 (Esc)">
              ⏸
            </button>
          </div>
        </div>

        <div class="suspicion-tray" data-stage="suspicion-tray" role="region" aria-label="迷雾疑点复核栏">
          <span class="suspicion-label" data-stage="suspicion-label">🔍 迷雾疑点 (0)</span>
          <div class="suspicion-chips" data-stage="suspicion-chips">
            <span class="suspicion-empty">暂无疑点 &mdash; 答错词汇将在此暂存并在 +30s / +2m / 终极反驳复核</span>
          </div>
        </div>
      </header>

      <div class="vn-actors-layer" data-stage="actors">
        <div class="vn-actor-slot" data-stage="left-actor"></div>
        <div class="vn-actor-slot" data-stage="right-actor"></div>
      </div>

      <button type="button" class="stage-divider-tab" data-hud="toggle-stage-tab" aria-pressed="false" aria-expanded="true" title="折叠场景背景与人物立绘，一屏显示更多文字 (V)">
        <span class="stage-divider-tab-icon" aria-hidden="true">▲</span>
        <span class="stage-divider-tab-text">折叠人物画面</span>
      </button>
    `;

    this.sceneLayerEl = this.element.querySelector('[data-stage="scene"]')!;
    this.actBadgeEl = this.element.querySelector('[data-stage="act"]')!;
    this.credTitleEl = this.element.querySelector('[data-stage="cred-title"]')!;
    this.credMetaEl = this.element.querySelector('[data-stage="cred-meta"]')!;
    this.credFillEl = this.element.querySelector('[data-stage="cred-fill"]')!;
    this.skillPillEl = this.element.querySelector('[data-stage="skill"]')!;
    this.comboBadgeEl = this.element.querySelector('[data-stage="combo"]')!;
    this.cnBtnEl = this.element.querySelector('[data-hud="cn-hints"]')!;
    this.stageToggleBtnEl = this.element.querySelector('[data-hud="toggle-stage"]')!;
    this.stageDividerTabEl = this.element.querySelector('[data-hud="toggle-stage-tab"]')!;
    this.bgmBtnEl = this.element.querySelector('[data-hud="bgm"]')!;
    this.muteBtnEl = this.element.querySelector('[data-hud="mute"]')!;
    this.pauseBtnEl = this.element.querySelector('[data-hud="pause"]')!;
    this.suspicionTrayEl = this.element.querySelector('[data-stage="suspicion-tray"]')!;
    this.suspicionLabelEl = this.element.querySelector('[data-stage="suspicion-label"]')!;
    this.suspicionChipsEl = this.element.querySelector('[data-stage="suspicion-chips"]')!;
    this.actorsLayerEl = this.element.querySelector('[data-stage="actors"]')!;
    this.leftSlotEl = this.element.querySelector('[data-stage="left-actor"]')!;
    this.rightSlotEl = this.element.querySelector('[data-stage="right-actor"]')!;

    this.cnBtnEl.addEventListener('click', () => this.callbacks.onToggleCnHints());
    this.stageToggleBtnEl.addEventListener('click', () => this.callbacks.onToggleStageCollapse());
    this.stageDividerTabEl.addEventListener('click', () => this.callbacks.onToggleStageCollapse());
    this.bgmBtnEl.addEventListener('click', () => this.callbacks.onToggleBgm());
    this.muteBtnEl.addEventListener('click', () => this.callbacks.onToggleMute());
    this.pauseBtnEl.addEventListener('click', () => this.callbacks.onPause());
  }

  updateHud(snapshot: EpisodeHudSnapshot, actorPres?: ActorPresentation): void {
    // 1. Backdrop SVG (swap only on change)
    if (this.currentBackdrop !== snapshot.backdrop) {
      this.currentBackdrop = snapshot.backdrop;
      this.sceneLayerEl.innerHTML = renderSceneSvg(snapshot.backdrop);
    }

    // 2. Act pill & Credibility HP / Evidence Progress
    const isInvestigation =
      snapshot.phase === 'dialogue_intro' || snapshot.phase === 'investigation_scan';
    const isBoss =
      snapshot.phase === 'dialogue_boss' ||
      snapshot.phase === 'boss_redemption' ||
      snapshot.phase === 'boss_rebuttal';

    this.actBadgeEl.textContent = snapshot.actLabelCn || `幕 ${snapshot.actNumber}`;
    this.actBadgeEl.classList.toggle('is-investigation', isInvestigation);
    this.actBadgeEl.classList.toggle('is-boss', isBoss);

    if (isInvestigation) {
      const total = Math.max(1, snapshot.actPromptTotal);
      const idx = Math.min(total, snapshot.actPromptIndex);
      const pct = Math.round((idx / total) * 100);
      this.credTitleEl.textContent = '搜证进度';
      this.credMetaEl.textContent = `${idx} / ${total}`;
      this.credFillEl.style.width = `${pct}%`;
      this.credFillEl.classList.add('is-investigation');
    } else {
      const maxHp = Math.max(1, snapshot.rivalMaxHp);
      const pct = Math.max(0, Math.min(100, (snapshot.rivalHp / maxHp) * 100));
      this.credTitleEl.textContent =
        snapshot.phase === 'boss_redemption' ? '迷雾疑点清算' : '对手公信力 HP';
      this.credMetaEl.textContent =
        snapshot.phase === 'boss_redemption'
          ? `剩 ${snapshot.suspicions.length} 条`
          : `${Math.ceil(snapshot.rivalHp)} / ${maxHp}`;
      this.credFillEl.style.width = `${pct}%`;
      this.credFillEl.classList.remove('is-investigation');
    }

    // 3. Active Partner Skill, Combo, CN Hints, BGM, Mute
    if (snapshot.activeSkill) {
      this.skillPillEl.style.display = 'inline-flex';
      const chargeSuffix =
        snapshot.activeSkill.remainingCharges > 0 && snapshot.activeSkill.remainingCharges < 50
          ? ` (${snapshot.activeSkill.remainingCharges})`
          : '';
      this.skillPillEl.textContent = `${snapshot.activeSkill.nameCn}${chargeSuffix}`;
    } else {
      this.skillPillEl.style.display = 'none';
    }

    const mult = Math.min(8, Math.max(1, snapshot.combo));
    this.comboBadgeEl.textContent = `x${mult} · ${snapshot.score.toLocaleString()}`;
    this.comboBadgeEl.classList.toggle('is-hot', snapshot.combo >= 3);

    const cnOn = Boolean(snapshot.showCnGlossInStage2);
    this.cnBtnEl.textContent = cnOn ? 'CN Hints: ON' : 'CN Hints: OFF';
    this.cnBtnEl.classList.toggle('is-on', cnOn);
    this.cnBtnEl.setAttribute('aria-pressed', cnOn ? 'true' : 'false');

    const presetMeta = BGM_PRESETS.find((p) => p.id === snapshot.bgmPreset);
    const bgmOff = snapshot.bgmPreset === 'off' || snapshot.bgmMuted;
    this.bgmBtnEl.textContent = getBgmPresetCompactHudLabel(snapshot.bgmPreset);
    this.bgmBtnEl.classList.toggle('is-muted', bgmOff);
    this.bgmBtnEl.classList.toggle('is-on', !bgmOff);
    this.bgmBtnEl.setAttribute('aria-pressed', bgmOff ? 'false' : 'true');
    this.bgmBtnEl.title = `轻音乐：${presetMeta?.labelCn ?? '晨光木钢琴'}（点击切换 6 首轻音乐或关闭）`;

    this.muteBtnEl.textContent = snapshot.muted ? '🔇' : '🔊';
    this.muteBtnEl.classList.toggle('is-muted', snapshot.muted);
    this.muteBtnEl.setAttribute('aria-pressed', snapshot.muted ? 'true' : 'false');
    this.muteBtnEl.title = `${snapshot.muted ? '取消静音' : '静音'} (M) · ${
      snapshot.audioMode === 'mp3-sprites'
        ? `离线 UK MP3 (${snapshot.mappedClipCount})`
        : 'Web Speech (en-GB)'
    }`;

    // 3b. Collapsible Stage State
    const collapsed = Boolean(snapshot.stageCollapsed);
    if (collapsed && !this.isCollapsed) {
      this.clearQuips();
    }
    this.isCollapsed = collapsed;
    this.element.classList.toggle('is-collapsed', collapsed);
    this.element.parentElement?.classList.toggle('is-stage-collapsed', collapsed);
    const iconEl = this.stageToggleBtnEl.querySelector('.stage-collapse-icon');
    if (iconEl) iconEl.textContent = collapsed ? '▼' : '▲';
    const textEl = this.stageToggleBtnEl.querySelector('.stage-collapse-text');
    if (textEl) {
      textEl.innerHTML = collapsed
        ? '展开<span class="stage-collapse-ext">画面</span>'
        : '折叠<span class="stage-collapse-ext">画面</span>';
    }
    this.stageToggleBtnEl.classList.toggle('is-on', collapsed);
    this.stageToggleBtnEl.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
    this.stageToggleBtnEl.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    this.stageToggleBtnEl.title = collapsed
      ? '展开场景背景与人物立绘 (V)'
      : '折叠场景背景与人物立绘，一屏显示更多文字 (V)';

    const tabIconEl = this.stageDividerTabEl.querySelector('.stage-divider-tab-icon');
    if (tabIconEl) tabIconEl.textContent = collapsed ? '▼' : '▲';
    const tabTextEl = this.stageDividerTabEl.querySelector('.stage-divider-tab-text');
    if (tabTextEl) tabTextEl.textContent = collapsed ? '展开人物画面' : '折叠人物画面';
    this.stageDividerTabEl.classList.toggle('is-collapsed', collapsed);
    this.stageDividerTabEl.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
    this.stageDividerTabEl.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    this.stageDividerTabEl.title = collapsed
      ? '展开场景背景与人物立绘 (V)'
      : '折叠场景背景与人物立绘，一屏显示更多文字 (V)';

    // 4. Suspicion Clues Tray
    const list = snapshot.suspicions;
    this.suspicionTrayEl.classList.toggle('has-clues', list.length > 0);
    this.suspicionLabelEl.textContent = `🔍 迷雾疑点 (${list.length})`;
    if (list.length === 0) {
      this.suspicionChipsEl.innerHTML = `<span class="suspicion-empty">暂无疑点 &mdash; 答错词汇将在此暂存并于 +30s / +2m / 终极反驳复核</span>`;
    } else {
      this.suspicionChipsEl.innerHTML = list
        .map(
          (item) =>
            `<span class="clue-chip${item.isDue ? ' is-due' : ''}" data-clue-id="${escapeHtml(item.wordId)}"><span data-remediation-mask="word">${escapeHtml(item.headword)}</span> <span class="mono" style="opacity:0.85">${escapeHtml(formatSuspicionTimer(item))}</span></span>`
        )
        .join('');
    }

    // 5. Anime Character Portraits
    this.syncActors(snapshot, actorPres);
  }

  private syncActors(snapshot: EpisodeHudSnapshot, pres?: ActorPresentation): void {
    const partner = snapshot.partner;
    const rival = snapshot.rival;
    const sameActor = partner === rival;
    const showRival =
      !sameActor &&
      (pres?.showRival !== undefined
        ? pres.showRival
        : snapshot.phase !== 'investigation_scan');

    this.actorsLayerEl.classList.toggle('is-solo', !showRival);

    const pEmotion = pres?.partnerEmotion ?? snapshot.partnerEmotion;
    const rEmotion = pres?.rivalEmotion ?? snapshot.rivalEmotion;
    const speakSide = pres?.speakingSide ?? 'none';
    const talking = Boolean(pres?.talking);

    const leftChangedChar = this.currentPartner !== partner;
    this.currentPartner = partner;
    const leftKey = `${partner}|${pEmotion}|${speakSide === 'left' && talking}`;
    if (leftKey !== this.lastLeftKey) {
      this.lastLeftKey = leftKey;
      const bubble = this.leftSlotEl.querySelector('.vn-quip-bubble');
      this.leftSlotEl.innerHTML = renderCharacterSvg(partner, pEmotion, {
        talking: speakSide === 'left' && talking,
        flip: false,
        uid: 'stage_left',
      });
      if (bubble) this.leftSlotEl.appendChild(bubble);
      if (leftChangedChar) {
        this.leftSlotEl.classList.remove('is-enter-left');
        void this.leftSlotEl.offsetWidth;
        this.leftSlotEl.classList.add('is-enter-left');
      }
    }

    this.leftSlotEl.classList.toggle('is-speaking', speakSide === 'left');
    this.leftSlotEl.classList.toggle('is-listening', showRival && speakSide === 'right');

    if (showRival) {
      this.rightSlotEl.style.display = 'flex';
      const rightChangedChar = this.currentRival !== rival;
      this.currentRival = rival;
      const rightKey = `${rival}|${rEmotion}|${speakSide === 'right' && talking}`;
      if (rightKey !== this.lastRightKey) {
        this.lastRightKey = rightKey;
        const bubble = this.rightSlotEl.querySelector('.vn-quip-bubble');
        this.rightSlotEl.innerHTML = renderCharacterSvg(rival, rEmotion, {
          talking: speakSide === 'right' && talking,
          flip: true,
          uid: 'stage_right',
        });
        if (bubble) this.rightSlotEl.appendChild(bubble);
        if (rightChangedChar) {
          this.rightSlotEl.classList.remove('is-enter-right');
          void this.rightSlotEl.offsetWidth;
          this.rightSlotEl.classList.add('is-enter-right');
        }
      }
      this.rightSlotEl.classList.toggle('is-speaking', speakSide === 'right');
      this.rightSlotEl.classList.toggle('is-listening', speakSide === 'left');
    } else {
      this.rightSlotEl.style.display = 'none';
      this.lastRightKey = '';
    }
  }

  triggerStageShake(): void {
    if (this.isCollapsed) return;
    this.element.classList.remove('is-shake');
    void this.element.offsetWidth;
    this.element.classList.add('is-shake');
    if (this.shakeTimer !== null) window.clearTimeout(this.shakeTimer);
    this.shakeTimer = window.setTimeout(() => {
      this.element.classList.remove('is-shake');
      this.shakeTimer = null;
    }, 260);
  }

  triggerRivalRecoil(quip?: DuelQuip): void {
    const target = this.rightSlotEl.style.display !== 'none' ? this.rightSlotEl : this.leftSlotEl;
    target.classList.remove('is-recoil');
    void target.offsetWidth;
    target.classList.add('is-recoil');
    window.setTimeout(() => target.classList.remove('is-recoil'), 340);
    if (quip) this.showQuip(target === this.rightSlotEl ? 'right' : 'left', quip);
  }

  triggerPartnerCheer(quip?: DuelQuip): void {
    this.leftSlotEl.classList.remove('is-cheer');
    void this.leftSlotEl.offsetWidth;
    this.leftSlotEl.classList.add('is-cheer');
    window.setTimeout(() => this.leftSlotEl.classList.remove('is-cheer'), 300);
    if (quip) this.showQuip('left', quip);
  }

  showQuip(side: 'left' | 'right', quip: DuelQuip): void {
    if (this.isCollapsed) return;
    this.clearQuips();
    const slot =
      side === 'right' && this.rightSlotEl.style.display !== 'none'
        ? this.rightSlotEl
        : this.leftSlotEl;
    const bubble = document.createElement('div');
    bubble.className = 'vn-quip-bubble';
    bubble.innerHTML = `
      <div class="vn-quip-cn">${escapeHtml(quip.cn)}</div>
      <div class="vn-quip-en">${escapeHtml(quip.en)}</div>
    `;
    slot.appendChild(bubble);

    if (this.quipTimer !== null) window.clearTimeout(this.quipTimer);
    this.quipTimer = window.setTimeout(() => {
      this.clearQuips();
      this.quipTimer = null;
    }, 1500);
  }

  clearQuips(): void {
    this.leftSlotEl.querySelectorAll('.vn-quip-bubble').forEach((n) => n.remove());
    this.rightSlotEl.querySelectorAll('.vn-quip-bubble').forEach((n) => n.remove());
  }

  getSuspicionTargetPoint(): { x: number; y: number } | null {
    const rect = this.suspicionTrayEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: rect.left + Math.min(rect.width * 0.4, 180),
      y: rect.top + rect.height * 0.5,
    };
  }

  destroy(): void {
    if (this.quipTimer !== null) window.clearTimeout(this.quipTimer);
    if (this.shakeTimer !== null) window.clearTimeout(this.shakeTimer);
    this.element.remove();
  }
}
