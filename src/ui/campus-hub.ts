import { renderCharacterSvg } from '../art/characters-svg';
import { renderSceneSvg } from '../art/scenes-svg';
import { CHARACTER_LIST, CHARACTERS } from '../story/characters';
import {
  bindPixelCampusMapEvents,
  cancelPendingDetectiveWalk,
  renderPixelCampusMapHtml,
  resolveHubUiMode,
  setHubUiMode,
} from './campus-pixel-map';
import type {
  AudioModeKind,
  CaseProgressView,
  CharacterId,
  HubMetrics,
  LearnerProfile,
  ReviewOverview,
  SprintTrack,
  StemSubjectFilter,
  StemTier,
  StorageBackendKind,
  StudyScope,
} from '../types';
import type { CaseEpisodeScript } from '../story/cases';
import { getBgmPresetShortLabel } from './overlays';
import type { ReviewTabId } from './review-center';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function storagePillInfo(
  kind: StorageBackendKind,
  portablePath: string | null
): { label: string; cls: string } {
  switch (kind) {
    case 'portable-file':
      return {
        label: `PORTABLE SAVE · ${portablePath ?? 'userdata/save.json'}`,
        cls: 'pill-emerald',
      };
    case 'indexeddb':
      return { label: 'INDEXEDDB LOCAL', cls: 'pill-sky' };
    case 'localstorage':
      return { label: 'LOCALSTORAGE', cls: 'pill-ink' };
    default:
      return { label: 'SANDBOX MEMORY', cls: 'pill-gold' };
  }
}

function audioPillInfo(
  mode: AudioModeKind,
  clips: number,
  muted: boolean
): { label: string; cls: string } {
  if (muted) return { label: 'VOICE MUTED', cls: 'pill-crimson' };
  if (mode === 'mp3-sprites' && clips > 0) {
    return { label: `OFFLINE UK MP3 (${clips.toLocaleString()})`, cls: 'pill-sky' };
  }
  return { label: 'UK WEB SPEECH', cls: 'pill-ink' };
}

export interface CampusHubData {
  profile: LearnerProfile;
  metrics: HubMetrics;
  reviewOverview: ReviewOverview;
  nextEpisode: CaseEpisodeScript;
  manifestLicense: string;
}

export interface CampusHubCallbacks {
  onStartEpisode: (episodeOrCaseId?: string) => void;
  onStartDiagnostic: () => void;
  onOpenReview: (initialTab?: ReviewTabId) => void;
  onOpenBlossom: () => void;
  onChangeTrack: (track: SprintTrack) => void;
  onChangeStudyScope: (scope: StudyScope) => void;
  onToggleStemSubject: (subject: keyof StemSubjectFilter) => void;
  onToggleBridge: (enabled: boolean) => void;
  onToggleCnHints: (enabled: boolean) => void;
  onToggleMute: () => void;
  onToggleBgm: () => void;
  onOpenDailyStats: () => void;
  onOpenBackup: () => void;
  onOpenNotebook: () => void;
  onOpenBadges: () => void;
}

export function renderCampusHub(
  container: HTMLElement,
  data: CampusHubData,
  callbacks: CampusHubCallbacks
): void {
  const { profile, metrics, reviewOverview, nextEpisode, manifestLicense } = data;
  const reviewBadgeText =
    reviewOverview.dueNowCount > 0
      ? `待复习 ${reviewOverview.dueNowCount}`
      : `已学 ${reviewOverview.totalLearned}`;
  const guideId: CharacterId = nextEpisode.partner;
  const guideDef = CHARACTERS[guideId];
  const guideBond = metrics.bonds[guideId];

  const storagePill = storagePillInfo(metrics.storageBackend, metrics.portableSavePath);
  const audioPill = audioPillInfo(metrics.audioMode, metrics.mappedClipCount, metrics.muted);
  const bridgeTotal = metrics.tierBreakdown.Bridge?.total ?? 650;
  const hasDiagnostic = Boolean(profile.diagnostic);

  const activeCase = metrics.cases.find((c) => c.caseId === nextEpisode.caseId) ?? metrics.cases[0];
  const isStemFocus = metrics.studyScope === 'stem' || Boolean(nextEpisode.isStemCase);
  const heroKicker = nextEpisode.isEndless
    ? isStemFocus
      ? `🔬 数理化无尽特训 · STEM Commission #${metrics.stemEpisodesCompletedCount + 1}`
      : `无尽委托 · Endless Commission #${metrics.endlessCompletedCount + 1}`
    : `${activeCase?.isStemCase ? '🔬 STEM 特别案件 · ' : ''}Case ${String(activeCase?.caseNumber ?? 1).padStart(2, '0')} · 第 ${nextEpisode.episodeNumber}/${activeCase?.episodesTotal ?? 3} 幕`;
  const heroTitle = nextEpisode.isEndless
    ? nextEpisode.titleCn
    : `${activeCase?.titleCn ?? nextEpisode.titleCn}`;
  const heroSub = nextEpisode.isEndless
    ? `${nextEpisode.titleEn} — 持续巩固 ${metrics.totalBankItems.toLocaleString()} 词库与 FSRS-5 考前锁定`
    : `本集任务：${nextEpisode.titleCn} (${nextEpisode.titleEn}) · 搭档：${guideDef.nameCn} · ${activeCase?.synopsisCn ?? ''}`;
  const ctaLabel =
    isStemFocus
      ? nextEpisode.isEndless
        ? '开始数理化自由特训 (~4 min)'
        : `开启理科案件 Case ${String(activeCase?.caseNumber ?? 9).padStart(2, '0')} (~4 min)`
      : metrics.episodesCompletedCount === 0
        ? '开始第一案 · Start Case 01 (~4 min)'
        : nextEpisode.isEndless
          ? '接取新委托 · Start Commission (~4 min)'
          : `继续案件 · Continue Case ${String(activeCase?.caseNumber ?? 1).padStart(2, '0')} (~4 min)`;

  const englishCases = metrics.cases.filter((c) => !c.isStemCase);
  const stemCases = metrics.cases.filter((c) => c.isStemCase);
  cancelPendingDetectiveWalk();
  const hubUiMode = resolveHubUiMode();

  const renderCaseTile = (c: CaseProgressView): string => {
    const isCurrent = !nextEpisode.isEndless && c.caseId === nextEpisode.caseId;
    const stemCls = c.isStemCase ? 'is-stem ' : '';
    const stateCls = c.solved
      ? 'is-solved'
      : isCurrent
        ? 'is-current'
        : c.unlocked
          ? ''
          : 'is-locked';
    const statusText = c.solved
      ? '✓ 已破案'
      : isCurrent
        ? '▶ 进行中'
        : c.alwaysUnlocked
          ? '⚡ 首日解锁'
          : c.unlocked
            ? '可挑战'
            : '🔒 未解锁';
    const partnerName = CHARACTERS[c.partner].nameCn;
    return `
      <button
        type="button"
        class="case-tile ${stemCls}${stateCls}"
        data-hub-case="${escapeHtml(c.caseId)}"
        ${c.unlocked ? '' : 'disabled'}
        title="${escapeHtml(c.titleCn)} — ${escapeHtml(c.synopsisCn)}"
      >
        <div class="case-tile-top">
          <span>CASE ${String(c.caseNumber).padStart(2, '0')}</span>
          <span>${statusText}</span>
        </div>
        <div class="case-tile-name">${escapeHtml(c.titleCn)}</div>
        <div class="case-tile-meta">搭档 ${escapeHtml(partnerName)} &middot; ${c.episodesCompleted}/${c.episodesTotal} 幕</div>
      </button>
    `;
  };

  const englishCaseTilesHtml = englishCases.map(renderCaseTile).join('');
  const stemCaseTilesHtml = stemCases.map(renderCaseTile).join('');

  const stemSubjects: Array<{
    key: keyof StemSubjectFilter;
    tier: StemTier;
    icon: string;
    label: string;
  }> = [
    { key: 'math', tier: 'STEM_Math', icon: '📐', label: '数学 Math' },
    { key: 'physics', tier: 'STEM_Physics', icon: '⚡', label: '物理 Physics' },
    { key: 'chem', tier: 'STEM_Chem', icon: '🧪', label: '化学 Chem' },
    { key: 'lab', tier: 'STEM_Lab', icon: '📋', label: '实验指令 Lab' },
  ];

  const stemFilterChipsHtml = stemSubjects
    .map(({ key, tier, icon, label }) => {
      const on = metrics.stemFilter[key];
      const stats = metrics.stemBreakdown[tier] ?? { total: 0, locked: 0, active: 0, unseen: 0 };
      return `
        <button
          type="button"
          class="stem-chip-btn ${on ? 'is-on' : ''}"
          data-hub="stem-${key}"
          aria-pressed="${on}"
          title="${escapeHtml(label)} (${stats.locked}/${stats.total} 已锁定)"
        >
          <span>${icon} ${escapeHtml(label)} (${stats.total})</span>
        </button>
      `;
    })
    .join('');

  const showStemFilterBar = metrics.studyScope === 'stem' || metrics.studyScope === 'all';

  const bondRowsHtml = CHARACTER_LIST.map((ch) => {
    const bond = metrics.bonds[ch.id];
    const pct = Math.round(Math.max(0, Math.min(1, bond.progressRatio)) * 100);
    return `
      <div class="bond-row">
        <div class="bond-avatar" aria-hidden="true">${renderCharacterSvg(ch.id, 'happy', { uid: `hub_bond_${ch.id}` })}</div>
        <div class="bond-info">
          <div class="bond-name-row">
            <span>${escapeHtml(ch.nameCn)} <span style="font-weight:600;color:var(--text-dark-sub);font-size:0.74rem">${escapeHtml(ch.roleCn)}</span></span>
            <span class="pill pill-crimson" style="padding:1px 7px;font-size:0.68rem">Lv.${bond.level} &hearts;</span>
          </div>
          <div class="bond-bar-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(ch.nameCn)} 羁绊等级">
            <div class="bond-bar-fill" style="width:${pct}%"></div>
          </div>
          <div style="font-size:0.7rem;color:var(--text-dark-sub)">${escapeHtml(bond.titleCn)} &middot; ${bond.xp} XP</div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="hub-screen">
      <div class="hub-backdrop" aria-hidden="true">
        ${renderSceneSvg('campus')}
        <div class="hub-backdrop-scrim"></div>
      </div>

      <div class="hub-content">
        <header class="hub-topbar">
          <div class="hub-brand">
            <div class="hub-crest" aria-hidden="true">狮</div>
            <div>
              <h1 class="hub-title">狮城转学生 &middot; <span style="color:var(--gold-bright)">SG4</span></h1>
              <p class="hub-sub">新加坡中四 O-Level 1184 校园侦探词汇物语</p>
            </div>
          </div>
          <div class="hub-nav-actions">
            <button type="button" class="hud-pill-btn is-blossom-cta" data-hub="open-blossom" title="进入辩论社·词林飞花令（首尾接龙/词根/英语+STEM主题，支持4位校园擂主与亲子同屏）">
              🌸 词林飞花令
            </button>
            <button type="button" class="hud-pill-btn is-review-cta" data-hub="open-review" title="进入鱼尾狮图书馆复习中心（翻牌/全拼听写/专项测验/磨耳朵）">
              📚 复习中心 (${reviewBadgeText})
            </button>
            <button type="button" class="hud-pill-btn is-stats-cta" data-hub="daily-stats" title="查看每日背诵单词统计、14天趋势图与30天打卡日历">
              📊 每日统计 (今日 ${metrics.todayUniqueWords} 词)
            </button>
            <button type="button" class="hud-pill-btn ${metrics.bgmPreset === 'off' ? 'is-muted' : 'is-on'}" data-hub="bgm" aria-pressed="${metrics.bgmPreset !== 'off'}" title="切换助学轻音乐（6 首全新轻音乐 / 关闭）">
              ${escapeHtml(getBgmPresetShortLabel(metrics.bgmPreset))}
            </button>
            <button type="button" class="hud-pill-btn ${metrics.muted ? 'is-muted' : 'is-on'}" data-hub="mute" aria-pressed="${!metrics.muted}" title="开关英式语音与音效 (M)">
              ${metrics.muted ? '🔇 静音' : '🔊 语音开'}
            </button>
            <button type="button" class="hud-pill-btn" data-hub="notebook" title="打开错词证物本查看顽固词与已掌握词">
              📒 证物本 (${metrics.leechCount})
            </button>
            <button type="button" class="hud-pill-btn" data-hub="badges" title="查看 ${metrics.totalBadgesCount} 枚狮城校园纪念徽章">
              🏅 徽章 (${metrics.unlockedBadgeIds.length}/${metrics.totalBadgesCount})
            </button>
            <button type="button" class="hud-pill-btn" data-hub="backup" title="备份或导入存档（支持导入旧版 Signal-Breaker 存档）">
              💾 存档
            </button>
          </div>
        </header>

        <section class="hub-hero-grid" aria-label="当前案件与学习进度">
          <aside class="hub-guide-card">
            <div class="hub-guide-art">
              ${renderCharacterSvg(guideId, 'happy', { uid: 'hub_guide_main' })}
            </div>
            <div class="hub-guide-caption">
              <div class="hub-guide-name">${escapeHtml(guideDef.nameCn)} · ${escapeHtml(guideDef.nameEn)} (Lv.${guideBond.level})</div>
              <div>&ldquo;${escapeHtml(guideBond.quoteCn)}&rdquo;</div>
            </div>
          </aside>

          <div class="hub-mission-card">
            <div class="hub-mission-head">
              <div>
                <div class="hub-case-kicker">${escapeHtml(heroKicker)}</div>
                <h2 class="hub-case-title">${escapeHtml(heroTitle)}</h2>
                <p class="hub-case-desc">${escapeHtml(heroSub)}</p>
              </div>
              <div class="hub-status-pills">
                <span class="pill ${storagePill.cls}" data-hub="storage-pill">${escapeHtml(storagePill.label)}</span>
                <span class="pill ${audioPill.cls}" data-hub="audio-pill">${escapeHtml(audioPill.label)}</span>
              </div>
            </div>

            <div class="hub-stats-row">
              <button type="button" class="hub-stat-tile is-clickable ${metrics.todayGoalReached ? 'is-goal-hit' : ''}" data-hub="daily-stats-tile" title="点击打开每日背诵单词统计与 30 天打卡日历">
                <div class="hub-stat-num" style="color:${metrics.todayGoalReached ? '#059669' : '#0284C7'}">
                  ${metrics.todayUniqueWords} / ${metrics.todayDailyGoal} 词
                </div>
                <div class="hub-mini-progress" aria-hidden="true">
                  <div class="hub-mini-progress-fill ${metrics.todayGoalReached ? 'is-hit' : ''}" style="width:${Math.min(100, Math.round((metrics.todayUniqueWords / Math.max(1, metrics.todayDailyGoal)) * 100))}%"></div>
                </div>
                <div class="hub-stat-lbl">今日已背 · 新学 ${metrics.todayNewIntroduced} / 复习 ${metrics.todayReviewedWords} ▸</div>
              </button>
              <div class="hub-stat-tile">
                <div class="hub-stat-num">${metrics.examLockedCount} / ${metrics.activePoolTotal.toLocaleString()}</div>
                <div class="hub-stat-lbl">考前锁定 &middot; 待复习 <strong style="color:var(--crimson)">${metrics.dueNowCount}</strong></div>
              </div>
              <div class="hub-stat-tile">
                <div class="hub-stat-num" style="color:#059669">${metrics.casesSolvedCount} / ${metrics.totalCasesCount}</div>
                <div class="hub-stat-lbl">已破校园案件 (${metrics.episodesCompletedCount} 集 · 近7天 ${metrics.weekTotalWords} 词)</div>
              </div>
              <div class="hub-stat-tile">
                <div class="hub-stat-num" style="color:#D97706">连续 ${profile.currentStreakDays} 天 🔥</div>
                <div class="hub-stat-lbl">校园币 ${metrics.campusCoins} 🪙 &middot; 最长 ${metrics.longestStreakDays} 天</div>
              </div>
            </div>

            <div class="hub-cta-bar">
              <button type="button" class="btn btn-hero" data-hub="start-episode">
                ${isStemFocus ? '🔬' : '⚖️'} ${escapeHtml(ctaLabel)}
              </button>
              <button type="button" class="btn btn-review-hero btn-lg" data-hub="hero-review" title="进入图书馆复习中心：翻牌、全手动拼写听写、无剧情测验与磨耳朵">
                📚 图书馆复习 &middot; 全拼听写
              </button>
              <button type="button" class="btn btn-blossom-hero btn-lg" data-hub="hero-blossom" title="进入辩论社·词林飞花令：首尾接龙、词根字母块与英语/STEM主题对擂，联动每日统计与FSRS">
                🌸 辩论社 &middot; 词林飞花令
              </button>
              <button type="button" class="btn ${hasDiagnostic ? '' : 'btn-gold'} btn-lg" data-hub="diagnostic">
                📋 ${hasDiagnostic ? '重测 42 题摸底' : '42 题入学摸底测试'}
              </button>
            </div>

            <div class="hub-scope-bar">
              <div class="hub-scope-seg" role="group" aria-label="学习模式：英语 1184、数理化 STEM 或全部">
                <button type="button" class="hub-scope-btn ${metrics.studyScope === 'english' ? 'is-active' : ''}" data-hub="scope-english" aria-pressed="${metrics.studyScope === 'english'}">
                  📖 英语 1184 (${metrics.englishPoolTotal.toLocaleString()})
                </button>
                <button type="button" class="hub-scope-btn ${metrics.studyScope === 'stem' ? 'is-active' : ''}" data-hub="scope-stem" aria-pressed="${metrics.studyScope === 'stem'}">
                  🔬 数理化 STEM (${metrics.stemPoolTotal.toLocaleString()})
                </button>
                <button type="button" class="hub-scope-btn ${metrics.studyScope === 'all' ? 'is-active' : ''}" data-hub="scope-all" aria-pressed="${metrics.studyScope === 'all'}">
                  🌐 全部 (${metrics.totalBankItems.toLocaleString()})
                </button>
              </div>
              ${
                metrics.stemPoolTotal > 0
                  ? `<button type="button" class="btn btn-sm" data-hub="start-stem-endless" title="按所选数理化科目进行自由特训">🧪 数理化自由特训</button>`
                  : ''
              }
            </div>

            ${
              showStemFilterBar
                ? `<div class="stem-filter-row" role="group" aria-label="数理化科目筛选">${stemFilterChipsHtml}</div>`
                : ''
            }

            <div class="hub-quick-strip">
              <div class="hub-segmented" role="group" aria-label="难度路线选择">
                <button type="button" class="hub-seg-btn ${profile.track === 'A' ? 'is-active' : ''}" data-hub="track-A" aria-pressed="${profile.track === 'A'}">
                  Track A · 初三→中四
                </button>
                <button type="button" class="hub-seg-btn ${profile.track === 'B' ? 'is-active' : ''}" data-hub="track-B" aria-pressed="${profile.track === 'B'}">
                  Track B · 标准冲刺
                </button>
                <button type="button" class="hub-seg-btn ${profile.track === 'C' ? 'is-active' : ''}" data-hub="track-C" aria-pressed="${profile.track === 'C'}">
                  Track C · 冲 A 拔高
                </button>
              </div>
              <div class="hub-toggle-pills">
                <button type="button" class="hub-toggle-pill ${metrics.includeBridge ? 'is-on' : ''}" data-hub="toggle-bridge" aria-pressed="${metrics.includeBridge}">
                  <span class="hub-toggle-dot" aria-hidden="true"></span>
                  <span>Bridge 衔接 (${bridgeTotal}): ${metrics.includeBridge ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" class="hub-toggle-pill ${metrics.showCnGlossInStage2 ? 'is-on' : ''}" data-hub="toggle-cn-hints" aria-pressed="${metrics.showCnGlossInStage2}">
                  <span class="hub-toggle-dot" aria-hidden="true"></span>
                  <span>中文提示 CN Hints: ${metrics.showCnGlossInStage2 ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="hub-lower-grid" aria-label="新加坡校园案件地图与伙伴羁绊">
          <div class="hub-section-panel">
            ${
              hubUiMode === 'pixel'
                ? renderPixelCampusMapHtml(metrics, nextEpisode)
                : `
                  <div class="hub-section-head">
                    <h2 class="hub-section-title">🗺️ 鱼尾狮中学 · 8 大英语校园推理案</h2>
                    <div class="pixel-campus-head-actions">
                      <span class="pill pill-ink">P0:${metrics.tierBreakdown.P0?.total ?? 500} &middot; P1:${metrics.tierBreakdown.P1?.total ?? 600} &middot; P2:${metrics.tierBreakdown.P2?.total ?? 400}</span>
                      <button type="button" class="pixel-mode-switch-btn" data-hub="toggle-ui-pixel" title="切换到南洋像素校园侦探沙盘地图">🗺️ 像素地图</button>
                    </div>
                  </div>
                  <div class="case-map-grid">
                    ${englishCaseTilesHtml}
                  </div>
                  ${
                    stemCases.length > 0
                      ? `
                        <div class="stem-cases-block">
                          <div class="hub-section-head">
                            <h3 class="hub-section-title" style="color:#075985">🔬 理科实验室特别案件（首日解锁 · 数理化英音听课特训）</h3>
                            <span class="pill pill-sky">STEM ${metrics.stemPoolTotal} 词</span>
                          </div>
                          <div class="stem-cases-grid">
                            ${stemCaseTilesHtml}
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
                `
            }
          </div>

          <div class="hub-section-panel">
            <div class="hub-section-head">
              <h2 class="hub-section-title">💛 同学羁绊好感度</h2>
              <button type="button" class="btn btn-sm" data-hub="badges-inline">徽章墙 ${metrics.unlockedBadgeIds.length}/${metrics.totalBadgesCount}</button>
            </div>
            <div class="bond-list">
              ${bondRowsHtml}
            </div>
          </div>
        </section>

        <footer class="hub-footer">
          <span>词库数据许可: ${escapeHtml(manifestLicense)} (NGSL/NAWL, CEFR-J, Octanove, Wiktionary/Kaikki, OEWN, CC-CEDICT, BNC)</span>
          <span>BrE 英式标准拼写 &middot; FSRS-5 离线本地引擎</span>
        </footer>
      </div>
    </div>
  `;

  container.querySelector('[data-hub="start-episode"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onStartEpisode();
  });
  container.querySelector('[data-hub="start-endless"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onStartEpisode('endless');
  });
  container.querySelector('[data-hub="start-stem-endless"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onStartEpisode('endless-stem');
  });
  container.querySelector('[data-hub="scope-english"]')?.addEventListener('click', () => {
    callbacks.onChangeStudyScope('english');
  });
  container.querySelector('[data-hub="scope-stem"]')?.addEventListener('click', () => {
    callbacks.onChangeStudyScope('stem');
  });
  container.querySelector('[data-hub="scope-all"]')?.addEventListener('click', () => {
    callbacks.onChangeStudyScope('all');
  });
  container.querySelector('[data-hub="stem-math"]')?.addEventListener('click', () => {
    callbacks.onToggleStemSubject('math');
  });
  container.querySelector('[data-hub="stem-physics"]')?.addEventListener('click', () => {
    callbacks.onToggleStemSubject('physics');
  });
  container.querySelector('[data-hub="stem-chem"]')?.addEventListener('click', () => {
    callbacks.onToggleStemSubject('chem');
  });
  container.querySelector('[data-hub="stem-lab"]')?.addEventListener('click', () => {
    callbacks.onToggleStemSubject('lab');
  });
  container.querySelector('[data-hub="open-blossom"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onOpenBlossom();
  });
  container.querySelector('[data-hub="hero-blossom"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onOpenBlossom();
  });
  container.querySelector('[data-hub="open-review"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onOpenReview();
  });
  container.querySelector('[data-hub="hero-review"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onOpenReview();
  });
  container.querySelector('[data-hub="diagnostic"]')?.addEventListener('click', () => {
    cancelPendingDetectiveWalk();
    callbacks.onStartDiagnostic();
  });
  container.querySelector('[data-hub="bgm"]')?.addEventListener('click', () => {
    callbacks.onToggleBgm();
  });
  container.querySelector('[data-hub="daily-stats"]')?.addEventListener('click', () => {
    callbacks.onOpenDailyStats();
  });
  container.querySelector('[data-hub="daily-stats-tile"]')?.addEventListener('click', () => {
    callbacks.onOpenDailyStats();
  });
  container.querySelector('[data-hub="mute"]')?.addEventListener('click', () => {
    callbacks.onToggleMute();
  });
  container.querySelector('[data-hub="notebook"]')?.addEventListener('click', () => {
    callbacks.onOpenNotebook();
  });
  container.querySelector('[data-hub="badges"]')?.addEventListener('click', () => {
    callbacks.onOpenBadges();
  });
  container.querySelector('[data-hub="badges-inline"]')?.addEventListener('click', () => {
    callbacks.onOpenBadges();
  });
  container.querySelector('[data-hub="backup"]')?.addEventListener('click', () => {
    callbacks.onOpenBackup();
  });
  container.querySelector('[data-hub="track-A"]')?.addEventListener('click', () => {
    callbacks.onChangeTrack('A');
  });
  container.querySelector('[data-hub="track-B"]')?.addEventListener('click', () => {
    callbacks.onChangeTrack('B');
  });
  container.querySelector('[data-hub="track-C"]')?.addEventListener('click', () => {
    callbacks.onChangeTrack('C');
  });
  container.querySelector('[data-hub="toggle-bridge"]')?.addEventListener('click', () => {
    callbacks.onToggleBridge(!metrics.includeBridge);
  });
  container.querySelector('[data-hub="toggle-cn-hints"]')?.addEventListener('click', () => {
    callbacks.onToggleCnHints(!metrics.showCnGlossInStage2);
  });

  if (hubUiMode === 'pixel') {
    bindPixelCampusMapEvents(container, {
      metrics,
      nextEpisode,
      onSelectCase: (caseId) => callbacks.onStartEpisode(caseId),
      onStartEndless: (targetId) => callbacks.onStartEpisode(targetId),
      onOpenReview: () => callbacks.onOpenReview(),
      onOpenBlossom: () => callbacks.onOpenBlossom(),
      onSwitchToClassic: () => {
        renderCampusHub(container, data, callbacks);
        container.querySelector<HTMLButtonElement>('[data-hub="toggle-ui-pixel"]')?.focus({ preventScroll: true });
      },
    });
  } else {
    container.querySelectorAll<HTMLButtonElement>('[data-hub-case]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const caseId = btn.dataset.hubCase;
        if (caseId && !btn.disabled) {
          callbacks.onStartEpisode(caseId);
        }
      });
    });
    container.querySelector('[data-hub="toggle-ui-pixel"]')?.addEventListener('click', () => {
      setHubUiMode('pixel');
      renderCampusHub(container, data, callbacks);
      container.querySelector<HTMLButtonElement>('[data-hub="toggle-ui-classic"]')?.focus({ preventScroll: true });
    });
  }
}
