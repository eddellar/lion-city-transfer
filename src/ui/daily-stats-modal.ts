import { GAME_CONFIG } from '../config';
import type {
  DailyStatsDaySummary,
  DailyStatsSnapshot,
  PriorityTier,
  VocabItem,
} from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTierTag(tier: PriorityTier): string {
  switch (tier) {
    case 'STEM_Math':
      return '📐 数学';
    case 'STEM_Physics':
      return '⚡ 物理';
    case 'STEM_Chem':
      return '🧪 化学';
    case 'STEM_Lab':
      return '📋 实验';
    default:
      return tier;
  }
}

function heatLevel(uniqueWords: number, goal: number): number {
  if (uniqueWords <= 0) return 0;
  const ratio = uniqueWords / Math.max(1, goal);
  if (ratio >= 1) return 4;
  if (ratio >= 0.6) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

export interface DailyStatsModalCallbacks {
  getSnapshot: () => DailyStatsSnapshot;
  bankById: Map<string, VocabItem>;
  onChangeGoal: (goal: number) => Promise<void> | void;
  onPlayAudio: (wordId: string, headword: string) => void;
  onOpenReview?: () => void;
  onClose: () => void;
}

/**
 * Interactive Daily Vocabulary Recitation Statistics Modal (每日背诵单词统计).
 * Displays:
 * - Today's unique words recited vs editable daily goal (new + reviewed + manual spelling + accuracy + minutes)
 * - 4 aggregate KPIs (current/longest streak, 7-day total & daily average, single-day record, 30-day total & active days)
 * - Clickable 14-day stacked bar chart (new words + reviewed words + dashed daily goal line)
 * - Clickable 30-day check-in calendar heatmap
 * - Selected-day word list with UK audio replay
 */
export class DailyStatsModal {
  readonly element: HTMLElement;
  private readonly callbacks: DailyStatsModalCallbacks;
  private selectedDate: string;
  private readonly onKeyBound: (e: KeyboardEvent) => void;

  constructor(callbacks: DailyStatsModalCallbacks) {
    this.callbacks = callbacks;
    const initial = callbacks.getSnapshot();
    this.selectedDate = initial.today.date;

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', '每日背诵单词统计');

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

    this.render();
  }

  private render(): void {
    const snap = this.callbacks.getSnapshot();
    const today = snap.today;
    const selectedDay: DailyStatsDaySummary =
      snap.last30Days.find((d) => d.date === this.selectedDate) ?? today;
    this.selectedDate = selectedDay.date;

    const goalPresets = GAME_CONFIG.dailyStats.goalPresets;
    const goalChipsHtml = goalPresets
      .map(
        (g) => `
          <button
            type="button"
            class="dstats-goal-chip ${snap.dailyGoal === g ? 'is-active' : ''}"
            data-dstats-goal="${g}"
            aria-pressed="${snap.dailyGoal === g}"
          >${g} 词</button>
        `,
      )
      .join('');

    const remainingToGoal = Math.max(0, snap.dailyGoal - today.uniqueWords);
    const heroStatusPill = today.goalReached
      ? `<span class="pill pill-emerald">🎉 今日背词目标已达成！</span>`
      : today.uniqueWords > 0
        ? `<span class="pill pill-gold">还差 ${remainingToGoal} 词达成今日目标</span>`
        : `<span class="pill pill-sky">开始一集案件或复习即可点亮今日打卡</span>`;

    // 14-day stacked bar chart scale
    const max14 = Math.max(
      snap.dailyGoal,
      ...snap.last14Days.map((d) => d.uniqueWords),
      10,
    );
    const goalLinePct = Math.min(96, Math.max(8, Math.round((snap.dailyGoal / max14) * 100)));

    const bars14Html = snap.last14Days
      .map((d) => {
        const totalPct = Math.round((d.uniqueWords / max14) * 100);
        const newPct = d.uniqueWords > 0 ? Math.round((d.newWords / max14) * 100) : 0;
        const revPct = Math.max(0, totalPct - newPct);
        const isSel = d.date === selectedDay.date;
        const label = d.isToday ? '今天' : d.shortLabel;
        return `
          <button
            type="button"
            class="dstats-bar-col ${isSel ? 'is-selected' : ''} ${d.goalReached ? 'is-goal' : ''}"
            data-dstats-day="${escapeHtml(d.date)}"
            aria-pressed="${isSel}"
            title="${escapeHtml(d.date)} (${d.weekdayCn})：共背 ${d.uniqueWords} 词（新学 ${d.newWords} · 复习 ${d.reviewedWords}）"
          >
            <span class="dstats-bar-val">${d.uniqueWords > 0 ? d.uniqueWords : ''}</span>
            <span class="dstats-bar-track">
              <span class="dstats-bar-stack" style="height:${d.uniqueWords > 0 ? Math.max(6, totalPct) : 0}%">
                ${revPct > 0 ? `<span class="dstats-seg-rev" style="flex:${Math.max(1, d.reviewedWords)}"></span>` : ''}
                ${newPct > 0 ? `<span class="dstats-seg-new" style="flex:${Math.max(1, d.newWords)}"></span>` : ''}
              </span>
            </span>
            <span class="dstats-bar-date">${escapeHtml(label)}</span>
          </button>
        `;
      })
      .join('');

    const heat30Html = snap.last30Days
      .map((d) => {
        const lvl = heatLevel(d.uniqueWords, snap.dailyGoal);
        const isSel = d.date === selectedDay.date;
        return `
          <button
            type="button"
            class="dstats-heat-cell lvl-${lvl} ${isSel ? 'is-selected' : ''} ${d.isToday ? 'is-today' : ''}"
            data-dstats-day="${escapeHtml(d.date)}"
            aria-pressed="${isSel}"
            title="${escapeHtml(d.date)} (${d.weekdayCn})：${d.uniqueWords} 词（新学 ${d.newWords} + 复习 ${d.reviewedWords}）"
          >
            <span class="dstats-heat-day">${d.shortLabel.split('/')[1]}</span>
            <span class="dstats-heat-num">${d.uniqueWords > 0 ? d.uniqueWords : '·'}</span>
          </button>
        `;
      })
      .join('');

    const selectedWordsHtml = this.buildSelectedDayWordsHtml(selectedDay);
    const bestDayText = snap.bestDay
      ? `${snap.bestDay.uniqueWords} 词`
      : '0 词';
    const bestDaySub = snap.bestDay
      ? `最佳日 ${snap.bestDay.date.slice(5)}`
      : '等你刷新首个纪录';

    this.element.innerHTML = `
      <div class="modal-card is-wide dstats-modal-card" data-dstats="panel">
        <div class="modal-header">
          <div>
            <span class="pill pill-sky">Daily Vocabulary Tracker &middot; 每日打卡</span>
            <h2 class="modal-title" style="margin-top:5px">📊 每日背诵单词统计</h2>
            <p class="modal-sub">自动汇总剧情闯关与图书馆复习（翻牌 / 全拼听写 / 测验 / 磨耳朵）的每日去重背词数。</p>
          </div>
          <button type="button" class="btn btn-sm" data-dstats="close" aria-label="关闭每日统计">✕</button>
        </div>

        <section class="dstats-hero-card" aria-label="今日背词进度">
          <div class="dstats-hero-top">
            <div class="dstats-hero-main">
              <div class="dstats-hero-count-row">
                <span class="dstats-hero-big" data-dstats="today-unique">${today.uniqueWords}</span>
                <span class="dstats-hero-slash">/ ${snap.dailyGoal} 词</span>
                ${heroStatusPill}
              </div>
              <div class="dstats-progress-track" role="progressbar" aria-valuenow="${today.goalProgressPct}" aria-valuemin="0" aria-valuemax="100" aria-label="今日背词目标进度">
                <div class="dstats-progress-fill ${today.goalReached ? 'is-complete' : ''}" style="width:${today.goalProgressPct}%"></div>
              </div>
              <div class="dstats-today-pills">
                <span class="pill pill-sky">🆕 新学 ${today.newWords} 词</span>
                <span class="pill pill-emerald">🔁 复习 ${today.reviewedWords} 词</span>
                <span class="pill pill-gold">⌨️ 全拼通过 ${today.spelledWords} 词</span>
                <span class="pill pill-ink">🎯 正确率 ${today.attempts > 0 ? `${today.accuracyPct}%` : '--'}</span>
                <span class="pill pill-ink">⏱ ${today.studyMinutes > 0 ? `${today.studyMinutes} 分钟` : '<1 分钟'}</span>
                <span class="pill pill-ink">📖 英语 ${today.englishWords} · 🔬 理科 ${today.stemWords}</span>
              </div>
            </div>

            <div class="dstats-goal-box">
              <div class="dstats-goal-label">每日目标词数</div>
              <div class="dstats-goal-chips" role="group" aria-label="调整每日背词目标">
                ${goalChipsHtml}
              </div>
              ${
                this.callbacks.onOpenReview
                  ? `<button type="button" class="btn btn-review-hero btn-sm" style="margin-top:8px;width:100%" data-dstats="go-review">📚 去图书馆复习巩固</button>`
                  : ''
              }
            </div>
          </div>
        </section>

        <section class="dstats-kpi-grid" aria-label="阶段背词汇总指标">
          <div class="dstats-kpi-tile">
            <div class="dstats-kpi-val" style="color:var(--crimson)">${snap.currentStreakDays} 天 🔥</div>
            <div class="dstats-kpi-lbl">当前连续打卡 &middot; 最长 ${snap.longestStreakDays} 天</div>
          </div>
          <div class="dstats-kpi-tile">
            <div class="dstats-kpi-val" style="color:#0284C7">${snap.weekTotalWords} 词</div>
            <div class="dstats-kpi-lbl">近 7 天累计 &middot; 日均 ${snap.avgDailyWords7d} 词</div>
          </div>
          <div class="dstats-kpi-tile">
            <div class="dstats-kpi-val" style="color:#059669">${bestDayText}</div>
            <div class="dstats-kpi-lbl">单日最高纪录 &middot; ${escapeHtml(bestDaySub)}</div>
          </div>
          <div class="dstats-kpi-tile">
            <div class="dstats-kpi-val" style="color:#D97706">${snap.totalActiveDays} 天</div>
            <div class="dstats-kpi-lbl">累计打卡 &middot; 近 30 天共 ${snap.monthTotalWords} 词</div>
          </div>
        </section>

        <section class="dstats-section-box" aria-label="近 14 天每日背词趋势">
          <div class="dstats-section-head">
            <h3>📈 近 14 天每日背词柱状图</h3>
            <div class="dstats-legend">
              <span><i class="dstats-dot is-new"></i>新学</span>
              <span><i class="dstats-dot is-rev"></i>复习</span>
              <span><i class="dstats-dot is-goal"></i>目标 ${snap.dailyGoal} 词</span>
            </div>
          </div>
          <div class="dstats-chart-wrap" data-dstats="chart-14d">
            <div class="dstats-goal-line" style="bottom:calc(22px + ${goalLinePct} * 0.01 * (100% - 42px))">
              <span>目标 ${snap.dailyGoal}</span>
            </div>
            <div class="dstats-bars-row">
              ${bars14Html}
            </div>
          </div>
        </section>

        <section class="dstats-section-box" aria-label="近 30 天打卡日历">
          <div class="dstats-section-head">
            <h3>📅 近 30 天背词日历（点击任意日期查看当日词单）</h3>
            <span class="dstats-sub-note">已累计掌握 ${snap.totalUniqueLearned} / ${snap.totalBankItems.toLocaleString()} 词（考前锁定 ${snap.totalExamLocked}）</span>
          </div>
          <div class="dstats-heat-grid" data-dstats="calendar-30d">
            ${heat30Html}
          </div>
        </section>

        <section class="dstats-section-box" aria-label="选中日期背词明细" data-dstats="day-detail">
          <div class="dstats-section-head">
            <h3>
              🗂️ ${escapeHtml(selectedDay.date)}（${selectedDay.weekdayCn}${selectedDay.isToday ? ' · 今天' : ''}）背词明细
            </h3>
            <span class="pill ${selectedDay.goalReached ? 'pill-emerald' : 'pill-ink'}">
              共 ${selectedDay.uniqueWords} 词 · 新学 ${selectedDay.newWords} · 复习 ${selectedDay.reviewedWords} · 全拼 ${selectedDay.spelledWords}
            </span>
          </div>
          <div class="dstats-word-list">
            ${selectedWordsHtml}
          </div>
        </section>

        <div class="modal-actions">
          <button type="button" class="btn btn-gold" data-dstats="close-btn">完成查看</button>
        </div>
      </div>
    `;

    this.element.querySelector('[data-dstats="close"]')?.addEventListener('click', () => this.close());
    this.element.querySelector('[data-dstats="close-btn"]')?.addEventListener('click', () => this.close());

    this.element.querySelector('[data-dstats="go-review"]')?.addEventListener('click', () => {
      const goReview = this.callbacks.onOpenReview;
      this.close();
      goReview?.();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-dstats-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const g = Number(btn.dataset.dstatsGoal);
        if (!Number.isFinite(g) || g <= 0) return;
        await this.callbacks.onChangeGoal(g);
        this.render();
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-dstats-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const date = btn.dataset.dstatsDay;
        if (!date) return;
        this.selectedDate = date;
        this.render();
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-dstats-audio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.dstatsAudio;
        const word = btn.dataset.dstatsWord;
        if (wid && word) this.callbacks.onPlayAudio(wid, word);
      });
    });
  }

  private buildSelectedDayWordsHtml(day: DailyStatsDaySummary): string {
    const newSet = new Set(day.newWordIds);
    const spelledSet = new Set(day.spelledWordIds);
    const combinedIds = [...day.newWordIds, ...day.reviewedWordIds];

    if (combinedIds.length === 0) {
      return `
        <div class="dstats-empty-note">
          ${day.isToday ? '今天还没有背诵记录，点击主页「开始案件」或「图书馆复习」即可实时累计！' : '当天暂无背诵单词记录。'}
        </div>
      `;
    }

    const shown = combinedIds.slice(0, 60);
    const rows = shown
      .map((id) => {
        const item = this.callbacks.bankById.get(id);
        const headword = item?.headword ?? id;
        const ipa = item?.uk_ipa ?? '';
        const cn = item?.cn_gloss ?? '';
        const tierLabel = item ? formatTierTag(item.tier) : '';
        const isNew = newSet.has(id);
        const isSpelled = spelledSet.has(id);
        return `
          <div class="dstats-word-row">
            <div class="dstats-word-main">
              <div class="dstats-word-top">
                <strong>${escapeHtml(headword)}</strong>
                ${ipa ? `<span class="ipa" style="color:var(--sky);font-size:0.78rem">${escapeHtml(ipa)}</span>` : ''}
                ${tierLabel ? `<span class="pill pill-ink" style="font-size:0.66rem;padding:1px 6px">${escapeHtml(tierLabel)}</span>` : ''}
                <span class="pill ${isNew ? 'pill-sky' : 'pill-emerald'}" style="font-size:0.66rem;padding:1px 6px">${isNew ? '新学' : '复习'}</span>
                ${isSpelled ? `<span class="pill pill-gold" style="font-size:0.66rem;padding:1px 6px">全拼 ✓</span>` : ''}
              </div>
              ${cn ? `<div class="dstats-word-gloss">${escapeHtml(cn)}</div>` : ''}
            </div>
            <button type="button" class="btn btn-sm" data-dstats-audio="${escapeHtml(id)}" data-dstats-word="${escapeHtml(headword)}" aria-label="播放 ${escapeHtml(headword)} 英式发音">🔊</button>
          </div>
        `;
      })
      .join('');

    const moreNote =
      combinedIds.length > shown.length
        ? `<div class="dstats-more-note">当日共背诵 ${combinedIds.length} 词，已展示前 ${shown.length} 词。</div>`
        : '';

    return rows + moreNote;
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
