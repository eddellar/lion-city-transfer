import { renderCharacterSvg } from '../art/characters-svg';
import { renderSceneSvg } from '../art/scenes-svg';
import type { AudioEngine } from '../engine/audio';
import {
  buildProgressiveSpellingMask,
  countRevealableLetters,
  gradeManualSpelling,
} from '../engine/spelling-diff';
import type { ReviewController } from '../game/review-controller';
import { CHARACTERS } from '../story/characters';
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
import type {
  CharacterId,
  FlashcardRating,
  FlashcardView,
  GamePrompt,
  LearnedWordSearchEntry,
  ManualSpellingGrade,
  PriorityTier,
  ReviewBucket,
  ReviewFilter,
  ReviewOverview,
  ReviewQuizMode,
  ReviewQuizResult,
  ReviewSessionSummary,
  ReviewSubject,
  SpellingCardView,
  UkUsVariantsData,
  VocabItem,
} from '../types';
import { getBgmPresetShortLabel } from './overlays';

export type ReviewTabId = 'flashcards' | 'spelling' | 'quiz' | 'audio' | 'notebook';

export interface ReviewCenterCallbacks {
  onReturnHub: () => void;
  onToggleMute: () => void;
  onToggleBgm: () => void;
  onOpenDailyStats?: () => void;
  onNotify: (msg: string) => void;
}

interface SpotlightSpellingState {
  item: VocabItem;
  blindAudioOnly: boolean;
  hintRevealCount: number;
  maxHintLetters: number;
  awaitingContinue: boolean;
  lastGrade: ManualSpellingGrade | null;
}

interface SpotlightFlashcardState {
  item: VocabItem;
  flipped: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function speakerSvg(size = 16): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
}

function formatTierLabel(tier: PriorityTier): string {
  switch (tier) {
    case 'STEM_Math':
      return '📐 数学';
    case 'STEM_Physics':
      return '⚡ 物理';
    case 'STEM_Chem':
      return '🧪 化学';
    case 'STEM_Lab':
      return '📋 实验';
    case 'Bridge':
      return 'Bridge';
    default:
      return tier;
  }
}

function formatSentenceWithBlank(
  sentence: string,
  revealedAnswer?: string,
  maskWord = false,
): string {
  const escaped = escapeHtml(sentence);
  const maskAttr = maskWord ? ' data-remediation-mask="word"' : '';
  const replacement = revealedAnswer
    ? `<span class="review-blank-filled"${maskAttr}>${escapeHtml(revealedAnswer)}</span>`
    : `<span class="review-blank-gap">______</span>`;
  return escaped.replace(/_{3,}/g, replacement);
}

const BUCKET_META: Array<{ id: ReviewBucket; label: string; shortDesc: string }> = [
  { id: 'today', label: '今日刚学', shortDesc: '今天新学或复习过的词汇' },
  { id: 'due', label: '到期快忘', shortDesc: 'FSRS 记忆曲线预测即将遗忘' },
  { id: 'missed', label: '历史错词', shortDesc: '答错过或标记为顽固词的词条' },
  { id: 'all_learned', label: '全部已学', shortDesc: '所有已经解锁学过的词条' },
  { id: 'locked', label: '已稳固', shortDesc: '已达到考前锁定标准的词汇' },
];

const SUBJECT_META: Array<{ id: ReviewSubject; icon: string; label: string }> = [
  { id: 'all', icon: '🌐', label: '全部' },
  { id: 'english', icon: '📖', label: '英语' },
  { id: 'math', icon: '📐', label: '数学' },
  { id: 'physics', icon: '⚡', label: '物理' },
  { id: 'chem', icon: '🧪', label: '化学' },
  { id: 'lab', icon: '📋', label: '实验' },
];

const LIMIT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 10, label: '10 词' },
  { value: 20, label: '20 词' },
  { value: 30, label: '30 词' },
  { value: 0, label: '全部' },
];

const QUIZ_MODE_META: Array<{ id: ReviewQuizMode; label: string; sub: string }> = [
  { id: 'mixed', label: '综合混合', sub: '听辨+语境+拼写' },
  { id: 'listening', label: '英式听音', sub: 'Paper 3 听音辨词' },
  { id: 'cloze_iyow', label: '语境改写', sub: 'Paper 2 Cloze/IYOW' },
  { id: 'spelling_trap', label: '易混陷阱', sub: 'BrE 拼写+近义区分' },
];

export class ReviewCenterView {
  readonly element: HTMLElement;

  private readonly reviewController: ReviewController;
  private readonly audio: AudioEngine;
  private readonly ukUsVariants: UkUsVariantsData;
  private readonly callbacks: ReviewCenterCallbacks;

  private activeTab: ReviewTabId = 'flashcards';
  private bucket: ReviewBucket = 'due';
  private subject: ReviewSubject = 'all';
  private limit = 20;
  private warmupActive = false;

  // Tab 1: Flashcards
  private fcBlindAudio = false;
  private fcCard: FlashcardView | null = null;
  private fcSummary: ReviewSessionSummary | null = null;
  private spotlightFc: SpotlightFlashcardState | null = null;

  // Tab 2: Full Manual Spelling Dictation
  private spellBlindAudio = false;
  private spellCard: SpellingCardView | null = null;
  private spellSummary: ReviewSessionSummary | null = null;
  private spellUsedHintOnLast = false;
  private spellAllowKeyAdvanceAfter = 0;
  private spellRemediationPassed = false;
  private spotlightSpell: SpotlightSpellingState | null = null;

  // Tab 3: Focused No-Story Quiz
  private quizMode: ReviewQuizMode = 'mixed';
  private quizPrompt: GamePrompt | null = null;
  private quizLastResult: ReviewQuizResult | null = null;
  private quizPickedChoiceId: string | undefined = undefined;
  private quizLastTypedRaw = '';
  private quizRemediationPassed = false;
  private quizUsedHint = false;
  private quizHintText = '';
  private quizSummary: ReviewSessionSummary | null = null;
  private quizAllowKeyAdvanceAfter = 0;
  private quizManualFullSpell = false;
  private quizUsedTileStack: number[] = [];

  // Tab 4: UK Audio Immersion Player
  private audioPlaylist: VocabItem[] = [];
  private audioIsWarmup = false;
  private audioIndex = 0;
  private audioPlaying = false;
  private audioRepeats: 1 | 2 = 2;
  private audioSpeed: 0.85 | 1.0 = 0.85;
  private audioShuffled = false;
  private audioListenFirst = true;
  private audioRevealDetails = false;
  private audioStatusText = '准备就绪 · 点击开始播放英式磨耳朵连播';
  private audioRunToken = 0;
  private audioSleepTimer: number | null = null;
  private audioSleepResolve: (() => void) | null = null;
  private audioListenedIds = new Set<string>();
  private audioSessionStartedAt = 0;
  private audioSummary: ReviewSessionSummary | null = null;

  // Tab 5: Searchable Learned Word Notebook
  private searchQuery = '';

  constructor(deps: {
    reviewController: ReviewController;
    audio: AudioEngine;
    ukUsVariants: UkUsVariantsData;
    callbacks: ReviewCenterCallbacks;
    initialTab?: ReviewTabId;
  }) {
    this.reviewController = deps.reviewController;
    this.audio = deps.audio;
    this.ukUsVariants = deps.ukUsVariants;
    this.callbacks = deps.callbacks;
    if (deps.initialTab) {
      this.activeTab = deps.initialTab;
    }

    // Smart initial bucket selection so students with learned words land right on active items
    const overview = this.reviewController.getReviewOverview();
    if (overview.dueNowCount > 0) {
      this.bucket = 'due';
    } else if (overview.todayLearnedCount > 0) {
      this.bucket = 'today';
    } else if (overview.missedOrLeechCount > 0) {
      this.bucket = 'missed';
    } else if (overview.totalLearned > 0) {
      this.bucket = 'all_learned';
    } else {
      this.bucket = 'due';
    }

    this.element = document.createElement('div');
    this.element.className = 'review-screen';

    this.initTabData(false);
    this.render();
  }

  openTab(tab: ReviewTabId): void {
    if (this.activeTab === tab) return;
    this.stopAudioLoop();
    this.spotlightSpell = null;
    this.spotlightFc = null;
    this.activeTab = tab;
    this.warmupActive = false;
    this.initTabData(false);
    this.render();
  }

  syncAudioPills(): void {
    const muteBtn = this.element.querySelector<HTMLButtonElement>('[data-review="mute"]');
    const bgmBtn = this.element.querySelector<HTMLButtonElement>('[data-review="bgm"]');
    if (muteBtn) {
      const m = this.audio.isMuted();
      muteBtn.className = `hud-pill-btn ${m ? 'is-muted' : 'is-on'}`;
      muteBtn.setAttribute('aria-pressed', String(!m));
      muteBtn.textContent = m ? '🔇 静音' : '🔊 语音开';
    }
    if (bgmBtn) {
      const preset = this.audio.getBgmPreset();
      const off = preset === 'off' || this.audio.isBgmMuted();
      bgmBtn.className = `hud-pill-btn ${off ? 'is-muted' : 'is-on'}`;
      bgmBtn.setAttribute('aria-pressed', String(!off));
      bgmBtn.textContent = getBgmPresetShortLabel(preset);
    }
    const statsBtn = this.element.querySelector<HTMLButtonElement>('[data-review="daily-stats"]');
    if (statsBtn) {
      const todaySnap = this.reviewController.getDailyStatsSnapshot();
      statsBtn.textContent = `📊 今日 ${todaySnap.today.uniqueWords} 词`;
    }
  }

  private buildCurrentFilter(allowWarmup = this.warmupActive): ReviewFilter {
    return {
      bucket: this.bucket,
      subject: this.subject,
      limit: this.limit > 0 ? this.limit : undefined,
      shuffle: this.activeTab === 'audio' ? this.audioShuffled : false,
      allowWarmupPreview: allowWarmup,
    };
  }

  private getBucketCountForSubject(overview: ReviewOverview, bucket: ReviewBucket): number {
    const st = overview.bySubject[this.subject];
    switch (bucket) {
      case 'today':
        return st.today;
      case 'due':
        return st.due;
      case 'missed':
        return st.missed;
      case 'all_learned':
        return st.learned;
      case 'locked':
        return st.locked;
    }
  }

  private pickLibraryGuide(): { id: CharacterId; blurbCn: string; blurbEn: string } {
    if (this.subject === 'math' || this.subject === 'physics') {
      return {
        id: 'weilin',
        blurbCn: '数理化英文词最怕只眼熟不会拼！来图书馆静下心全拼一遍，上课时听老师讲题直接秒懂。',
        blurbEn: 'Master STEM terms calmly here — hear UK pronunciation and lock exact spelling!',
      };
    }
    if (this.subject === 'chem' || this.subject === 'lab') {
      return {
        id: 'aisha',
        blurbCn: '实验指令词和化学名词我帮你整理好了！没有倒计时催促，按自己的节奏慢慢消化。',
        blurbEn: 'No countdown timers in the library — take your time with flashcards, spelling & audio.',
      };
    }
    if (this.activeTab === 'spelling') {
      return {
        id: 'mstan',
        blurbCn: '红笔提示：全手动盲拼最考验真实记忆。拼错的字母我会用颜色标出来，看清楚再点下一题！',
        blurbEn: 'Full manual BrE spelling with letter-by-letter diff — zero rush, pure mastery.',
      };
    }
    return {
      id: 'mstan',
      blurbCn: '欢迎来到鱼尾狮中学自习室！这里只复习你学过的词，全程无倒计时，翻牌、全拼、磨耳朵随心切换。',
      blurbEn: 'Welcome to Merlion Library Study Hall — untimed review tailored to your FSRS memory curve.',
    };
  }

  private initTabData(allowWarmup: boolean): void {
    this.stopAudioLoop();
    clearRemediationBodyMask();
    this.reviewController.cancelActiveSession();
    this.warmupActive = allowWarmup;

    this.fcCard = null;
    this.fcSummary = null;
    this.spotlightFc = null;

    this.spellCard = null;
    this.spellSummary = null;
    this.spellUsedHintOnLast = false;
    this.spellRemediationPassed = false;
    this.spotlightSpell = null;

    this.quizPrompt = null;
    this.quizLastResult = null;
    this.quizPickedChoiceId = undefined;
    this.quizLastTypedRaw = '';
    this.quizRemediationPassed = false;
    this.quizUsedHint = false;
    this.quizHintText = '';
    this.quizSummary = null;
    this.quizUsedTileStack = [];

    this.audioSummary = null;
    this.audioListenedIds.clear();
    this.audioIndex = 0;
    this.audioRevealDetails = !this.audioListenFirst;
    this.audioStatusText = '准备就绪 · 点击开始播放英式磨耳朵连播';

    const filter = this.buildCurrentFilter(allowWarmup);

    if (this.activeTab === 'flashcards') {
      this.fcCard = this.reviewController.startFlashcardSession(filter);
      if (this.fcCard && !this.audio.isMuted()) {
        void this.audio.playWord(this.fcCard.item.id, this.fcCard.item.headword);
      }
    } else if (this.activeTab === 'spelling') {
      this.spellCard = this.reviewController.startSpellingSession(filter, {
        blindAudioOnly: this.spellBlindAudio,
      });
      if (this.spellCard && !this.audio.isMuted()) {
        void this.audio.playWord(this.spellCard.item.id, this.spellCard.item.headword);
      }
    } else if (this.activeTab === 'quiz') {
      this.quizPrompt = this.reviewController.startQuizSession(filter, this.quizMode);
      if (this.quizPrompt && !this.audio.isMuted() && (this.quizPrompt.stage === 1 || this.quizPrompt.audioOnly)) {
        void this.audio.playWord(this.quizPrompt.item.id, this.quizPrompt.item.headword);
      }
    } else if (this.activeTab === 'audio') {
      const res = this.reviewController.buildAudioPlaylist(filter);
      this.audioPlaylist = res.items;
      this.audioIsWarmup = res.isWarmupPreview;
      this.audioRevealDetails = !this.audioListenFirst;
    }
  }

  private render(): void {
    const overview = this.reviewController.getReviewOverview();
    const guide = this.pickLibraryGuide();
    const guideDef = CHARACTERS[guide.id];
    const muted = this.audio.isMuted();
    const bgmPreset = this.audio.getBgmPreset();
    const bgmOff = bgmPreset === 'off' || this.audio.isBgmMuted();

    const subjectPillsHtml = SUBJECT_META.map((s) => {
      const st = overview.bySubject[s.id];
      const active = this.subject === s.id;
      const pct = st.total > 0 ? Math.round((st.locked / st.total) * 100) : 0;
      return `
        <button
          type="button"
          class="review-subj-pill ${active ? 'is-active' : ''}"
          data-review-subject="${s.id}"
          aria-pressed="${active}"
          title="${escapeHtml(s.label)}：已学 ${st.learned} / ${st.total}，已稳固 ${st.locked} (${pct}%)"
        >
          <span>${s.icon} ${escapeHtml(s.label)}</span>
          <span class="review-subj-count">${st.learned}/${st.total}</span>
        </button>
      `;
    }).join('');

    const bucketChipsHtml = BUCKET_META.map((b) => {
      const cnt = this.getBucketCountForSubject(overview, b.id);
      const active = this.bucket === b.id;
      return `
        <button
          type="button"
          class="review-filter-chip ${active ? 'is-active' : ''}"
          data-review-bucket="${b.id}"
          aria-pressed="${active}"
          title="${escapeHtml(b.shortDesc)}"
        >
          <span>${escapeHtml(b.label)}</span>
          <span class="review-chip-badge">${cnt}</span>
        </button>
      `;
    }).join('');

    const limitChipsHtml = LIMIT_OPTIONS.map((opt) => {
      const active = this.limit === opt.value;
      return `
        <button
          type="button"
          class="review-limit-chip ${active ? 'is-active' : ''}"
          data-review-limit="${opt.value}"
          aria-pressed="${active}"
        >${escapeHtml(opt.label)}</button>
      `;
    }).join('');

    const tabs: Array<{ id: ReviewTabId; icon: string; label: string }> = [
      { id: 'flashcards', icon: '🃏', label: '翻牌回忆' },
      { id: 'spelling', icon: '✍️', label: '全拼听写' },
      { id: 'quiz', icon: '🎯', label: '专项测验' },
      { id: 'audio', icon: '🎧', label: '磨耳朵连播' },
      { id: 'notebook', icon: '📋', label: '词表证物本' },
    ];

    const tabsHtml = tabs
      .map(
        (t) => `
          <button
            type="button"
            role="tab"
            class="review-tab-btn ${this.activeTab === t.id ? 'is-active' : ''}"
            data-review-tab="${t.id}"
            aria-selected="${this.activeTab === t.id}"
          >
            <span aria-hidden="true">${t.icon}</span>
            <span>${escapeHtml(t.label)}</span>
          </button>
        `
      )
      .join('');

    const stageBodyHtml = this.buildActiveTabHtml(overview);
    const todaySnap = this.reviewController.getDailyStatsSnapshot();

    this.element.innerHTML = `
      <div class="review-backdrop" aria-hidden="true">
        ${renderSceneSvg('canteen')}
        <div class="review-backdrop-scrim"></div>
      </div>

      <div class="review-content">
        <header class="review-topbar">
          <div class="review-topbar-left">
            <button type="button" class="btn btn-sm review-back-btn" data-review="back-hub">
              &larr; 返回校园主页
            </button>
            <div class="review-title-block">
              <h1 class="review-title">📚 鱼尾狮图书馆 · 复习自习室</h1>
              <span class="pill pill-emerald">无倒计时 &middot; 自主掌控</span>
            </div>
          </div>
          <div class="review-topbar-right">
            <button type="button" class="hud-pill-btn is-stats-cta" data-review="daily-stats" title="查看每日背诵单词统计与打卡日历">
              📊 今日 ${todaySnap.today.uniqueWords} 词
            </button>
            <button type="button" class="hud-pill-btn ${bgmOff ? 'is-muted' : 'is-on'}" data-review="bgm" aria-pressed="${!bgmOff}" title="切换助学轻音乐（6 首全新轻音乐 / 关闭）">
              ${escapeHtml(getBgmPresetShortLabel(bgmPreset))}
            </button>
            <button type="button" class="hud-pill-btn ${muted ? 'is-muted' : 'is-on'}" data-review="mute" aria-pressed="${!muted}">
              ${muted ? '🔇 静音' : '🔊 语音开'}
            </button>
          </div>
        </header>

        <section class="review-top-band" aria-label="分科掌握度体检与图书馆向导">
          <div class="review-guide-mini">
            <div class="review-guide-avatar" aria-hidden="true">
              ${renderCharacterSvg(guide.id, 'happy', { uid: `review_guide_${guide.id}` })}
            </div>
            <div class="review-guide-copy">
              <div class="review-guide-speaker">${escapeHtml(guideDef.nameCn)} · ${escapeHtml(guideDef.roleCn)}</div>
              <p class="review-guide-cn">${escapeHtml(guide.blurbCn)}</p>
              <p class="review-guide-en">${escapeHtml(guide.blurbEn)}</p>
            </div>
          </div>

          <div class="review-health-grid" data-review="health-bar">
            <div class="review-health-tile is-emerald">
              <div class="review-health-num">${overview.examLockedCount}</div>
              <div class="review-health-lbl">已稳固 Exam-Locked</div>
            </div>
            <div class="review-health-tile is-sky">
              <div class="review-health-num">${overview.learningCount}</div>
              <div class="review-health-lbl">巩固中 Learning</div>
            </div>
            <div class="review-health-tile is-gold">
              <div class="review-health-num">${overview.dueNowCount}</div>
              <div class="review-health-lbl">今日到期 Due</div>
            </div>
            <div class="review-health-tile is-crimson">
              <div class="review-health-num">${overview.missedOrLeechCount}</div>
              <div class="review-health-lbl">顽固错词 Leeches</div>
            </div>
          </div>
        </section>

        <section class="review-filter-panel" aria-label="复习范围与学科筛选">
          <div class="review-filter-row">
            <span class="review-filter-label">分科体检</span>
            <div class="review-subj-pills" role="group" aria-label="按学科筛选">
              ${subjectPillsHtml}
            </div>
          </div>
          <div class="review-filter-row">
            <span class="review-filter-label">词汇范围</span>
            <div class="review-chip-group" role="group" aria-label="按复习桶筛选">
              ${bucketChipsHtml}
            </div>
            <div class="review-limit-group" role="group" aria-label="单次数量">
              <span class="review-filter-label-inline">数量</span>
              ${limitChipsHtml}
            </div>
          </div>
        </section>

        <nav class="review-tabs" role="tablist" aria-label="图书馆复习模式">
          ${tabsHtml}
        </nav>

        <main class="review-stage-panel" data-review="stage-panel">
          ${stageBodyHtml}
        </main>
      </div>
    `;

    this.wireChromeEvents();
    this.wireActiveTabEvents();
  }

  private buildEmptyWarmupCard(overview: ReviewOverview, modeLabel: string): string {
    const bucketName = BUCKET_META.find((b) => b.id === this.bucket)?.label ?? this.bucket;
    const subjName = SUBJECT_META.find((s) => s.id === this.subject)?.label ?? this.subject;
    const hasAnyLearned = overview.totalLearned > 0;
    const guide = this.pickLibraryGuide();
    return `
      <div class="review-empty-card" data-review="empty-state">
        <div class="review-empty-portrait" aria-hidden="true">
          ${renderCharacterSvg(guide.id, 'happy', { uid: 'review_empty_guide' })}
        </div>
        <div class="review-empty-body">
          <span class="pill pill-gold">当前筛选暂无已学词汇</span>
          <h2 class="review-empty-title">「${escapeHtml(subjName)} · ${escapeHtml(bucketName)}」目前有 0 个词条</h2>
          <p class="review-empty-desc">
            ${
              hasAnyLearned
                ? `你已经累计学过 <strong>${overview.totalLearned}</strong> 个词！可以切换到「全部已学」，或先用 10 词预热包立即体验「${escapeHtml(modeLabel)}」。`
                : `你刚来到鱼尾狮中学，还没有解锁案件词条。可以直接体验 10 词预热复习包，提前试玩「${escapeHtml(modeLabel)}」！`
            }
          </p>
          <div class="review-empty-actions">
            <button type="button" class="btn btn-hero review-cta-52" data-review="start-warmup">
              ✨ 体验 10 词预热复习
            </button>
            ${
              hasAnyLearned && (this.bucket !== 'all_learned' || this.subject !== 'all')
                ? `<button type="button" class="btn btn-lg review-cta-52" data-review="switch-all-learned">📚 切换到「全部已学 (${overview.totalLearned})」</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;
  }

  private buildSessionSummaryCard(summary: ReviewSessionSummary): string {
    const modeTitle =
      summary.mode === 'flashcards'
        ? '翻牌主动回忆完成！'
        : summary.mode === 'spelling'
          ? '全拼听写特训完成！'
          : summary.mode === 'quiz'
            ? '专项测验完成！'
            : '英音磨耳朵完成！';
    const accPct = Math.round(summary.accuracy * 100);
    const partnerDef = CHARACTERS[summary.partnerId];
    const badgesHtml =
      summary.newlyUnlockedBadges.length > 0
        ? `
          <div class="review-summary-badges">
            <div class="review-summary-subhead">🏅 新解锁徽章</div>
            <div class="review-badge-chips">
              ${summary.newlyUnlockedBadges
                .map(
                  (b) => `
                    <div class="review-badge-chip">
                      <span>${escapeHtml(b.icon)}</span>
                      <strong>${escapeHtml(b.titleCn)}</strong>
                      <span class="pill pill-gold">+${b.rewardCoins} 🪙</span>
                    </div>
                  `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const dailySnap = this.reviewController.getDailyStatsSnapshot();
    const dailyBannerHtml = `
      <div class="redpen-section" style="background:${dailySnap.today.goalReached ? '#ECFDF5' : '#F0F9FF'};border-color:${dailySnap.today.goalReached ? '#10B981' : '#0284C7'};margin-top:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <strong style="font-size:0.86rem;color:var(--ink)">📊 今日累计已背诵 ${dailySnap.today.uniqueWords} / ${dailySnap.dailyGoal} 词</strong>
          <span class="pill ${dailySnap.today.goalReached ? 'pill-emerald' : 'pill-sky'}" style="font-size:0.72rem">
            ${dailySnap.today.goalReached ? '🎉 今日目标达成' : `新学 ${dailySnap.today.newWords} · 复习 ${dailySnap.today.reviewedWords}`}
          </span>
        </div>
      </div>
    `;

    return `
      <div class="review-summary-card" data-review="session-summary">
        <div class="review-summary-head">
          <div class="review-summary-portrait" aria-hidden="true">
            ${renderCharacterSvg(summary.partnerId, 'excited', { uid: 'review_sum_partner' })}
          </div>
          <div>
            <span class="pill pill-emerald">自习室打卡成功${summary.isWarmupPreview ? ' · 预热体验' : ''}</span>
            <h2 class="review-summary-title">${escapeHtml(modeTitle)}</h2>
            <p class="review-summary-sub">
              ${escapeHtml(partnerDef.nameCn)} 羁绊 +${summary.bondXpGained} XP${summary.bondLeveledUp ? `（升至 Lv.${summary.bondLevelAfter}！）` : ''} &middot; 校园币 +${summary.coinsEarned} 🪙
            </p>
          </div>
        </div>

        <div class="review-summary-stats">
          <div class="review-sum-tile">
            <div class="review-sum-num">${summary.totalUniqueWords}</div>
            <div class="review-sum-lbl">完成词汇数</div>
          </div>
          <div class="review-sum-tile">
            <div class="review-sum-num" style="color:#059669">${accPct}%</div>
            <div class="review-sum-lbl">本次准确度</div>
          </div>
          <div class="review-sum-tile">
            <div class="review-sum-num" style="color:#D97706">+${summary.coinsEarned} 🪙</div>
            <div class="review-sum-lbl">校园币奖励</div>
          </div>
          <div class="review-sum-tile">
            <div class="review-sum-num" style="color:#0284C7">${summary.spellingCorrectTotal}</div>
            <div class="review-sum-lbl">累计精准全拼</div>
          </div>
        </div>

        ${dailyBannerHtml}
        ${badgesHtml}

        <div class="review-summary-actions">
          <button type="button" class="btn btn-hero review-cta-52" data-review="restart-session">
            🔁 再来一轮复习
          </button>
          <button type="button" class="btn btn-lg review-cta-52" data-review="back-hub-inline">
            🏫 返回校园主页
          </button>
        </div>
      </div>
    `;
  }

  private buildActiveTabHtml(overview: ReviewOverview): string {
    if (this.activeTab === 'flashcards') return this.buildFlashcardsTabHtml(overview);
    if (this.activeTab === 'spelling') return this.buildSpellingTabHtml(overview);
    if (this.activeTab === 'quiz') return this.buildQuizTabHtml(overview);
    if (this.activeTab === 'audio') return this.buildAudioTabHtml(overview);
    return this.buildNotebookTabHtml(overview);
  }

  // =========================================================================
  // Tab 1: Active Recall Flashcards
  // =========================================================================

  private buildFlashcardsTabHtml(overview: ReviewOverview): string {
    if (this.fcSummary) return this.buildSessionSummaryCard(this.fcSummary);

    if (this.spotlightFc) {
      return this.buildSingleSpotlightFlashcardHtml(this.spotlightFc);
    }

    const card = this.fcCard;
    if (!card) {
      return this.buildEmptyWarmupCard(overview, '翻牌回忆');
    }

    const it = card.item;
    const pct = Math.round((card.completedCount / Math.max(1, card.totalUnique)) * 100);
    const confusables = it.confusable_distractors.slice(0, 3);

    return `
      <div class="flashcard-stage" data-fc="stage">
        <div class="review-session-toolbar">
          <div class="review-session-meta">
            <span class="pill pill-ink">第 ${Math.min(card.index, card.totalUnique)} / ${card.totalUnique} 词 · 队列剩 ${card.totalRemaining}</span>
            <span class="pill pill-sky">${escapeHtml(formatTierLabel(it.tier))} &middot; ${escapeHtml(it.cefr)}</span>
            ${card.isRetry ? `<span class="pill pill-crimson">🔁 错词重练</span>` : ''}
            ${card.isWarmupPreview ? `<span class="pill pill-gold">✨ 预热体验包</span>` : ''}
          </div>
          <div class="review-session-controls">
            <button
              type="button"
              class="review-toggle-btn ${this.fcBlindAudio ? 'is-on' : ''}"
              data-fc="blind-toggle"
              aria-pressed="${this.fcBlindAudio}"
            >
              🎧 纯听音盲测: ${this.fcBlindAudio ? 'ON' : 'OFF'}
            </button>
            <button type="button" class="btn btn-sm" data-fc="shuffle-restart" title="打乱顺序重新开始">
              🔀 洗牌重来
            </button>
          </div>
        </div>

        <div class="review-progress-bar" aria-hidden="true">
          <div class="review-progress-fill" style="width:${pct}%"></div>
        </div>

        <div class="flashcard-deck-wrap">
          <div
            class="flashcard-card ${card.flipped ? 'is-flipped' : ''}"
            data-fc="card"
            role="button"
            tabindex="0"
            aria-label="${card.flipped ? '卡片背面解析' : '点击翻开查看释义'}"
          >
            ${
              !card.flipped
                ? `
                  <div class="flashcard-face flashcard-front">
                    <div class="fc-face-kicker">${this.fcBlindAudio ? '🎧 听音盲测 · 先听英音回忆单词与中文意思' : '🃏 正面回忆 · 看到单词先想意思再翻面'}</div>
                    ${
                      this.fcBlindAudio
                        ? `
                          <div class="fc-blind-placeholder">
                            <div class="fc-blind-icon">🔊</div>
                            <div class="fc-blind-text">听完英式读音后，翻面核对拼写与释义</div>
                            <span class="pill pill-ink">${escapeHtml(it.pos)}</span>
                          </div>
                        `
                        : `
                          <h2 class="fc-headword">${escapeHtml(it.headword)}</h2>
                          <div class="fc-ipa-row">
                            <span class="fc-ipa">${escapeHtml(it.uk_ipa)}</span>
                            <span class="pill pill-sky">${escapeHtml(it.pos)}</span>
                          </div>
                        `
                    }
                    <div class="fc-audio-row">
                      <button type="button" class="btn btn-gold review-cta-52" data-fc="play-audio">
                        ${speakerSvg(18)} 播英音 (R)
                      </button>
                      <button type="button" class="btn review-cta-52" data-fc="play-slow">
                        🐢 0.85x 慢速
                      </button>
                    </div>
                    <div class="fc-flip-cue">👆 点击卡片或按 <span class="kbd desktop-only-kbd">Space</span> 翻面查看解析</div>
                  </div>
                `
                : `
                  <div class="flashcard-face flashcard-back">
                    <div class="fc-back-head">
                      <div>
                        <div class="fc-back-word-line">
                          <h2 class="fc-back-headword">${escapeHtml(it.headword)}</h2>
                          <span class="fc-ipa">${escapeHtml(it.uk_ipa)}</span>
                          <span class="pill pill-sky">${escapeHtml(it.pos)}</span>
                        </div>
                        <div class="fc-cn-gloss">${escapeHtml(it.cn_gloss)}</div>
                      </div>
                      <div class="fc-back-audio-btns">
                        <button type="button" class="btn btn-sm btn-gold" data-fc="play-audio">
                          ${speakerSvg(15)} 英音 (R)
                        </button>
                        <button type="button" class="btn btn-sm" data-fc="play-slow">
                          🐢 0.85x
                        </button>
                      </div>
                    </div>

                    <div class="fc-en-def">${escapeHtml(it.en_definition)}</div>

                    <div class="fc-cloze-box">
                      <div class="fc-box-label">O-Level 语境例句</div>
                      <p class="fc-cloze-text">${formatSentenceWithBlank(it.olevel_cloze.sentence, it.olevel_cloze.answer || it.headword)}</p>
                      ${
                        it.synonym_register_notes.paraphrase_bridge
                          ? `<p class="fc-bridge-text"><strong>Paper 2 改写：</strong>${escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</p>`
                          : ''
                      }
                      ${
                        it.uk_spelling_note
                          ? `<p class="fc-uk-note"><strong>英式拼写：</strong>${escapeHtml(it.uk_spelling_note)}</p>`
                          : ''
                      }
                    </div>

                    ${
                      confusables.length > 0
                        ? `
                          <div class="fc-confusable-row">
                            <span class="fc-box-label">易混区分：</span>
                            ${confusables
                              .map(
                                (c) =>
                                  `<span class="fc-conf-chip"><strong>${escapeHtml(c.word)}</strong> · ${escapeHtml(c.why_wrong)}</span>`
                              )
                              .join('')}
                          </div>
                        `
                        : ''
                    }
                  </div>
                `
            }
          </div>
        </div>

        ${
          card.flipped
            ? `
              <div class="fc-rating-row" data-fc="rating-row" role="group" aria-label="自评掌握程度">
                <button type="button" class="fc-rate-btn is-forgot" data-fc-rate="forgot">
                  <span class="fc-rate-main">😵 忘了 (1)</span>
                  <span class="fc-rate-sub">稍后 3–5 词后重练</span>
                </button>
                <button type="button" class="fc-rate-btn is-fuzzy" data-fc-rate="fuzzy">
                  <span class="fc-rate-main">🤔 模糊 (2)</span>
                  <span class="fc-rate-sub">缩短 FSRS 间隔</span>
                </button>
                <button type="button" class="fc-rate-btn is-solid" data-fc-rate="solid">
                  <span class="fc-rate-main">✅ 稳了 (3)</span>
                  <span class="fc-rate-sub">稳步延长记忆周期</span>
                </button>
              </div>
            `
            : `
              <div class="fc-front-action-row">
                <button type="button" class="btn btn-hero review-cta-52" data-fc="flip-btn">
                  翻开核对释义 &rarr; <span class="kbd desktop-only-kbd">Space</span>
                </button>
              </div>
            `
        }
      </div>
    `;
  }

  private buildSingleSpotlightFlashcardHtml(sp: SpotlightFlashcardState): string {
    const it = sp.item;
    return `
      <div class="flashcard-stage" data-fc="stage">
        <div class="review-session-toolbar">
          <div class="review-session-meta">
            <span class="pill pill-gold">🔍 词表单词速练</span>
            <span class="pill pill-sky">${escapeHtml(formatTierLabel(it.tier))} &middot; ${escapeHtml(it.cefr)}</span>
          </div>
          <div class="review-session-controls">
            <button type="button" class="btn btn-sm" data-fc="exit-spotlight">返回队列复习</button>
          </div>
        </div>
        <div class="flashcard-deck-wrap">
          <div class="flashcard-card ${sp.flipped ? 'is-flipped' : ''}" data-fc="spotlight-card" role="button" tabindex="0">
            ${
              !sp.flipped
                ? `
                  <div class="flashcard-face flashcard-front">
                    <div class="fc-face-kicker">🃏 定向闪卡 · 点击翻面核对</div>
                    <h2 class="fc-headword">${escapeHtml(it.headword)}</h2>
                    <div class="fc-ipa-row">
                      <span class="fc-ipa">${escapeHtml(it.uk_ipa)}</span>
                      <span class="pill pill-sky">${escapeHtml(it.pos)}</span>
                    </div>
                    <div class="fc-audio-row">
                      <button type="button" class="btn btn-gold review-cta-52" data-fc="play-audio">
                        ${speakerSvg(18)} 播英音 (R)
                      </button>
                    </div>
                  </div>
                `
                : `
                  <div class="flashcard-face flashcard-back">
                    <div class="fc-back-head">
                      <div>
                        <div class="fc-back-word-line">
                          <h2 class="fc-back-headword">${escapeHtml(it.headword)}</h2>
                          <span class="fc-ipa">${escapeHtml(it.uk_ipa)}</span>
                          <span class="pill pill-sky">${escapeHtml(it.pos)}</span>
                        </div>
                        <div class="fc-cn-gloss">${escapeHtml(it.cn_gloss)}</div>
                      </div>
                      <button type="button" class="btn btn-sm btn-gold" data-fc="play-audio">${speakerSvg(15)} 英音 (R)</button>
                    </div>
                    <div class="fc-en-def">${escapeHtml(it.en_definition)}</div>
                    <div class="fc-cloze-box">
                      <div class="fc-box-label">O-Level 语境例句</div>
                      <p class="fc-cloze-text">${formatSentenceWithBlank(it.olevel_cloze.sentence, it.olevel_cloze.answer || it.headword)}</p>
                    </div>
                  </div>
                `
            }
          </div>
        </div>
        <div class="fc-front-action-row">
          ${
            !sp.flipped
              ? `<button type="button" class="btn btn-hero review-cta-52" data-fc="spotlight-flip">翻开解析 (Space)</button>`
              : `
                <button type="button" class="btn btn-gold review-cta-52" data-fc="spotlight-to-spell">✍️ 立刻全拼默写这个词</button>
                <button type="button" class="btn btn-lg review-cta-52" data-fc="exit-spotlight">回到词表 / 队列</button>
              `
          }
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Tab 2: Full Manual Spelling Dictation (KEY FEATURE)
  // =========================================================================

  private buildSpellingDiffHtml(grade: ManualSpellingGrade, maskExpected = false): string {
    const segsHtml = grade.diffSegments
      .map((seg) => {
        const cls = `diff-seg diff-${seg.status}`;
        const title =
          seg.status === 'match'
            ? '拼写正确'
            : seg.status === 'wrong'
              ? '字母拼错'
              : seg.status === 'missing'
                ? '漏掉的字母'
                : '多输入的字母';
        return `<span class="${cls}" title="${title}">${escapeHtml(seg.text)}</span>`;
      })
      .join('');

    return `
      <div class="spelling-diff-box" data-spell="diff-box">
        <div class="spelling-diff-head">
          <span class="spelling-diff-label">逐字母核对 (LCS Diff)</span>
          <span class="spelling-diff-legend">
            <span class="diff-legend-dot is-match">绿=正确</span>
            <span class="diff-legend-dot is-wrong">红删=拼错/多字</span>
            <span class="diff-legend-dot is-missing">金底=漏字</span>
          </span>
        </div>
        <div class="spelling-diff-strip"${maskExpected ? ' data-remediation-mask="word"' : ''} aria-label="逐字母拼写对比">${segsHtml}</div>
        <div class="spelling-diff-compare">
          <span>你的输入：<code>${escapeHtml(grade.entered || '（空）')}</code></span>
          <span>新加坡英式标准：<strong${maskExpected ? ' data-remediation-mask="word"' : ''}>${escapeHtml(grade.expected)}</strong></span>
        </div>
      </div>
    `;
  }

  private buildSpellingTabHtml(overview: ReviewOverview): string {
    if (this.spellSummary) return this.buildSessionSummaryCard(this.spellSummary);

    const activeSpotlight = this.spotlightSpell;
    const card = this.spellCard;
    if (!activeSpotlight && !card) {
      return this.buildEmptyWarmupCard(overview, '全拼听写');
    }

    const it = activeSpotlight ? activeSpotlight.item : card!.item;
    const blind = activeSpotlight ? activeSpotlight.blindAudioOnly : card!.blindAudioOnly;
    const hintRevealCount = activeSpotlight ? activeSpotlight.hintRevealCount : card!.hintRevealCount;
    const maxHintLetters = activeSpotlight ? activeSpotlight.maxHintLetters : card!.maxHintLetters;
    const hintMask = activeSpotlight
      ? buildProgressiveSpellingMask(it.headword, activeSpotlight.hintRevealCount)
      : card!.hintMask;
    const awaitingContinue = activeSpotlight ? activeSpotlight.awaitingContinue : card!.awaitingContinue;
    const lastGrade = activeSpotlight ? activeSpotlight.lastGrade : card!.lastGrade;
    const isMiss = awaitingContinue && Boolean(lastGrade && !lastGrade.correct);

    const pct = card ? Math.round((card.completedCount / Math.max(1, card.totalUnique)) * 100) : 0;

    return `
      <div class="spelling-stage" data-spell="stage">
        <div class="review-session-toolbar">
          <div class="review-session-meta">
            ${
              activeSpotlight
                ? `<span class="pill pill-gold">🔍 词表单词全拼</span>`
                : `<span class="pill pill-ink">第 ${Math.min(card!.index, card!.totalUnique)} / ${card!.totalUnique} 词 · 队列剩 ${card!.totalRemaining}</span>`
            }
            <span class="pill pill-sky">${escapeHtml(formatTierLabel(it.tier))} &middot; ${escapeHtml(it.cefr)}</span>
            <span class="pill pill-emerald">累计精准全拼: ${overview.spellingCorrectTotal}</span>
            ${card?.isRetry ? `<span class="pill pill-crimson">🔁 错词重练</span>` : ''}
            ${card?.isWarmupPreview ? `<span class="pill pill-gold">✨ 预热体验包</span>` : ''}
          </div>
          <div class="review-session-controls">
            <button
              type="button"
              class="review-toggle-btn ${blind ? 'is-on' : ''}"
              data-spell="blind-toggle"
              aria-pressed="${blind}"
            >
              🎧 纯听音盲写 (Paper 3): ${blind ? 'ON' : 'OFF'}
            </button>
            ${
              activeSpotlight
                ? `<button type="button" class="btn btn-sm" data-spell="exit-spotlight">返回队列复习</button>`
                : ''
            }
          </div>
        </div>

        ${
          !activeSpotlight
            ? `<div class="review-progress-bar" aria-hidden="true"><div class="review-progress-fill" style="width:${pct}%"></div></div>`
            : ''
        }

        <div class="spelling-prompt-card">
          ${
            blind && !awaitingContinue
              ? `
                <div class="spelling-blind-banner">
                  <div class="spelling-blind-badge">🎧 Paper 3 纯听音盲写模式</div>
                  <p class="spelling-blind-sub">中文释义与例句已隐藏，请仔细聆听英式读音后从零完整拼写（提交后显示完整解析）</p>
                </div>
              `
              : `
                <div class="spelling-clue-header">
                  <span class="spelling-cn-gloss">${escapeHtml(it.cn_gloss)}</span>
                  <span class="pill pill-sky">${escapeHtml(it.pos)}</span>
                </div>
                <p class="spelling-en-def">${
                  isMiss
                    ? maskWordOccurrencesHtml(it.en_definition, [
                        it.headword,
                        it.olevel_cloze.answer,
                        ...(it.olevel_cloze.accepted_forms ?? []),
                      ])
                    : escapeHtml(it.en_definition)
                }</p>
                <p class="spelling-cloze-line">${formatSentenceWithBlank(
                  it.olevel_cloze.sentence,
                  awaitingContinue ? (it.olevel_cloze.answer || it.headword) : undefined,
                  isMiss,
                )}</p>
                ${isMiss ? buildRemediationSentenceCnHtml(it) : ''}
              `
          }

          <div class="spelling-tools-row">
            <button type="button" class="btn btn-gold" data-spell="play-normal" title="播放正常速度英式读音 (R)">
              ${speakerSvg(16)} 播英音 (R)
            </button>
            <button type="button" class="btn" data-spell="play-slow" title="0.85x 慢速清晰听写">
              🐢 0.85x 慢读
            </button>
            <button
              type="button"
              class="btn"
              data-spell="hint-btn"
              ${awaitingContinue || hintRevealCount >= maxHintLetters ? 'disabled' : ''}
              title="逐字母揭示首字母提示 (H)"
            >
              💡 首字母提示 (H)${hintRevealCount > 0 ? ` (${hintRevealCount}/${maxHintLetters})` : ''}
            </button>
          </div>

          ${
            hintRevealCount > 0
              ? `
                <div class="spelling-hint-mask" data-spell="hint-mask">
                  <span class="spelling-hint-mask-lbl">渐进字母提示：</span>
                  <code${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(hintMask)}</code>
                </div>
              `
              : ''
          }

          <form class="spelling-form" data-spell="form" autocomplete="off">
            <input
              type="text"
              class="review-spelling-input ${lastGrade ? (lastGrade.correct ? 'is-correct' : 'is-wrong') : ''}"
              data-spell="input"
              value="${lastGrade ? escapeHtml(lastGrade.entered) : ''}"
              placeholder="从零完整输入英式标准拼写 (BrE)..."
              autocomplete="off"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              enterkeyhint="done"
              aria-label="全手动输入英式英语单词拼写"
              ${awaitingContinue ? 'disabled' : ''}
            />
            <button
              type="submit"
              class="btn btn-hero review-cta-52"
              data-spell="submit-btn"
              ${awaitingContinue ? 'disabled' : ''}
            >
              提交拼写 <span class="kbd desktop-only-kbd">Enter</span>
            </button>
          </form>

          ${
            awaitingContinue && lastGrade
              ? this.buildSpellingResultCardHtml(it, lastGrade, Boolean(activeSpotlight))
              : ''
          }
        </div>
      </div>
    `;
  }

  private buildSpellingResultCardHtml(
    it: VocabItem,
    grade: ManualSpellingGrade,
    isSpotlight: boolean
  ): string {
    const isMiss = !grade.correct;
    const hasAme = Boolean(grade.softUsWarning);
    const toneCls = isMiss ? 'is-miss' : hasAme ? 'is-ame' : 'is-hit';

    let headline = '';
    if (grade.correct && !hasAme) {
      headline = this.spellUsedHintOnLast
        ? `✓ 拼写正确！（使用了字母提示，记为 FSRS Hard 巩固）`
        : `✓ 拼写完全精准！${isSpotlight ? '' : '（零提示通过 · 默写进度 +1）'}`;
    } else if (grade.correct && hasAme && grade.softUsWarning) {
      headline = `⚠ ${escapeHtml(grade.softUsWarning)}`;
    } else {
      headline = isSpotlight
        ? `✗ 拼写有偏差，对照下方红绿字母看清后手写巩固一次！`
        : `✗ 拼写有偏差 · 已排入稍后重练队列，先完成下方手写巩固解锁下一题！`;
    }

    const remediationBoxHtml = isMiss
      ? buildRemediationBoxHtml(it.headword, this.spellRemediationPassed)
      : '';

    return `
      <div class="spelling-result-card ${toneCls}" data-spell="result-card">
        <div class="spelling-result-headline">${headline}</div>
        ${this.buildSpellingDiffHtml(grade, isMiss)}

        <div class="spelling-word-summary">
          <div class="feedback-word-line">
            <strong class="feedback-headword"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(it.headword)}</strong>
            <span class="duel-ipa">${escapeHtml(it.uk_ipa)}</span>
            <span class="feedback-cn">${escapeHtml(it.cn_gloss)}</span>
          </div>
          <div class="feedback-detail">${
            isMiss
              ? maskWordOccurrencesHtml(it.en_definition, [
                  it.headword,
                  it.olevel_cloze.answer,
                  ...(it.olevel_cloze.accepted_forms ?? []),
                ])
              : escapeHtml(it.en_definition)
          }</div>
          <div class="feedback-detail">${formatSentenceWithBlank(it.olevel_cloze.sentence, it.olevel_cloze.answer || it.headword, isMiss)}</div>
          ${it.uk_spelling_note ? `<div class="feedback-extra" style="color:#FDE68A"><strong>英式拼写：</strong>${isMiss ? `<span data-remediation-mask="word">${escapeHtml(it.uk_spelling_note)}</span>` : escapeHtml(it.uk_spelling_note)}</div>` : ''}
          ${it.synonym_register_notes.paraphrase_bridge ? `<div class="feedback-extra"><strong>Paper 2 改写：</strong>${isMiss ? `<span data-remediation-mask="word">${escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</span>` : escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</div>` : ''}
        </div>

        ${remediationBoxHtml}

        <div class="feedback-actions">
          <button type="button" class="btn btn-dark feedback-audio-btn" data-spell="review-audio">
            ${speakerSvg(16)} 重听英音 (R)
          </button>
          <button type="button" class="btn btn-dark feedback-audio-btn" data-spell="review-slow">
            🐢 0.85x
          </button>
          <button type="button" class="btn btn-hero duel-next-btn" data-spell="next-btn"${isMiss && !this.spellRemediationPassed ? ' disabled' : ''}>
            ${isSpotlight ? '回到词表 / 队列 &rarr;' : '下一题 · 继续 &rarr;'} <span class="kbd desktop-only-kbd">Enter</span>
          </button>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Tab 3: No-Story Focused Quiz
  // =========================================================================

  private buildQuizTabHtml(overview: ReviewOverview): string {
    const modeRowHtml = QUIZ_MODE_META.map(
      (m) => `
        <button
          type="button"
          class="rquiz-mode-pill ${this.quizMode === m.id ? 'is-active' : ''}"
          data-rquiz-mode="${m.id}"
          aria-pressed="${this.quizMode === m.id}"
        >
          <strong>${escapeHtml(m.label)}</strong>
          <span>${escapeHtml(m.sub)}</span>
        </button>
      `
    ).join('');

    if (this.quizSummary) {
      return `
        <div class="rquiz-mode-row" role="group" aria-label="专项测验题型">${modeRowHtml}</div>
        ${this.buildSessionSummaryCard(this.quizSummary)}
      `;
    }

    const p = this.quizPrompt;
    const progress = this.reviewController.getQuizProgress();
    if (!p || !progress) {
      return `
        <div class="rquiz-mode-row" role="group" aria-label="专项测验题型">${modeRowHtml}</div>
        ${this.buildEmptyWarmupCard(overview, '专项测验')}
      `;
    }

    const pct = Math.round((progress.completedCount / Math.max(1, progress.totalUnique)) * 100);
    const locked = Boolean(this.quizLastResult);
    const isMiss = Boolean(locked && this.quizLastResult && !this.quizLastResult.correct);
    const it = p.item;
    const remediationTarget = resolvePromptRemediationTarget(p, this.quizLastResult?.correctDisplay);

    let stemHtml = '';
    if (p.format === '1B_audio' || p.audioOnly) {
      stemHtml = `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="duel-audio-btn" data-rquiz="play-audio">
            ${speakerSvg(20)} 播放英式听力线索 (R)
          </button>
          <button type="button" class="btn btn-sm btn-ghost-dark" data-rquiz="play-slow">🐢 0.85x 慢速</button>
          ${this.audio.isMuted() ? `<span class="duel-cn-cue" style="color:var(--gold-bright)">已静音提示：${escapeHtml(it.cn_gloss)} (${escapeHtml(it.uk_ipa)})</span>` : ''}
        </div>
        ${isMiss ? buildRemediationExampleBoxHtml(it) : ''}
      `;
    } else if (p.format === '1A_recog') {
      stemHtml = `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <div class="duel-headword-row">
          <h2 class="duel-headword"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(p.stemPrimary)}</h2>
          <span class="duel-ipa">${escapeHtml(it.uk_ipa)}</span>
          <span class="pill pill-dark-cyan">${escapeHtml(it.pos)}</span>
        </div>
        ${isMiss ? buildRemediationExampleBoxHtml(it) : ''}
      `;
    } else if (p.format === '2B_iyow' || p.format === '3C_summary') {
      const clean = p.stemPrimary.replace(/^["“]+|["”]+$/g, '');
      stemHtml = `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <p class="duel-sentence">
          <span class="iyow-highlight">&ldquo;${escapeHtml(clean)}&rdquo;</span>
          ${p.stemSecondary ? `<br /><span style="font-size:0.86em;color:#BAE6FD">${escapeHtml(p.stemSecondary)}</span>` : ''}
        </p>
        ${p.cnCue && !p.stemSecondary?.includes(p.cnCue) ? `<p class="duel-cn-cue">${escapeHtml(p.cnCue)}</p>` : ''}
        ${isMiss ? buildRemediationExampleBoxHtml(it) : ''}
      `;
    } else {
      const hasFullSentence = stemHasFullEnglishSentence(p.format);
      stemHtml = `
        <p class="duel-instruction">${escapeHtml(p.instruction)}</p>
        <p class="duel-sentence">${formatSentenceWithBlank(
          p.stemPrimary,
          locked && this.quizLastResult ? this.quizLastResult.correctDisplay : undefined,
          isMiss,
        )}</p>
        ${isMiss && hasFullSentence ? buildRemediationSentenceCnHtml(it) : ''}
        ${p.stemSecondary ? `<p class="duel-cn-cue">${escapeHtml(p.stemSecondary)}</p>` : ''}
        ${p.cnCue && !p.stemSecondary?.includes(p.cnCue) ? `<p class="duel-cn-cue">${escapeHtml(p.cnCue)}</p>` : ''}
        ${isMiss && !hasFullSentence ? buildRemediationExampleBoxHtml(it) : ''}
      `;
    }

    let inputHtml = '';
    if (p.inputMode === 'choice') {
      const choices = p.choices ?? [];
      const isCompact = choices.length > 0 && choices.every((c) => !c.subLabel && c.label.length <= 24);
      inputHtml = `
        <div class="choice-grid${isCompact ? ' is-compact' : ''}" role="group" aria-label="专项测验选项">
          ${choices
            .map((c, idx) => {
              let stateCls = '';
              if (locked && this.quizLastResult) {
                if (c.isCorrect) stateCls = ' is-correct';
                else if (c.id === this.quizPickedChoiceId && !this.quizLastResult.correct) stateCls = ' is-wrong';
                else stateCls = ' is-dimmed';
              }
              return `
                <button
                  type="button"
                  class="choice-btn${stateCls}"
                  data-rquiz-choice="${escapeHtml(c.id)}"
                  ${locked ? 'disabled' : ''}
                >
                  <span class="choice-key">${idx + 1}</span>
                  <span class="choice-content">
                    <span class="choice-primary"${isMiss && c.isCorrect && p.format !== '1A_recog' ? ' data-remediation-mask="word"' : ''}>${
                      isMiss && c.isCorrect && p.format === '1A_recog'
                        ? maskWordOccurrencesHtml(c.label, [
                            it.headword,
                            it.olevel_cloze.answer,
                            remediationTarget.expectedWord,
                            ...remediationTarget.acceptedForms,
                          ])
                        : escapeHtml(c.label)
                    }</span>
                    ${c.subLabel ? `<span class="choice-secondary">${escapeHtml(c.subLabel)}</span>` : ''}
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    } else {
      const tiles = p.letterTiles ?? [];
      inputHtml = `
        <div class="production-wrap">
          <div class="production-mode-bar">
            ${!this.quizManualFullSpell && p.prefixMask ? `<div class="prefix-mask"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(p.prefixMask)}</div>` : `<div class="prefix-mask is-manual">⌨️ 全手动盲拼模式</div>`}
            ${
              tiles.length > 0
                ? `
                  <button
                    type="button"
                    class="production-mode-toggle ${this.quizManualFullSpell ? 'is-manual' : ''}"
                    data-rquiz="toggle-spell-mode"
                    ${locked ? 'disabled' : ''}
                  >
                    ${this.quizManualFullSpell ? '⌨️ 键盘全拼' : '🧩 字母块'}
                  </button>
                `
                : ''
            }
          </div>
          <form class="typing-row" data-rquiz="typing-form" autocomplete="off">
            <input
              type="text"
              class="typing-input ${locked && this.quizLastResult ? (this.quizLastResult.correct ? 'is-correct' : 'is-wrong') : ''}"
              data-rquiz="typing-input"
              value="${locked ? escapeHtml(this.quizLastTypedRaw) : ''}"
              placeholder="${this.quizManualFullSpell ? '键盘全拼：输入完整英式拼写 (BrE)...' : '输入英式标准拼写 (BrE)...'}"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              enterkeyhint="done"
              ${locked ? 'disabled' : ''}
            />
            <button type="submit" class="btn btn-gold btn-lg" ${locked ? 'disabled' : ''}>提交答案</button>
          </form>
          ${
            !this.quizManualFullSpell && tiles.length > 0
              ? `
                <div class="tile-dock-row">
                  <div class="tile-grid"${isMiss ? ' data-remediation-mask="word"' : ''}>
                    ${tiles
                      .map(
                        (t, idx) =>
                          `<button type="button" class="tile-btn" data-rquiz-tile="${idx}" data-tile-val="${escapeHtml(t)}" ${locked ? 'disabled' : ''}>${escapeHtml(t)}</button>`
                      )
                      .join('')}
                  </div>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn btn-sm btn-ghost-dark" data-rquiz="tile-back" ${locked ? 'disabled' : ''}>&larr; 退格</button>
                    <button type="button" class="btn btn-sm btn-ghost-dark" data-rquiz="tile-clear" ${locked ? 'disabled' : ''}>清空</button>
                  </div>
                </div>
              `
              : ''
          }
        </div>
      `;
    }

    let feedbackHtml = '';
    if (locked && this.quizLastResult) {
      const ev = this.quizLastResult;
      const hasAme = Boolean(ev.softUsSpellingWarning);
      const toneCls = isMiss ? 'is-miss' : hasAme ? 'is-ame' : 'is-hit';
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
      const answerHtml =
        p.format === '1A_recog'
          ? `<strong><span data-remediation-mask="word">${escapeHtml(it.headword)}</span> — ${maskWordOccurrencesHtml(it.en_definition, maskWords)} (${escapeHtml(it.cn_gloss)})</strong>`
          : `<strong data-remediation-mask="word">${escapeHtml(ev.correctDisplay)}</strong>`;
      const headline = isMiss
        ? `✗ 正确答案：${answerHtml} · 已加入本轮稍后重测`
        : hasAme && ev.softUsSpellingWarning
          ? `⚠ 英式拼写提醒：<strong>${escapeHtml(ev.softUsSpellingWarning.expectedUk)}</strong>（已记为过关）`
          : `✓ 回答正确！`;

      const enDefHtml = isMiss ? maskWordOccurrencesHtml(it.en_definition, maskWords) : escapeHtml(it.en_definition);
      const explanationHtml = ev.explanation
        ? isMiss
          ? maskWordOccurrencesHtml(ev.explanation, maskWords)
          : escapeHtml(ev.explanation)
        : '';
      const remediationBoxHtml = isMiss
        ? buildRemediationBoxHtml(remediationTarget.expectedWord, this.quizRemediationPassed)
        : '';

      feedbackHtml = `
        <div class="feedback-card ${toneCls}" data-rquiz="feedback-card">
          <div class="feedback-headline">${headline}</div>
          <div class="feedback-word-line">
            <strong class="feedback-headword"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(it.headword)}</strong>
            <span class="duel-ipa">${escapeHtml(it.uk_ipa)}</span>
            <span class="feedback-cn">${escapeHtml(it.cn_gloss)}</span>
          </div>
          <div class="feedback-detail">${enDefHtml}</div>
          ${explanationHtml ? `<div class="feedback-detail">${explanationHtml}</div>` : ''}
          ${it.synonym_register_notes.paraphrase_bridge ? `<div class="feedback-extra"><strong>Paper 2 改写：</strong>${isMiss ? `<span data-remediation-mask="word">${escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</span>` : escapeHtml(it.synonym_register_notes.paraphrase_bridge)}</div>` : ''}
          ${it.uk_spelling_note ? `<div class="feedback-extra" style="color:#FDE68A"><strong>英式拼写：</strong>${isMiss ? `<span data-remediation-mask="word">${escapeHtml(it.uk_spelling_note)}</span>` : escapeHtml(it.uk_spelling_note)}</div>` : ''}
          ${remediationBoxHtml}
          <div class="feedback-actions">
            <button type="button" class="btn btn-dark feedback-audio-btn" data-rquiz="review-audio">
              ${speakerSvg(16)} 重听英音 (R)
            </button>
            <button type="button" class="btn btn-hero duel-next-btn" data-rquiz="next-btn"${isMiss && !this.quizRemediationPassed ? ' disabled' : ''}>
              下一题 · 继续 &rarr; <span class="kbd desktop-only-kbd">Enter</span>
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="rquiz-stage" data-rquiz="stage">
        <div class="rquiz-mode-row" role="group" aria-label="专项测验题型">${modeRowHtml}</div>

        <div class="review-progress-bar" aria-hidden="true">
          <div class="review-progress-fill" style="width:${pct}%"></div>
        </div>

        <div class="rquiz-deck-card">
          <div class="duel-meta-row">
            <div class="duel-tags">
              <span class="pill pill-dark-cyan">无剧情专项 · ${progress.completedCount + 1}/${progress.totalUnique}</span>
              <span class="pill pill-dark-gold">${escapeHtml(formatTierLabel(it.tier))} &middot; ${escapeHtml(it.cefr)}</span>
              ${p.isSuspicionRetry ? `<span class="pill pill-dark-crimson">错词重测</span>` : ''}
              ${progress.isWarmupPreview ? `<span class="pill pill-dark-gold">预热体验</span>` : ''}
            </div>
            <div class="duel-tools">
              <button type="button" class="btn btn-sm btn-ghost-dark" data-rquiz="play-audio">${speakerSvg(14)} UK (R)</button>
              <button type="button" class="btn btn-sm btn-ghost-dark" data-rquiz="hint" ${locked ? 'disabled' : ''}>提示 H</button>
              <span class="pill pill-dark-emerald calm-pace-pill">无倒计时</span>
            </div>
          </div>

          <div class="duel-stem-box">
            ${stemHtml}
            ${this.quizHintText ? `<div class="duel-hint-strip"${isMiss ? ' data-remediation-mask="word"' : ''}>${escapeHtml(this.quizHintText)}</div>` : ''}
          </div>

          ${inputHtml}
          ${feedbackHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Tab 4: UK Audio Immersion Player (Podcast-Style Loop)
  // =========================================================================

  private buildAudioTabHtml(overview: ReviewOverview): string {
    if (this.audioSummary) return this.buildSessionSummaryCard(this.audioSummary);
    if (this.audioPlaylist.length === 0) {
      return this.buildEmptyWarmupCard(overview, '磨耳朵连播');
    }

    const safeIdx = Math.max(0, Math.min(this.audioIndex, this.audioPlaylist.length - 1));
    const current = this.audioPlaylist[safeIdx];
    const showDetails = !this.audioListenFirst || this.audioRevealDetails;

    const queuePreviewHtml = this.audioPlaylist
      .slice(0, 30)
      .map((item, idx) => {
        const isNow = idx === safeIdx;
        const done = this.audioListenedIds.has(item.id);
        return `
          <button
            type="button"
            class="audio-queue-item ${isNow ? 'is-current' : ''} ${done ? 'is-done' : ''}"
            data-audio-jump="${idx}"
          >
            <span class="audio-queue-num">${idx + 1}</span>
            <span class="audio-queue-word">${escapeHtml(item.headword)}</span>
            <span class="audio-queue-cn">${escapeHtml(item.cn_gloss)}</span>
            <span class="audio-queue-tag">${isNow ? '▶ 播放中' : done ? '✓' : escapeHtml(formatTierLabel(item.tier))}</span>
          </button>
        `;
      })
      .join('');

    return `
      <div class="audio-immersion-stage" data-audio-ui="stage">
        <div class="audio-player-card">
          <div class="audio-player-top">
            <div class="review-session-meta">
              <span class="pill pill-dark-cyan">🎧 英音磨耳朵 · ${safeIdx + 1} / ${this.audioPlaylist.length}</span>
              <span class="pill pill-dark-gold">${escapeHtml(formatTierLabel(current.tier))} &middot; ${escapeHtml(current.cefr)}</span>
              ${this.audioIsWarmup ? `<span class="pill pill-dark-gold">✨ 预热体验</span>` : ''}
            </div>
            <span class="pill pill-dark-emerald">${this.audioPlaying ? '● 连播进行中' : '⏸ 已暂停'}</span>
          </div>

          <div class="audio-now-playing">
            <div class="audio-wave-badge ${this.audioPlaying ? 'is-playing' : ''}" aria-hidden="true">
              <span></span><span></span><span></span><span></span>
            </div>
            <div class="audio-word-hero">
              <h2 class="audio-headword">${escapeHtml(current.headword)}</h2>
              <div class="audio-ipa-line">
                <span class="duel-ipa">${escapeHtml(current.uk_ipa)}</span>
                <span class="pill pill-dark-cyan">${escapeHtml(current.pos)}</span>
              </div>
            </div>
          </div>

          <div class="audio-reveal-panel ${showDetails ? 'is-shown' : 'is-masked'}" data-audio-ui="reveal-panel">
            ${
              showDetails
                ? `
                  <div class="audio-cn-gloss">${escapeHtml(current.cn_gloss)}</div>
                  <div class="audio-en-def">${escapeHtml(current.en_definition)}</div>
                  <div class="audio-cloze">${formatSentenceWithBlank(current.olevel_cloze.sentence, current.olevel_cloze.answer || current.headword)}</div>
                `
                : `
                  <div class="audio-listening-prompt">
                    🎧 先听英式读音，在脑海中回忆释义（稍后自动揭晓中文与例句）
                  </div>
                `
            }
          </div>

          <div class="audio-status-line" data-audio-ui="status">${escapeHtml(this.audioStatusText)}</div>

          <div class="audio-controls-row">
            <button type="button" class="btn btn-dark review-cta-52" data-audio-ui="prev">
              ⏮ 上一词
            </button>
            <button type="button" class="btn btn-hero review-cta-52 audio-play-main" data-audio-ui="toggle-play">
              ${this.audioPlaying ? '⏸ 暂停连播 (Space)' : '▶ 开始磨耳朵连播 (Space)'}
            </button>
            <button type="button" class="btn btn-dark review-cta-52" data-audio-ui="next">
              下一词 ⏭
            </button>
          </div>

          <div class="audio-toggles-row">
            <button type="button" class="btn btn-sm btn-ghost-dark" data-audio-ui="repeats">
              🔁 每词播 ${this.audioRepeats} 遍
            </button>
            <button type="button" class="btn btn-sm btn-ghost-dark" data-audio-ui="speed">
              ${this.audioSpeed === 0.85 ? '🐢 0.85x 慢速' : '⚡ 1.0x 原速'}
            </button>
            <button type="button" class="btn btn-sm btn-ghost-dark" data-audio-ui="order">
              ${this.audioShuffled ? '🔀 随机顺序' : '📶 列表顺序'}
            </button>
            <button type="button" class="btn btn-sm btn-ghost-dark" data-audio-ui="reveal-mode">
              ${this.audioListenFirst ? '🙈 先听后显释义: ON' : '👁 同步显示释义'}
            </button>
            <button type="button" class="btn btn-sm btn-ghost-dark" data-audio-ui="replay-one">
              ${speakerSvg(14)} 单遍重播 (R)
            </button>
          </div>

          ${
            this.audioListenedIds.size > 0
              ? `
                <div class="audio-finish-strip">
                  <span>本次已精听 <strong>${this.audioListenedIds.size}</strong> 词</span>
                  <button type="button" class="btn btn-sm btn-gold" data-audio-ui="claim-finish">
                    ✓ 结束并记录本次磨耳朵打卡
                  </button>
                </div>
              `
              : ''
          }
        </div>

        <div class="audio-queue-card">
          <div class="audio-queue-head">
            <strong>播放列表 (${this.audioPlaylist.length} 词)</strong>
            <span>点击任意词条立即跳转</span>
          </div>
          <div class="audio-queue-list">
            ${queuePreviewHtml}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Tab 5: Searchable Learned Word Notebook
  // =========================================================================

  private buildNotebookTabHtml(overview: ReviewOverview): string {
    const entries: LearnedWordSearchEntry[] = this.reviewController.searchLearnedWords(
      this.searchQuery,
      { bucket: this.bucket, subject: this.subject },
      120
    );

    const rowsHtml =
      entries.length > 0
        ? entries
            .map((e) => {
              const memPct = Math.round(e.retrievability * 100);
              const statusPill = e.isLeech
                ? `<span class="pill pill-crimson">顽固词 · 错 ${e.lapses} 次</span>`
                : e.status === 'exam_locked' || e.status === 'assumed_known'
                  ? `<span class="pill pill-emerald">已稳固</span>`
                  : `<span class="pill pill-sky">记忆度 ${memPct}%</span>`;
              return `
                <div class="rlist-row" data-rlist-word="${escapeHtml(e.wordId)}">
                  <div class="rlist-main">
                    <div class="rlist-word-top">
                      <strong class="rlist-headword">${escapeHtml(e.headword)}</strong>
                      <span class="rlist-ipa">${escapeHtml(e.ukIpa)}</span>
                      <span class="pill pill-ink">${escapeHtml(formatTierLabel(e.tier))}</span>
                      ${statusPill}
                    </div>
                    <div class="rlist-cn">${escapeHtml(e.cnGloss)}</div>
                    <div class="rlist-en">${escapeHtml(e.enDefinition)}</div>
                  </div>
                  <div class="rlist-actions">
                    <button type="button" class="btn btn-sm" data-rlist-audio="${escapeHtml(e.wordId)}" data-rlist-text="${escapeHtml(e.headword)}" title="播放英式发音">
                      ${speakerSvg(14)}
                    </button>
                    <button type="button" class="btn btn-sm btn-gold" data-rlist-spell="${escapeHtml(e.wordId)}" title="针对当前词直接全拼默写">
                      ✍️ 全拼
                    </button>
                    <button type="button" class="btn btn-sm" data-rlist-fc="${escapeHtml(e.wordId)}" title="针对当前词直接翻牌回忆">
                      🃏 翻牌
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `
          <div class="rlist-empty">
            ${
              this.searchQuery
                ? `<p>未在当前筛选下找到匹配 “<strong>${escapeHtml(this.searchQuery)}</strong>” 的已学词汇。</p>`
                : overview.totalLearned > 0
                  ? `<p>当前筛选桶暂无词条，可切换到「全部已学」查看所有 ${overview.totalLearned} 个已学词。</p>`
                  : `<p>你还没有学过的词条。完成校园案件或点击下方体验 10 词预热复习吧！</p>`
            }
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:10px">
              ${
                overview.totalLearned > 0 && this.bucket !== 'all_learned'
                  ? `<button type="button" class="btn btn-sm btn-gold" data-review="switch-all-learned">查看全部已学 (${overview.totalLearned})</button>`
                  : ''
              }
              <button type="button" class="btn btn-sm btn-hero" data-rlist="warmup-spell">✨ 10 词预热全拼体验</button>
            </div>
          </div>
        `;

    return `
      <div class="rlist-stage" data-rlist="stage">
        <div class="rlist-toolbar">
          <div class="rlist-search-wrap">
            <input
              type="search"
              class="rlist-search-input"
              data-rlist="search"
              value="${escapeHtml(this.searchQuery)}"
              placeholder="搜索已学词汇（英文 / 中文释义 / 搭配）..."
              autocomplete="off"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
            />
          </div>
          <div class="rlist-batch-actions">
            <span class="pill pill-ink">匹配 ${entries.length} 词</span>
            ${
              entries.length > 0
                ? `
                  <button type="button" class="btn btn-sm btn-gold" data-rlist="batch-spell">✍️ 整批去全拼</button>
                  <button type="button" class="btn btn-sm" data-rlist="batch-fc">🃏 整批去翻牌</button>
                `
                : ''
            }
          </div>
        </div>

        <div class="rlist-items">
          ${rowsHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  private wireChromeEvents(): void {
    this.element.querySelector('[data-review="back-hub"]')?.addEventListener('click', () => {
      this.stopAudioLoop();
      this.reviewController.cancelActiveSession();
      this.callbacks.onReturnHub();
    });
    this.element.querySelector('[data-review="back-hub-inline"]')?.addEventListener('click', () => {
      this.stopAudioLoop();
      this.reviewController.cancelActiveSession();
      this.callbacks.onReturnHub();
    });
    this.element.querySelector('[data-review="mute"]')?.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });
    this.element.querySelector('[data-review="bgm"]')?.addEventListener('click', () => {
      this.callbacks.onToggleBgm();
    });
    this.element.querySelector('[data-review="daily-stats"]')?.addEventListener('click', () => {
      this.callbacks.onOpenDailyStats?.();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-review-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.reviewSubject as ReviewSubject | undefined;
        if (!next || next === this.subject) return;
        this.subject = next;
        this.warmupActive = false;
        this.initTabData(false);
        this.render();
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-review-bucket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.reviewBucket as ReviewBucket | undefined;
        if (!next || next === this.bucket) return;
        this.bucket = next;
        this.warmupActive = false;
        this.initTabData(false);
        this.render();
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-review-limit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = Number(btn.dataset.reviewLimit ?? 20);
        if (next === this.limit) return;
        this.limit = next;
        this.initTabData(this.warmupActive);
        this.render();
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-review-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.reviewTab as ReviewTabId | undefined;
        if (tab) this.openTab(tab);
      });
    });

    this.element.querySelector('[data-review="start-warmup"]')?.addEventListener('click', () => {
      this.initTabData(true);
      this.render();
      this.callbacks.onNotify('已加载 10 词预热复习包，按自己节奏轻松体验！');
    });

    this.element.querySelector('[data-review="switch-all-learned"]')?.addEventListener('click', () => {
      this.bucket = 'all_learned';
      this.subject = 'all';
      this.warmupActive = false;
      this.initTabData(false);
      this.render();
    });

    this.element.querySelector('[data-review="restart-session"]')?.addEventListener('click', () => {
      this.initTabData(this.warmupActive);
      this.render();
    });
  }

  private wireActiveTabEvents(): void {
    if (this.activeTab === 'flashcards') this.wireFlashcardsEvents();
    else if (this.activeTab === 'spelling') this.wireSpellingEvents();
    else if (this.activeTab === 'quiz') this.wireQuizEvents();
    else if (this.activeTab === 'audio') this.wireAudioEvents();
    else this.wireNotebookEvents();
  }

  private wireFlashcardsEvents(): void {
    const playCurrent = (rate: 0.85 | 1.0) => {
      const it = this.spotlightFc ? this.spotlightFc.item : this.fcCard?.item;
      if (it) void this.audio.playWord(it.id, it.headword, { playbackRate: rate });
    };

    this.element.querySelector('[data-fc="play-audio"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      playCurrent(1.0);
    });
    this.element.querySelector('[data-fc="play-slow"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      playCurrent(0.85);
    });

    if (this.spotlightFc) {
      const flipSp = () => {
        if (!this.spotlightFc) return;
        this.spotlightFc.flipped = !this.spotlightFc.flipped;
        if (this.spotlightFc.flipped) playCurrent(1.0);
        this.render();
      };
      this.element.querySelector('[data-fc="spotlight-card"]')?.addEventListener('click', flipSp);
      this.element.querySelector('[data-fc="spotlight-flip"]')?.addEventListener('click', flipSp);
      this.element.querySelector('[data-fc="spotlight-to-spell"]')?.addEventListener('click', () => {
        if (this.spotlightFc) this.launchSpotlightSpelling(this.spotlightFc.item);
      });
      this.element.querySelectorAll('[data-fc="exit-spotlight"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.spotlightFc = null;
          this.initTabData(this.warmupActive);
          this.render();
        });
      });
      return;
    }

    this.element.querySelector('[data-fc="blind-toggle"]')?.addEventListener('click', () => {
      this.fcBlindAudio = !this.fcBlindAudio;
      this.render();
    });

    this.element.querySelector('[data-fc="shuffle-restart"]')?.addEventListener('click', () => {
      const filter = { ...this.buildCurrentFilter(this.warmupActive), shuffle: true };
      this.fcSummary = null;
      this.fcCard = this.reviewController.startFlashcardSession(filter);
      if (this.fcCard && !this.audio.isMuted()) {
        void this.audio.playWord(this.fcCard.item.id, this.fcCard.item.headword);
      }
      this.render();
    });

    this.element.querySelector('[data-fc="card"]')?.addEventListener('click', () => {
      if (this.fcCard && !this.fcCard.flipped) {
        this.flipCurrentFlashcard();
      }
    });
    this.element.querySelector('[data-fc="flip-btn"]')?.addEventListener('click', () => {
      this.flipCurrentFlashcard();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-fc-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rating = btn.dataset.fcRate as FlashcardRating | undefined;
        if (rating) this.submitFlashcardRating(rating);
      });
    });
  }

  private flipCurrentFlashcard(): void {
    if (this.spotlightFc) {
      this.spotlightFc.flipped = !this.spotlightFc.flipped;
      if (this.spotlightFc.flipped) {
        void this.audio.playWord(this.spotlightFc.item.id, this.spotlightFc.item.headword);
      }
      this.render();
      return;
    }
    if (!this.fcCard) return;
    this.fcCard = this.reviewController.flipFlashcard();
    this.render();
  }

  private submitFlashcardRating(rating: FlashcardRating): void {
    if (!this.fcCard || !this.fcCard.flipped) return;
    const out = this.reviewController.rateFlashcard(rating);
    if (out.summary) {
      this.fcCard = null;
      this.fcSummary = out.summary;
    } else {
      this.fcCard = out.nextCard;
      if (this.fcCard && !this.audio.isMuted()) {
        void this.audio.playWord(this.fcCard.item.id, this.fcCard.item.headword);
      }
    }
    this.render();
  }

  private wireSpellingEvents(): void {
    const playCurrent = (rate: 0.85 | 1.0) => {
      const it = this.spotlightSpell ? this.spotlightSpell.item : this.spellCard?.item;
      if (it) void this.audio.playWord(it.id, it.headword, { playbackRate: rate });
    };

    this.element.querySelector('[data-spell="play-normal"]')?.addEventListener('click', () => playCurrent(1.0));
    this.element.querySelector('[data-spell="play-slow"]')?.addEventListener('click', () => playCurrent(0.85));
    this.element.querySelector('[data-spell="review-audio"]')?.addEventListener('click', () => playCurrent(1.0));
    this.element.querySelector('[data-spell="review-slow"]')?.addEventListener('click', () => playCurrent(0.85));

    this.element.querySelector('[data-spell="blind-toggle"]')?.addEventListener('click', () => {
      this.spellBlindAudio = !this.spellBlindAudio;
      if (this.spotlightSpell) {
        this.spotlightSpell.blindAudioOnly = this.spellBlindAudio;
      } else if (this.spellCard) {
        this.spellCard = this.reviewController.setSpellingBlindAudio(this.spellBlindAudio);
      }
      this.render();
      if (this.spellBlindAudio) playCurrent(1.0);
    });

    this.element.querySelector('[data-spell="exit-spotlight"]')?.addEventListener('click', () => {
      this.spotlightSpell = null;
      this.initTabData(this.warmupActive);
      this.render();
    });

    this.element.querySelector('[data-spell="hint-btn"]')?.addEventListener('click', () => {
      this.triggerSpellingHint();
    });

    const form = this.element.querySelector<HTMLFormElement>('[data-spell="form"]');
    const input = this.element.querySelector<HTMLInputElement>('[data-spell="input"]');

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitCurrentSpelling();
    });

    const awaiting = this.spotlightSpell
      ? this.spotlightSpell.awaitingContinue
      : Boolean(this.spellCard?.awaitingContinue);

    if (!awaiting && input) {
      const isDesktop = window.matchMedia && window.matchMedia('(min-width: 640px)').matches;
      if (isDesktop) {
        window.setTimeout(() => input.focus(), 20);
      }
    }

    const nextBtn = this.element.querySelector<HTMLButtonElement>('[data-spell="next-btn"]');
    nextBtn?.addEventListener('click', () => this.advanceCurrentSpelling());
    const lastGrade = this.spotlightSpell ? this.spotlightSpell.lastGrade : this.spellCard?.lastGrade;
    const isMiss = awaiting && Boolean(lastGrade && !lastGrade.correct);
    if (isMiss) {
      const containerEl = this.element.querySelector<HTMLElement>('.spelling-prompt-card');
      const resultEl = this.element.querySelector<HTMLElement>('[data-spell="result-card"]');
      const it = this.spotlightSpell ? this.spotlightSpell.item : this.spellCard?.item;
      if (containerEl && resultEl && it) {
        wireRemediationBox({
          containerEl,
          rootEl: resultEl,
          nextBtn,
          item: it,
          expectedWord: it.headword,
          acceptedForms: Array.from(
            new Set(
              [it.headword, it.olevel_cloze.answer, ...(it.olevel_cloze.accepted_forms ?? [])].filter(
                Boolean,
              ),
            ),
          ),
          ukUsVariants: this.reviewController.getUkUsVariants(),
          initiallyPassed: this.spellRemediationPassed,
          onPass: () => {
            this.spellRemediationPassed = true;
            this.spellAllowKeyAdvanceAfter = performance.now() + 220;
            void this.audio.playWord(it.id, it.headword);
          },
        });
      }
    } else if (awaiting && nextBtn) {
      window.requestAnimationFrame(() => {
        nextBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  private triggerSpellingHint(): void {
    if (this.spotlightSpell) {
      if (this.spotlightSpell.awaitingContinue) return;
      if (this.spotlightSpell.hintRevealCount < this.spotlightSpell.maxHintLetters) {
        this.spotlightSpell.hintRevealCount += 1;
        this.render();
      }
      return;
    }
    if (!this.spellCard || this.spellCard.awaitingContinue) return;
    this.spellCard = this.reviewController.requestSpellingHint();
    this.render();
  }

  private submitCurrentSpelling(): void {
    const input = this.element.querySelector<HTMLInputElement>('[data-spell="input"]');
    const raw = input?.value.trim() ?? '';
    if (!raw) {
      input?.focus();
      return;
    }
    input?.blur();
    this.spellAllowKeyAdvanceAfter = performance.now() + 200;
    this.spellRemediationPassed = false;

    if (this.spotlightSpell) {
      if (this.spotlightSpell.awaitingContinue) return;
      const grade = gradeManualSpelling(raw, this.spotlightSpell.item, this.ukUsVariants);
      this.spotlightSpell.lastGrade = grade;
      this.spotlightSpell.awaitingContinue = true;
      this.spellUsedHintOnLast = this.spotlightSpell.hintRevealCount > 0;
      void this.audio.playWord(this.spotlightSpell.item.id, this.spotlightSpell.item.headword);
      this.render();
      return;
    }

    if (!this.spellCard || this.spellCard.awaitingContinue) return;
    const res = this.reviewController.submitManualSpelling(raw);
    this.spellCard = res.card;
    this.spellUsedHintOnLast = res.usedHint;
    this.render();
  }

  private advanceCurrentSpelling(): void {
    const lastGrade = this.spotlightSpell ? this.spotlightSpell.lastGrade : this.spellCard?.lastGrade;
    if (lastGrade && !lastGrade.correct && !this.spellRemediationPassed) return;
    if (this.spotlightSpell) {
      if (!this.spotlightSpell.awaitingContinue) return;
      this.spotlightSpell = null;
      this.spellRemediationPassed = false;
      this.activeTab = 'notebook';
      this.render();
      return;
    }
    if (!this.spellCard || !this.spellCard.awaitingContinue) return;
    this.spellRemediationPassed = false;
    const out = this.reviewController.advanceSpellingCard();
    if (out.summary) {
      this.spellCard = null;
      this.spellSummary = out.summary;
    } else {
      this.spellCard = out.nextCard;
      this.spellUsedHintOnLast = false;
      if (this.spellCard && !this.audio.isMuted()) {
        void this.audio.playWord(this.spellCard.item.id, this.spellCard.item.headword);
      }
    }
    this.render();
  }

  private wireQuizEvents(): void {
    this.element.querySelectorAll<HTMLButtonElement>('[data-rquiz-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.rquizMode as ReviewQuizMode | undefined;
        if (!nextMode || nextMode === this.quizMode) return;
        this.quizMode = nextMode;
        this.initTabData(this.warmupActive);
        this.render();
      });
    });

    const p = this.quizPrompt;
    if (!p) return;

    this.element.querySelectorAll('[data-rquiz="play-audio"], [data-rquiz="review-audio"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        void this.audio.playWord(p.item.id, p.item.headword);
      });
    });
    this.element.querySelector('[data-rquiz="play-slow"]')?.addEventListener('click', () => {
      void this.audio.playWord(p.item.id, p.item.headword, { playbackRate: 0.85 });
    });

    this.element.querySelector('[data-rquiz="hint"]')?.addEventListener('click', () => {
      this.triggerQuizHint();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-rquiz-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.rquizChoice;
        if (cid && !this.quizLastResult) this.submitQuizChoice(cid);
      });
    });

    this.element.querySelector('[data-rquiz="toggle-spell-mode"]')?.addEventListener('click', () => {
      this.quizManualFullSpell = !this.quizManualFullSpell;
      this.quizUsedTileStack = [];
      this.render();
    });

    const typingForm = this.element.querySelector<HTMLFormElement>('[data-rquiz="typing-form"]');
    const typingInput = this.element.querySelector<HTMLInputElement>('[data-rquiz="typing-input"]');
    typingForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitQuizTyped();
    });

    if (!this.quizLastResult && typingInput) {
      const isDesktop = window.matchMedia && window.matchMedia('(min-width: 640px)').matches;
      if (isDesktop) window.setTimeout(() => typingInput.focus(), 20);
    }

    this.element.querySelectorAll<HTMLButtonElement>('[data-rquiz-tile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.quizLastResult || !typingInput || btn.classList.contains('is-used')) return;
        const idx = Number(btn.dataset.rquizTile);
        const val = btn.dataset.tileVal ?? '';
        btn.classList.add('is-used');
        btn.disabled = true;
        this.quizUsedTileStack.push(idx);
        typingInput.value = `${typingInput.value}${val}`;
      });
    });

    this.element.querySelector('[data-rquiz="tile-back"]')?.addEventListener('click', () => {
      if (this.quizLastResult || !typingInput) return;
      if (this.quizUsedTileStack.length > 0) {
        const lastIdx = this.quizUsedTileStack.pop()!;
        const tileBtn = this.element.querySelector<HTMLButtonElement>(`[data-rquiz-tile="${lastIdx}"]`);
        if (tileBtn) {
          const val = tileBtn.dataset.tileVal ?? '';
          tileBtn.classList.remove('is-used');
          tileBtn.disabled = false;
          if (typingInput.value.endsWith(val)) {
            typingInput.value = typingInput.value.slice(0, -val.length);
            return;
          }
        }
      }
      typingInput.value = typingInput.value.slice(0, -1);
    });

    this.element.querySelector('[data-rquiz="tile-clear"]')?.addEventListener('click', () => {
      if (this.quizLastResult || !typingInput) return;
      typingInput.value = '';
      this.quizUsedTileStack = [];
      this.element.querySelectorAll<HTMLButtonElement>('[data-rquiz-tile]').forEach((b) => {
        b.classList.remove('is-used');
        b.disabled = false;
      });
    });

    const nextBtn = this.element.querySelector<HTMLButtonElement>('[data-rquiz="next-btn"]');
    nextBtn?.addEventListener('click', () => this.advanceQuizPrompt());
    if (this.quizLastResult && !this.quizLastResult.correct) {
      const containerEl = this.element.querySelector<HTMLElement>('.rquiz-deck-card');
      const fbEl = this.element.querySelector<HTMLElement>('[data-rquiz="feedback-card"]');
      if (containerEl && fbEl) {
        const target = resolvePromptRemediationTarget(p, this.quizLastResult.correctDisplay);
        wireRemediationBox({
          containerEl,
          rootEl: fbEl,
          nextBtn,
          item: p.item,
          expectedWord: target.expectedWord,
          acceptedForms: target.acceptedForms,
          ukUsVariants: this.reviewController.getUkUsVariants(),
          initiallyPassed: this.quizRemediationPassed,
          onPass: () => {
            this.quizRemediationPassed = true;
            this.quizAllowKeyAdvanceAfter = performance.now() + 220;
            void this.audio.playWord(p.item.id, p.item.headword);
          },
        });
      }
    } else if (this.quizLastResult && nextBtn) {
      window.requestAnimationFrame(() => {
        nextBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  private triggerQuizHint(): void {
    if (!this.quizPrompt || this.quizLastResult) return;
    this.quizUsedHint = true;
    const it = this.quizPrompt.item;
    const parts = [
      it.cn_gloss ? `释义：${it.cn_gloss}` : '',
      it.olevel_cloze.hint_rationale || '',
    ].filter(Boolean);
    this.quizHintText = `💡 ${parts.join(' · ')}`;
    this.render();
  }

  private submitQuizChoice(choiceId: string): void {
    if (!this.quizPrompt || this.quizLastResult) return;
    this.quizPickedChoiceId = choiceId;
    this.quizLastTypedRaw = '';
    this.quizRemediationPassed = false;
    this.quizAllowKeyAdvanceAfter = performance.now() + 200;
    this.quizLastResult = this.reviewController.submitQuizChoice(choiceId, {
      usedHint: this.quizUsedHint,
    });
    this.render();
  }

  private submitQuizTyped(): void {
    const input = this.element.querySelector<HTMLInputElement>('[data-rquiz="typing-input"]');
    const raw = input?.value.trim() ?? '';
    if (!raw || !this.quizPrompt || this.quizLastResult) return;
    input?.blur();
    this.quizLastTypedRaw = raw;
    this.quizRemediationPassed = false;
    this.quizAllowKeyAdvanceAfter = performance.now() + 200;
    this.quizLastResult = this.reviewController.submitQuizProduction(raw, {
      usedHint: this.quizUsedHint,
    });
    this.render();
  }

  private advanceQuizPrompt(): void {
    if (!this.quizLastResult) return;
    if (!this.quizLastResult.correct && !this.quizRemediationPassed) return;
    const out = this.reviewController.advanceQuizPrompt();
    this.quizLastResult = null;
    this.quizPickedChoiceId = undefined;
    this.quizLastTypedRaw = '';
    this.quizRemediationPassed = false;
    this.quizUsedHint = false;
    this.quizHintText = '';
    this.quizUsedTileStack = [];
    if (out.summary) {
      this.quizPrompt = null;
      this.quizSummary = out.summary;
    } else {
      this.quizPrompt = out.nextPrompt;
      if (this.quizPrompt && !this.audio.isMuted() && (this.quizPrompt.stage === 1 || this.quizPrompt.audioOnly)) {
        void this.audio.playWord(this.quizPrompt.item.id, this.quizPrompt.item.headword);
      }
    }
    this.render();
  }

  // =========================================================================
  // Tab 4: Audio Immersion Loop (Token-Cancellable, Zero Race Conditions)
  // =========================================================================

  private wireAudioEvents(): void {
    this.element.querySelector('[data-audio-ui="toggle-play"]')?.addEventListener('click', () => {
      if (this.audioPlaying) this.pauseAudioLoop();
      else this.startAudioLoop();
    });

    this.element.querySelector('[data-audio-ui="prev"]')?.addEventListener('click', () => {
      if (this.audioPlaylist.length === 0) return;
      const wasPlaying = this.audioPlaying;
      this.stopAudioLoop();
      this.audioIndex = (this.audioIndex - 1 + this.audioPlaylist.length) % this.audioPlaylist.length;
      this.audioRevealDetails = !this.audioListenFirst;
      this.audioStatusText = '已切换上一词';
      this.render();
      if (wasPlaying) this.startAudioLoop();
    });

    this.element.querySelector('[data-audio-ui="next"]')?.addEventListener('click', () => {
      if (this.audioPlaylist.length === 0) return;
      const wasPlaying = this.audioPlaying;
      this.stopAudioLoop();
      this.audioIndex = (this.audioIndex + 1) % this.audioPlaylist.length;
      this.audioRevealDetails = !this.audioListenFirst;
      this.audioStatusText = '已切换下一词';
      this.render();
      if (wasPlaying) this.startAudioLoop();
    });

    this.element.querySelector('[data-audio-ui="repeats"]')?.addEventListener('click', () => {
      this.audioRepeats = this.audioRepeats === 2 ? 1 : 2;
      this.render();
    });

    this.element.querySelector('[data-audio-ui="speed"]')?.addEventListener('click', () => {
      this.audioSpeed = this.audioSpeed === 0.85 ? 1.0 : 0.85;
      this.render();
    });

    this.element.querySelector('[data-audio-ui="order"]')?.addEventListener('click', () => {
      const wasPlaying = this.audioPlaying;
      this.stopAudioLoop();
      this.audioShuffled = !this.audioShuffled;
      const res = this.reviewController.buildAudioPlaylist(this.buildCurrentFilter(this.warmupActive));
      this.audioPlaylist = res.items;
      this.audioIndex = 0;
      this.audioRevealDetails = !this.audioListenFirst;
      this.render();
      if (wasPlaying) this.startAudioLoop();
    });

    this.element.querySelector('[data-audio-ui="reveal-mode"]')?.addEventListener('click', () => {
      this.audioListenFirst = !this.audioListenFirst;
      if (!this.audioListenFirst) this.audioRevealDetails = true;
      this.render();
    });

    this.element.querySelector('[data-audio-ui="replay-one"]')?.addEventListener('click', () => {
      const cur = this.audioPlaylist[this.audioIndex];
      if (cur) void this.audio.playWord(cur.id, cur.headword, { playbackRate: this.audioSpeed });
    });

    this.element.querySelector('[data-audio-ui="claim-finish"]')?.addEventListener('click', () => {
      this.finishAudioImmersion();
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-audio-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.audioJump ?? 0);
        if (idx < 0 || idx >= this.audioPlaylist.length) return;
        const wasPlaying = this.audioPlaying;
        this.stopAudioLoop();
        this.audioIndex = idx;
        this.audioRevealDetails = !this.audioListenFirst;
        this.render();
        if (wasPlaying) this.startAudioLoop();
      });
    });
  }

  private cancellableSleep(ms: number, token: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (token !== this.audioRunToken) {
        resolve(false);
        return;
      }
      this.audioSleepResolve = () => resolve(false);
      this.audioSleepTimer = window.setTimeout(() => {
        this.audioSleepTimer = null;
        this.audioSleepResolve = null;
        resolve(token === this.audioRunToken);
      }, ms);
    });
  }

  private stopAudioLoop(): void {
    this.audioRunToken += 1;
    this.audioPlaying = false;
    if (this.audioSleepTimer !== null) {
      window.clearTimeout(this.audioSleepTimer);
      this.audioSleepTimer = null;
    }
    if (this.audioSleepResolve) {
      const fn = this.audioSleepResolve;
      this.audioSleepResolve = null;
      fn();
    }
    this.audio.stopSpeech();
  }

  private pauseAudioLoop(): void {
    this.stopAudioLoop();
    this.audioStatusText = '已暂停 · 点击继续播放';
    this.render();
  }

  private startAudioLoop(): void {
    if (this.audioPlaylist.length === 0) return;
    this.stopAudioLoop();
    this.audioPlaying = true;
    if (this.audioSessionStartedAt === 0) {
      this.audioSessionStartedAt = performance.now();
    }
    const token = this.audioRunToken;
    this.render();
    void this.runAudioLoop(token);
  }

  private async runAudioLoop(token: number): Promise<void> {
    while (token === this.audioRunToken && this.audioPlaying && this.audioIndex < this.audioPlaylist.length) {
      const item = this.audioPlaylist[this.audioIndex];
      this.audioRevealDetails = !this.audioListenFirst;
      this.audioStatusText = `🔊 正在播报第 ${this.audioIndex + 1}/${this.audioPlaylist.length} 词（${this.audioSpeed}x · ${this.audioRepeats} 遍）...`;
      this.render();

      for (let rep = 1; rep <= this.audioRepeats; rep += 1) {
        if (token !== this.audioRunToken) return;
        this.audioStatusText = `🔊 第 ${rep}/${this.audioRepeats} 遍播报 · ${this.audioSpeed}x`;
        const statusEl = this.element.querySelector('[data-audio-ui="status"]');
        if (statusEl) statusEl.textContent = this.audioStatusText;

        await this.audio.playWordAsync(item.id, item.headword, { playbackRate: this.audioSpeed });
        if (token !== this.audioRunToken) return;
        if (rep < this.audioRepeats) {
          const ok = await this.cancellableSleep(450, token);
          if (!ok) return;
        }
      }

      if (this.audioListenFirst) {
        this.audioStatusText = '💭 思考 2 秒，脑海回忆中文释义与拼写...';
        const statusEl = this.element.querySelector('[data-audio-ui="status"]');
        if (statusEl) statusEl.textContent = this.audioStatusText;
        const ok = await this.cancellableSleep(1800, token);
        if (!ok) return;

        this.audioRevealDetails = true;
        this.audioStatusText = '💡 已揭晓释义与例句';
        this.render();
      }

      this.audioListenedIds.add(item.id);
      const okHold = await this.cancellableSleep(2100, token);
      if (!okHold) return;

      if (this.audioIndex + 1 >= this.audioPlaylist.length) {
        this.finishAudioImmersion();
        return;
      }
      this.audioIndex += 1;
    }
  }

  private finishAudioImmersion(): void {
    const count = Math.max(1, this.audioListenedIds.size);
    const dur = this.audioSessionStartedAt > 0 ? performance.now() - this.audioSessionStartedAt : count * 2500;
    const listenedIds = Array.from(this.audioListenedIds);
    this.stopAudioLoop();
    this.audioSessionStartedAt = 0;
    this.audioSummary = this.reviewController.completeAudioImmersionSession(count, {
      subject: this.subject,
      isWarmupPreview: this.audioIsWarmup,
      durationMs: Math.round(dur),
      wordIds: listenedIds,
    });
    this.render();
  }

  // =========================================================================
  // Tab 5: Searchable Learned Word Notebook Events
  // =========================================================================

  private wireNotebookEvents(): void {
    const searchInput = this.element.querySelector<HTMLInputElement>('[data-rlist="search"]');
    searchInput?.addEventListener('input', () => {
      const pos = searchInput.selectionStart ?? searchInput.value.length;
      this.searchQuery = searchInput.value;
      this.render();
      const refreshed = this.element.querySelector<HTMLInputElement>('[data-rlist="search"]');
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-rlist-audio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.rlistAudio;
        const text = btn.dataset.rlistText ?? '';
        if (wid) void this.audio.playWord(wid, text);
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-rlist-spell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.rlistSpell;
        const item = wid ? this.reviewController.bankById.get(wid) : undefined;
        if (item) this.launchSpotlightSpelling(item);
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-rlist-fc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.rlistFc;
        const item = wid ? this.reviewController.bankById.get(wid) : undefined;
        if (item) this.launchSpotlightFlashcard(item);
      });
    });

    this.element.querySelector('[data-rlist="batch-spell"]')?.addEventListener('click', () => {
      this.openTab('spelling');
    });
    this.element.querySelector('[data-rlist="batch-fc"]')?.addEventListener('click', () => {
      this.openTab('flashcards');
    });
    this.element.querySelector('[data-rlist="warmup-spell"]')?.addEventListener('click', () => {
      this.activeTab = 'spelling';
      this.initTabData(true);
      this.render();
    });
  }

  private launchSpotlightSpelling(item: VocabItem): void {
    this.stopAudioLoop();
    this.reviewController.cancelActiveSession();
    this.activeTab = 'spelling';
    this.spellSummary = null;
    this.spellCard = null;
    this.spellRemediationPassed = false;
    this.spotlightSpell = {
      item,
      blindAudioOnly: this.spellBlindAudio,
      hintRevealCount: 0,
      maxHintLetters: countRevealableLetters(item.headword),
      awaitingContinue: false,
      lastGrade: null,
    };
    this.render();
    if (!this.audio.isMuted()) {
      void this.audio.playWord(item.id, item.headword);
    }
  }

  private launchSpotlightFlashcard(item: VocabItem): void {
    this.stopAudioLoop();
    this.reviewController.cancelActiveSession();
    this.activeTab = 'flashcards';
    this.fcSummary = null;
    this.fcCard = null;
    this.spotlightFc = { item, flipped: false };
    this.render();
    if (!this.audio.isMuted()) {
      void this.audio.playWord(item.id, item.headword);
    }
  }

  // =========================================================================
  // Keyboard Shortcuts (1-3, Space, Enter, R, H, Esc)
  // =========================================================================

  handleKey(e: KeyboardEvent): boolean {
    const tag = document.activeElement?.tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA';

    if (e.key === 'Escape') {
      if (inInput) {
        (document.activeElement as HTMLElement).blur();
        return true;
      }
      e.preventDefault();
      this.stopAudioLoop();
      this.reviewController.cancelActiveSession();
      this.callbacks.onReturnHub();
      return true;
    }

    if (this.activeTab === 'flashcards') {
      if (this.fcSummary) return false;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        const it = this.spotlightFc ? this.spotlightFc.item : this.fcCard?.item;
        if (it) void this.audio.playWord(it.id, it.headword);
        return true;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        const flipped = this.spotlightFc ? this.spotlightFc.flipped : Boolean(this.fcCard?.flipped);
        if (!flipped && (this.fcCard || this.spotlightFc)) {
          e.preventDefault();
          this.flipCurrentFlashcard();
          return true;
        }
      }
      if (this.fcCard?.flipped) {
        if (e.key === '1') {
          e.preventDefault();
          this.submitFlashcardRating('forgot');
          return true;
        }
        if (e.key === '2') {
          e.preventDefault();
          this.submitFlashcardRating('fuzzy');
          return true;
        }
        if (e.key === '3') {
          e.preventDefault();
          this.submitFlashcardRating('solid');
          return true;
        }
      }
      return false;
    }

    if (this.activeTab === 'spelling') {
      if (this.spellSummary) return false;
      const awaiting = this.spotlightSpell
        ? this.spotlightSpell.awaitingContinue
        : Boolean(this.spellCard?.awaitingContinue);

      if (awaiting) {
        if (inInput) return false;
        if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          const it = this.spotlightSpell ? this.spotlightSpell.item : this.spellCard?.item;
          if (it) void this.audio.playWord(it.id, it.headword);
          return true;
        }
        const lastGrade = this.spotlightSpell ? this.spotlightSpell.lastGrade : this.spellCard?.lastGrade;
        const isMiss = Boolean(lastGrade && !lastGrade.correct);
        if (
          (!isMiss || this.spellRemediationPassed) &&
          (e.key === 'Enter' || e.key === ' ') &&
          performance.now() >= this.spellAllowKeyAdvanceAfter
        ) {
          e.preventDefault();
          this.advanceCurrentSpelling();
          return true;
        }
        return false;
      }

      if (inInput) return false;

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        const it = this.spotlightSpell ? this.spotlightSpell.item : this.spellCard?.item;
        if (it) void this.audio.playWord(it.id, it.headword);
        return true;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        this.triggerSpellingHint();
        return true;
      }
      return false;
    }

    if (this.activeTab === 'quiz') {
      if (this.quizSummary || !this.quizPrompt) return false;
      if (this.quizLastResult) {
        if (inInput) return false;
        if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          void this.audio.playWord(this.quizPrompt.item.id, this.quizPrompt.item.headword);
          return true;
        }
        const isMiss = !this.quizLastResult.correct;
        if (
          (!isMiss || this.quizRemediationPassed) &&
          (e.key === 'Enter' || e.key === ' ') &&
          performance.now() >= this.quizAllowKeyAdvanceAfter
        ) {
          e.preventDefault();
          this.advanceQuizPrompt();
          return true;
        }
        return false;
      }
      if (inInput) return false;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        void this.audio.playWord(this.quizPrompt.item.id, this.quizPrompt.item.headword);
        return true;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        this.triggerQuizHint();
        return true;
      }
      if (this.quizPrompt.inputMode === 'choice') {
        const idxMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
        if (e.key in idxMap) {
          const ch = this.quizPrompt.choices?.[idxMap[e.key]];
          if (ch) {
            e.preventDefault();
            this.submitQuizChoice(ch.id);
            return true;
          }
        }
      }
      return false;
    }

    if (this.activeTab === 'audio') {
      if (inInput || this.audioSummary || this.audioPlaylist.length === 0) return false;
      if (e.key === ' ') {
        e.preventDefault();
        if (this.audioPlaying) this.pauseAudioLoop();
        else this.startAudioLoop();
        return true;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        const cur = this.audioPlaylist[this.audioIndex];
        if (cur) void this.audio.playWord(cur.id, cur.headword, { playbackRate: this.audioSpeed });
        return true;
      }
      return false;
    }

    return false;
  }

  destroy(): void {
    this.stopAudioLoop();
    clearRemediationBodyMask();
    this.reviewController.cancelActiveSession();
    this.element.remove();
  }
}
