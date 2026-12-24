/**
 * Interactive 640x360 Singapore Nanyang Isometric Pixel Campus Detective Map
 * for 《狮城转学生：校园大侦探》 (Lion City Transfer Student).
 *
 * Strictly zero-intrusion UI layer for the Campus Hub:
 * - Never touches AVG portraits/courtroom, ts-fsrs, audio/BGM, or PersistedState/Signal-Breaker saves.
 * - Supports `?ui=classic` / `?ui=pixel` URL override + safe try/catch localStorage preference (`lct_hub_ui_mode`)
 *   so opaque-sandbox iframes emit zero console/SecurityError errors.
 * - Preserves exact `scripts/qa-playtest.mjs` contract: pixel map pins use `data-pixel-case` while the
 *   bottom quick capsule strip owns the canonical 10 `[data-hub-case="case-01"]..[data-hub-case="case-10"]` buttons.
 */

import { CHARACTERS } from '../story/characters';
import type { CaseProgressView, HubMetrics } from '../types';
import type { CaseEpisodeScript } from '../story/cases';

export type HubUiMode = 'pixel' | 'classic';

const UI_MODE_STORAGE_KEY = 'lct_hub_ui_mode';
const PIXEL_MAP_ASSET = './assets/pixel/campus_map_v1.webp';
const DETECTIVE_SPRITE_ASSET = './assets/pixel/detective_v1.webp';
const WALK_DURATION_MS = 240;

// In-memory state preserved across Hub full-innerHTML re-renders (never persisted into game save!)
let sessionExplicitMode: HubUiMode | null = null;
let urlOverrideConsumed = false;
let lastKnownDetectivePos: { x: number; y: number; facing: 'se' | 'sw' } | null = null;
let lastViewportScrollLeft: number | null = null;
let lastFocusedCaseId: string | null = null;
let activeWalkRaf: number | null = null;
let walkGeneration = 0;

/** Cancel any in-flight pixel detective walk rAF so stale callbacks can never fire after view changes. */
export function cancelPendingDetectiveWalk(): void {
  walkGeneration += 1;
  if (activeWalkRaf !== null) {
    window.cancelAnimationFrame(activeWalkRaf);
    activeWalkRaf = null;
  }
}

function readStoredUiMode(): HubUiMode | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (raw === 'classic' || raw === 'pixel') return raw;
  } catch {
    // Opaque sandbox iframe / blocked storage — fall back silently
  }
  return null;
}

function writeStoredUiMode(mode: HubUiMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Silent no-op in opaque sandbox iframe
  }
}

/**
 * Resolve active Hub map presentation mode.
 * Priority: explicit in-session choice > one-time URL `?ui=classic|pixel` override > safe localStorage > default `pixel`.
 * Consuming URL override only once avoids clobbering other tabs or breaking manual toggles when `replaceState` fails in sandboxed iframes.
 */
export function resolveHubUiMode(): HubUiMode {
  if (sessionExplicitMode !== null) {
    return sessionExplicitMode;
  }
  if (!urlOverrideConsumed) {
    urlOverrideConsumed = true;
    try {
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const q = (params.get('ui') || '').trim().toLowerCase();
        if (q === 'classic' || q === 'pixel') {
          sessionExplicitMode = q;
          return q;
        }
      }
    } catch {
      // Ignore malformed search
    }
  }
  return readStoredUiMode() ?? 'pixel';
}

export function setHubUiMode(mode: HubUiMode): void {
  cancelPendingDetectiveWalk();
  sessionExplicitMode = mode;
  urlOverrideConsumed = true;
  writeStoredUiMode(mode);
  // Best-effort sync of ?ui= query param; even if rejected (e.g. opaque sandbox), sessionExplicitMode stays authoritative
  try {
    if (typeof window !== 'undefined' && window.history && window.location && window.location.search) {
      const url = new URL(window.location.href);
      if (url.searchParams.has('ui')) {
        url.searchParams.set('ui', mode);
        window.history.replaceState(null, '', url.toString());
      }
    }
  } catch {
    // Ignore in opaque sandbox / file origins
  }
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface CampusCaseAnchor {
  caseId: string;
  /** Pin icon coordinate on 640x360 logical campus map */
  pinX: number;
  pinY: number;
  /** Detective standing foot anchor on nearby stone walkway */
  standX: number;
  standY: number;
  landmarkCn: string;
  shortLabel: string;
  defaultFacing: 'se' | 'sw';
}

/**
 * Exact 1:1 architectural landmark coordinates derived from 30 deg 2:1 orthographic
 * Merlion Heights 640x360 greybox (`06_scene_meta.json`), spaced cleanly to avoid pin collisions.
 */
export const CAMPUS_CASE_ANCHORS: Record<string, CampusCaseAnchor> = {
  'case-01': {
    caseId: 'case-01',
    pinX: 334,
    pinY: 132,
    standX: 318,
    standY: 192,
    landmarkCn: '主教学楼 · 报到中庭',
    shortLabel: '01 主教学楼',
    defaultFacing: 'se',
  },
  'case-02': {
    caseId: 'case-02',
    pinX: 152,
    pinY: 124,
    standX: 186,
    standY: 168,
    landmarkCn: '南洋开放式食堂',
    shortLabel: '02 校园食堂',
    defaultFacing: 'se',
  },
  'case-03': {
    caseId: 'case-03',
    pinX: 256,
    pinY: 84,
    standX: 258,
    standY: 146,
    landmarkCn: '钟楼遗产图书馆',
    shortLabel: '03 钟楼图书馆',
    defaultFacing: 'se',
  },
  'case-04': {
    caseId: 'case-04',
    pinX: 468,
    pinY: 112,
    standX: 454,
    standY: 178,
    landmarkCn: '辩论大礼堂 · 主讲台',
    shortLabel: '04 辩论大礼堂',
    defaultFacing: 'sw',
  },
  'case-05': {
    caseId: 'case-05',
    pinX: 292,
    pinY: 238,
    standX: 300,
    standY: 268,
    landmarkCn: '南门牌坊 · 志愿集合点',
    shortLabel: '05 校门广场',
    defaultFacing: 'se',
  },
  'case-06': {
    caseId: 'case-06',
    pinX: 404,
    pinY: 146,
    standX: 388,
    standY: 184,
    landmarkCn: '遮雨连廊 · 学生会布告角',
    shortLabel: '06 遮雨连廊',
    defaultFacing: 'sw',
  },
  'case-07': {
    caseId: 'case-07',
    pinX: 368,
    pinY: 252,
    standX: 364,
    standY: 284,
    landmarkCn: 'MRT 遮雨换乘站口',
    shortLabel: '07 MRT 站口',
    defaultFacing: 'sw',
  },
  'case-08': {
    caseId: 'case-08',
    pinX: 526,
    pinY: 132,
    standX: 492,
    standY: 176,
    landmarkCn: '大礼堂 · 红笔主考席',
    shortLabel: '08 终极考场',
    defaultFacing: 'sw',
  },
  'case-09': {
    caseId: 'case-09',
    pinX: 486,
    pinY: 196,
    standX: 464,
    standY: 244,
    landmarkCn: '科学实验楼 · 物理光学室',
    shortLabel: '09 物理实验楼',
    defaultFacing: 'sw',
  },
  'case-10': {
    caseId: 'case-10',
    pinX: 446,
    pinY: 232,
    standX: 428,
    standY: 254,
    landmarkCn: '科学实验楼 · 化学滴定室',
    shortLabel: '10 化学滴定室',
    defaultFacing: 'sw',
  },
};

const ENDLESS_KIOSK_ANCHOR = {
  pinX: 232,
  pinY: 218,
  standX: 238,
  standY: 248,
};

export interface PixelCampusMapOptions {
  metrics: HubMetrics;
  nextEpisode: CaseEpisodeScript;
  onSelectCase: (caseId: string) => void;
  onStartEndless: (targetId?: string) => void;
  onOpenReview: () => void;
  onOpenBlossom: () => void;
  onSwitchToClassic: () => void;
}

/**
 * Crisp 1px hard-edge ESE (down-right) directional slate-grey pixel shadow + solid under-foot core.
 * Rendered as a crispEdges SVG (zero CSS blur) so shadow direction & pixel texture match the campus sun.
 */
function renderHardPixelShadowSvg(): string {
  return `
    <svg class="pixel-detective-shadow" viewBox="0 0 20 10" width="20" height="10" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="4" y="2" width="8" height="3" fill="#3a4250" fill-opacity="0.58"/>
      <rect x="3" y="3" width="10" height="2" fill="#3a4250" fill-opacity="0.58"/>
      <rect x="7" y="4" width="10" height="2" fill="#525b6a" fill-opacity="0.46"/>
      <rect x="9" y="6" width="9" height="2" fill="#525b6a" fill-opacity="0.42"/>
      <rect x="12" y="8" width="5" height="1" fill="#525b6a" fill-opacity="0.34"/>
    </svg>
  `;
}

function getDetectiveInitialTarget(metrics: HubMetrics, nextEpisode: CaseEpisodeScript): CampusCaseAnchor {
  if (!nextEpisode.isEndless && CAMPUS_CASE_ANCHORS[nextEpisode.caseId]) {
    return CAMPUS_CASE_ANCHORS[nextEpisode.caseId];
  }
  const firstUnsolved = metrics.cases.find((c) => c.unlocked && !c.solved);
  if (firstUnsolved && CAMPUS_CASE_ANCHORS[firstUnsolved.caseId]) {
    return CAMPUS_CASE_ANCHORS[firstUnsolved.caseId];
  }
  return CAMPUS_CASE_ANCHORS['case-01'];
}

export function renderPixelCampusMapHtml(
  metrics: HubMetrics,
  nextEpisode: CaseEpisodeScript,
): string {
  const englishCases = metrics.cases.filter((c) => !c.isStemCase);
  const stemCases = metrics.cases.filter((c) => c.isStemCase);
  const targetAnchor = getDetectiveInitialTarget(metrics, nextEpisode);

  const detPos = lastKnownDetectivePos ?? {
    x: targetAnchor.standX,
    y: targetAnchor.standY,
    facing: targetAnchor.defaultFacing,
  };

  // Build interactive pins ON the 640x360 pixel canvas (strictly data-pixel-case, NOT data-hub-case!)
  const pinsHtml = metrics.cases
    .map((c: CaseProgressView) => {
      const anchor = CAMPUS_CASE_ANCHORS[c.caseId];
      if (!anchor) return '';
      const isCurrent = !nextEpisode.isEndless && c.caseId === nextEpisode.caseId;
      const stateCls = c.solved
        ? 'is-solved'
        : isCurrent
          ? 'is-current'
          : c.unlocked
            ? 'is-open'
            : 'is-locked';
      const stemCls = c.isStemCase ? ' is-stem' : '';
      const iconText = c.solved
        ? '✓'
        : isCurrent
          ? '🔍'
          : !c.unlocked
            ? '🔒'
            : c.isStemCase
              ? '🔬'
              : String(c.caseNumber).padStart(2, '0');
      const statusLabel = c.solved
        ? '已破案'
        : isCurrent
          ? '当前主线'
          : c.alwaysUnlocked
            ? '首日解锁 STEM'
            : c.unlocked
              ? '可调查'
              : '通关前置案件后解锁';
      const partnerName = CHARACTERS[c.partner].nameCn;

      return `
        <button
          type="button"
          class="pixel-map-pin ${stateCls}${stemCls}"
          data-pixel-case="${escapeHtml(c.caseId)}"
          style="left:${anchor.pinX}px;top:${anchor.pinY}px"
          ${c.unlocked ? '' : 'disabled'}
          aria-label="Case ${String(c.caseNumber).padStart(2, '0')} ${escapeHtml(c.titleCn)}（${escapeHtml(anchor.landmarkCn)} · ${statusLabel}）"
          title="Case ${String(c.caseNumber).padStart(2, '0')} ${escapeHtml(c.titleCn)} · 搭档 ${escapeHtml(partnerName)} (${statusLabel})"
        >
          <span class="pixel-map-pin-badge" aria-hidden="true">${iconText}</span>
          <span class="pixel-map-pin-tip" aria-hidden="true">${escapeHtml(anchor.shortLabel)}</span>
        </button>
      `;
    })
    .join('');

  // Endless Commission kiosk pin (strictly passes explicit 'endless' or 'endless-stem'!)
  const canOpenEndless = metrics.endlessUnlocked || metrics.stemPoolTotal > 0;
  const endlessTarget = metrics.endlessUnlocked ? 'endless' : 'endless-stem';
  const endlessTip = metrics.endlessUnlocked
    ? `无尽委托 (${metrics.endlessCompletedCount})`
    : metrics.stemPoolTotal > 0
      ? '数理化特训亭'
      : '通关 8 案解锁无尽委托';

  const endlessPinHtml = `
    <button
      type="button"
      class="pixel-map-pin pixel-map-kiosk ${canOpenEndless ? 'is-kiosk-open' : 'is-locked'}"
      data-pixel-endless="${escapeHtml(endlessTarget)}"
      style="left:${ENDLESS_KIOSK_ANCHOR.pinX}px;top:${ENDLESS_KIOSK_ANCHOR.pinY}px"
      ${canOpenEndless ? '' : 'disabled'}
      aria-label="${escapeHtml(endlessTip)}"
      title="${escapeHtml(endlessTip)}"
    >
      <span class="pixel-map-pin-badge" aria-hidden="true">${metrics.endlessUnlocked ? '🌟' : '🧪'}</span>
      <span class="pixel-map-pin-tip" aria-hidden="true">${escapeHtml(endlessTip)}</span>
    </button>
  `;

  // Lightweight facility roof plaques (Review Library & Debate Word-Blossom)
  const facilitiesHtml = `
    <button
      type="button"
      class="pixel-facility-tag"
      data-pixel-facility="review"
      style="left:212px;top:52px"
      title="进入鱼尾狮图书馆复习中心（翻牌 / 全拼听写 / 磨耳朵）"
    >📚 图书馆复习</button>
    <button
      type="button"
      class="pixel-facility-tag is-blossom"
      data-pixel-facility="blossom"
      style="left:500px;top:86px"
      title="进入辩论社 · 词林飞花令"
    >🌸 词林飞花令</button>
  `;

  // Canonical 10-Case Quick Capsule Strip (owns ALL 10 [data-hub-case] buttons for mobile clarity + QA contract!)
  const renderCapsule = (c: CaseProgressView): string => {
    const isCurrent = !nextEpisode.isEndless && c.caseId === nextEpisode.caseId;
    const anchor = CAMPUS_CASE_ANCHORS[c.caseId];
    const stemCls = c.isStemCase ? 'is-stem ' : '';
    const stateCls = c.solved
      ? 'is-solved'
      : isCurrent
        ? 'is-current'
        : c.unlocked
          ? ''
          : 'is-locked';
    const badgeIcon = c.solved
      ? '✓'
      : isCurrent
        ? '▶'
        : c.alwaysUnlocked
          ? '⚡'
          : c.unlocked
            ? '○'
            : '🔒';
    return `
      <button
        type="button"
        class="pixel-case-capsule ${stemCls}${stateCls}"
        data-hub-case="${escapeHtml(c.caseId)}"
        ${c.unlocked ? '' : 'disabled'}
        title="${escapeHtml(c.titleCn)} — ${escapeHtml(c.synopsisCn)}"
      >
        <span class="pixel-capsule-num">${badgeIcon} ${String(c.caseNumber).padStart(2, '0')}</span>
        <span class="pixel-capsule-name">${escapeHtml(c.titleCn)}</span>
        <span class="pixel-capsule-sub">${escapeHtml(anchor?.landmarkCn ?? '')} · <span class="pixel-capsule-progress">${c.episodesCompleted}/${c.episodesTotal}幕</span></span>
      </button>
    `;
  };

  const englishCapsulesHtml = englishCases.map(renderCapsule).join('');
  const stemCapsulesHtml = stemCases.map(renderCapsule).join('');

  return `
    <div class="pixel-campus-wrap" data-pixel-map="root">
      <div class="hub-section-head">
        <div>
          <h2 class="hub-section-title">🗺️ 鱼尾狮中学 · 南洋像素侦探沙盘</h2>
          <p class="pixel-campus-hint">点击校园建筑或下方地点胶囊，派遣小侦探立即切入二次元破案与背词主舞台</p>
        </div>
        <div class="pixel-campus-head-actions">
          <span class="pill pill-ink">P0:${metrics.tierBreakdown.P0?.total ?? 500} &middot; P1:${metrics.tierBreakdown.P1?.total ?? 600} &middot; P2:${metrics.tierBreakdown.P2?.total ?? 400}</span>
          <button
            type="button"
            class="pixel-mode-switch-btn"
            data-hub="toggle-ui-classic"
            title="一键切换回经典案件卡片网格（等同于 URL ?ui=classic）"
          >🗂️ 经典列表</button>
        </div>
      </div>

      <div class="pixel-campus-viewport" data-pixel-map="viewport" tabindex="0" aria-label="鱼尾狮中学 640×360 南洋像素校园地图（窄屏支持左右滑动）">
        <div class="pixel-campus-stage" data-pixel-map="stage">
          <img
            class="pixel-campus-img"
            src="${PIXEL_MAP_ASSET}"
            width="640"
            height="360"
            alt="鱼尾狮中学 2:1 等距南洋像素校园侦探地图：包含主教学楼、钟楼图书馆、开放式食堂、辩论大礼堂、科学实验楼、MRT 遮雨天桥与室外球场"
            decoding="async"
          />

          <div
            class="pixel-detective-actor is-facing-${detPos.facing}"
            data-pixel-map="detective"
            style="left:${detPos.x}px;top:${detPos.y}px"
            aria-hidden="true"
          >
            ${renderHardPixelShadowSvg()}
            <div class="pixel-detective-sprite-clip">
              <img
                class="pixel-detective-sprite-img"
                src="${DETECTIVE_SPRITE_ASSET}"
                width="256"
                height="64"
                alt=""
                decoding="async"
              />
            </div>
          </div>

          ${facilitiesHtml}
          ${pinsHtml}
          ${endlessPinHtml}
        </div>
      </div>

      <div class="pixel-campus-legend" aria-hidden="true">
        <span><i class="legend-dot is-current"></i> 当前主线</span>
        <span><i class="legend-dot is-solved"></i> 已破案</span>
        <span><i class="legend-dot is-stem"></i> STEM 首日解锁</span>
        <span><i class="legend-dot is-locked"></i> 待解锁</span>
        <span class="pixel-mobile-pan-hint">← 左右滑动浏览校园 →</span>
      </div>

      <div class="pixel-capsules-section">
        <div class="pixel-capsules-grid" aria-label="8 大英语校园推理案件快捷胶囊">
          ${englishCapsulesHtml}
        </div>
        ${
          stemCases.length > 0
            ? `
              <div class="pixel-stem-capsules-block">
                <div class="hub-section-head">
                  <h3 class="hub-section-title" style="color:#075985">🔬 理科实验室特别案件（首日解锁 · 数理化英音听课特训）</h3>
                  <span class="pill pill-sky">STEM ${metrics.stemPoolTotal} 词</span>
                </div>
                <div class="pixel-stem-capsules-grid">
                  ${stemCapsulesHtml}
                </div>
              </div>
            `
            : ''
        }
        ${
          metrics.endlessUnlocked
            ? `<button type="button" class="btn btn-gold btn-sm" data-hub="start-endless">🌟 进入无尽校园委托（已通关 ${metrics.endlessCompletedCount} 次）</button>`
            : ''
        }
      </div>
    </div>
  `;
}

export function bindPixelCampusMapEvents(
  container: HTMLElement,
  options: PixelCampusMapOptions,
): void {
  cancelPendingDetectiveWalk();

  const viewport = container.querySelector<HTMLElement>('[data-pixel-map="viewport"]');
  const detectiveEl = container.querySelector<HTMLElement>('[data-pixel-map="detective"]');
  const targetAnchor = getDetectiveInitialTarget(options.metrics, options.nextEpisode);
  const caseFocusChanged = lastFocusedCaseId !== null && lastFocusedCaseId !== targetAnchor.caseId;
  lastFocusedCaseId = targetAnchor.caseId;

  // Sync resting detective position to active case
  lastKnownDetectivePos = {
    x: targetAnchor.standX,
    y: targetAnchor.standY,
    facing: targetAnchor.defaultFacing,
  };

  if (detectiveEl) {
    detectiveEl.style.left = `${lastKnownDetectivePos.x}px`;
    detectiveEl.style.top = `${lastKnownDetectivePos.y}px`;
    detectiveEl.classList.toggle('is-facing-se', lastKnownDetectivePos.facing === 'se');
    detectiveEl.classList.toggle('is-facing-sw', lastKnownDetectivePos.facing === 'sw');
  }

  // Mobile / mid-viewport 1x auto-center focus via single rAF (re-focus whenever recommended case shifts!)
  if (viewport) {
    viewport.addEventListener(
      'scroll',
      () => {
        lastViewportScrollLeft = viewport.scrollLeft;
      },
      { passive: true },
    );

    window.requestAnimationFrame(() => {
      if (!viewport.isConnected) return;
      const maxScroll = viewport.scrollWidth - viewport.clientWidth;
      if (maxScroll <= 2) return;
      const desired = Math.max(0, Math.min(maxScroll, Math.round(targetAnchor.standX - viewport.clientWidth * 0.5)));
      if (lastViewportScrollLeft === null || caseFocusChanged) {
        viewport.scrollLeft = desired;
        lastViewportScrollLeft = viewport.scrollLeft;
      } else {
        viewport.scrollLeft = Math.max(0, Math.min(maxScroll, lastViewportScrollLeft));
      }
    });
  }

  const dispatchCaseLaunch = (caseId: string) => {
    // Always cancel any prior in-flight walk animation so rapid clicks never double-launch!
    cancelPendingDetectiveWalk();
    const myGen = walkGeneration;

    const anchor = CAMPUS_CASE_ANCHORS[caseId];
    if (!anchor || !detectiveEl || !detectiveEl.isConnected || prefersReducedMotion()) {
      if (anchor) {
        lastKnownDetectivePos = { x: anchor.standX, y: anchor.standY, facing: anchor.defaultFacing };
      }
      options.onSelectCase(caseId);
      return;
    }

    const startX = lastKnownDetectivePos?.x ?? anchor.standX;
    const startY = lastKnownDetectivePos?.y ?? anchor.standY;
    const dx = anchor.standX - startX;
    const dy = anchor.standY - startY;
    const dist = Math.hypot(dx, dy);

    const facing: 'se' | 'sw' = Math.abs(dx) > 4 ? (dx >= 0 ? 'se' : 'sw') : anchor.defaultFacing;
    detectiveEl.classList.toggle('is-facing-se', facing === 'se');
    detectiveEl.classList.toggle('is-facing-sw', facing === 'sw');

    if (dist < 6) {
      lastKnownDetectivePos = { x: anchor.standX, y: anchor.standY, facing };
      options.onSelectCase(caseId);
      return;
    }

    // Complete 1 full 8-frame pixel walk stride (240ms === CSS 240ms steps(8)) toward clicked building
    const t0 = performance.now();
    detectiveEl.classList.add('is-walking');

    const step = (now: number) => {
      if (myGen !== walkGeneration || !detectiveEl.isConnected) {
        activeWalkRaf = null;
        return;
      }
      const p = Math.min(1, (now - t0) / WALK_DURATION_MS);
      const curX = Math.round(startX + dx * p);
      const curY = Math.round(startY + dy * p);
      detectiveEl.style.left = `${curX}px`;
      detectiveEl.style.top = `${curY}px`;
      if (p < 1) {
        activeWalkRaf = window.requestAnimationFrame(step);
      } else {
        activeWalkRaf = null;
        detectiveEl.classList.remove('is-walking');
        lastKnownDetectivePos = { x: anchor.standX, y: anchor.standY, facing };
        if (myGen === walkGeneration && detectiveEl.isConnected) {
          options.onSelectCase(caseId);
        }
      }
    };
    activeWalkRaf = window.requestAnimationFrame(step);
  };

  // Unify both map building pins (`[data-pixel-case]`) AND bottom quick capsules (`[data-hub-case]`)
  // through the single guarded `dispatchCaseLaunch` so walking feedback & anti-race cancellation are identical.
  container.querySelectorAll<HTMLButtonElement>('[data-pixel-case]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const caseId = btn.dataset.pixelCase;
      if (caseId && !btn.disabled) {
        dispatchCaseLaunch(caseId);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-hub-case]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const caseId = btn.dataset.hubCase;
      if (caseId && !btn.disabled) {
        dispatchCaseLaunch(caseId);
      }
    });
  });

  container.querySelector<HTMLButtonElement>('[data-pixel-endless]')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.disabled) return;
    cancelPendingDetectiveWalk();
    const target = btn.dataset.pixelEndless || 'endless';
    options.onStartEndless(target);
  });

  container.querySelector('[data-pixel-facility="review"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    options.onOpenReview();
  });

  container.querySelector('[data-pixel-facility="blossom"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    options.onOpenBlossom();
  });

  container.querySelector('[data-hub="toggle-ui-classic"]')?.addEventListener('click', () => {
    setHubUiMode('classic');
    options.onSwitchToClassic();
  });
}
