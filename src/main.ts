import { AudioEngine } from './engine/audio';
import { DiagnosticSession } from './engine/diagnostic';
import {
  fetchEddeAuthMe,
  getAuthAccountUrl,
  getAuthLoginUrl,
  logoutEddeAuth,
  promptSyncConflictChoice,
  pullEddeCloudSave,
  type EddeAuthUser,
} from './engine/edde-auth-sdk';
import {
  getLionCloudVersion,
  normalizePersistedState,
  pushLionCloudSave,
  setLionCloudSync,
  setLionCloudVersion,
  StorageService,
} from './engine/storage';
import { EpisodeController, type EpisodeStepResult } from './game/episode-controller';
import { registerOmGameBridge } from './game/om-bridge';
import { ReviewController } from './game/review-controller';
import { VnVfxCanvas } from './game/vn-vfx';
import {
  BGM_PRESETS,
  type AudioManifest,
  type BgmPresetId,
  type DataManifest,
  type DiagnosticDataset,
  type DistractorIndex,
  type EpisodePhase,
  type PartnerSkillDef,
  type PartnerSkillId,
  type PersistedState,
  type SprintTrack,
  type StemSubjectFilter,
  type StudyScope,
  type UkUsVariantsData,
  type VocabItem,
} from './types';
import { renderCampusHub } from './ui/campus-hub';
import { LionBlossomView } from './ui/blossom-view';
import { DailyStatsModal } from './ui/daily-stats-modal';
import { DialogueDeckView, type DuelSubmission } from './ui/dialogue-deck';
import {
  BackupModal,
  BadgesDrawerModal,
  BgmPresetModal,
  DiagnosticReportModal,
  DiagnosticScreenView,
  EpisodeSummaryModal,
  EvidenceNotebookModal,
  PartnerSkillModal,
  RedPenLeechModal,
} from './ui/overlays';
import { ReviewCenterView, type ReviewTabId } from './ui/review-center';
import { createSandboxPill, VnStageView } from './ui/vn-stage';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

class LionCityTransferApp {
  private readonly appRoot: HTMLElement;
  private readonly viewRoot: HTMLElement;
  private readonly overlayRoot: HTMLElement;
  private readonly toastSlot: HTMLElement;
  private readonly vfx: VnVfxCanvas;

  private readonly storage = new StorageService();
  private readonly audio = new AudioEngine();
  private controller!: EpisodeController;
  private reviewController!: ReviewController;
  private manifest!: DataManifest;
  private diagnosticDataset!: DiagnosticDataset;
  private ukUsVariants!: UkUsVariantsData;
  private bank: VocabItem[] = [];

  private stageView: VnStageView | null = null;
  private deckView: DialogueDeckView | null = null;
  private diagnosticView: DiagnosticScreenView | null = null;
  private diagnosticSession: DiagnosticSession | null = null;
  private reviewView: ReviewCenterView | null = null;
  private blossomView: LionBlossomView | null = null;

  private activeModalCleanup: (() => void) | null = null;
  private pauseModalOpen = false;
  private pendingLeechItem: VocabItem | null = null;
  private toastTimer: number | null = null;

  constructor(appRoot: HTMLElement, canvasEl: HTMLCanvasElement) {
    this.appRoot = appRoot;
    this.vfx = new VnVfxCanvas(canvasEl);

    this.viewRoot = document.createElement('div');
    this.viewRoot.style.display = 'flex';
    this.viewRoot.style.flexDirection = 'column';
    this.viewRoot.style.flex = '1';
    this.viewRoot.style.minHeight = '0';

    this.overlayRoot = document.createElement('div');
    this.toastSlot = document.createElement('div');
    this.toastSlot.className = 'toast-slot';
    this.toastSlot.setAttribute('aria-live', 'polite');
  }

  async boot(): Promise<void> {
    this.vfx.start();

    try {
      const storageInit = await this.storage.init();
      this.manifest = await fetchJson<DataManifest>('./data/manifest.json');

      const [packArrays, diagnosticDataset, distractorIndex, ukUsVariants, audioManifest] =
        await Promise.all([
          Promise.all(this.manifest.packs.map((p) => fetchJson<VocabItem[]>(p.file))),
          fetchJson<DiagnosticDataset>(this.manifest.diagnostic),
          fetchJson<DistractorIndex>(this.manifest.distractorIndex),
          fetchJson<UkUsVariantsData>(this.manifest.ukUsVariants),
          fetchJson<AudioManifest>(this.manifest.audioManifest),
        ]);

      const seenIds = new Set<string>();
      const bank: VocabItem[] = [];
      for (const pack of packArrays) {
        for (const item of pack) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            bank.push(item);
          }
        }
      }

      this.diagnosticDataset = diagnosticDataset;
      this.ukUsVariants = ukUsVariants;
      this.bank = bank;
      this.audio.init(
        audioManifest,
        storageInit.state.profile.muted,
        storageInit.state.profile.bgmMuted,
        storageInit.state.profile.bgmPreset
      );

      this.controller = new EpisodeController({
        bank,
        distractorIndex,
        ukUsVariants,
        state: storageInit.state,
        storage: this.storage,
        audio: this.audio,
      });

      this.reviewController = new ReviewController({
        controller: this.controller,
        ukUsVariants,
        storage: this.storage,
        audio: this.audio,
      });

      this.appRoot.innerHTML = '';
      if (this.storage.getIsSandboxed()) {
        this.appRoot.appendChild(createSandboxPill(() => this.openBackupModal()));
      }
      this.appRoot.appendChild(this.viewRoot);
      this.appRoot.appendChild(this.overlayRoot);
      this.appRoot.appendChild(this.toastSlot);

      registerOmGameBridge({
        controller: this.controller,
        reviewController: this.reviewController,
        ukUsVariants: this.ukUsVariants,
        onActionStartEpisode: (targetId) => this.startEpisode(targetId),
        onActionStartDiagnostic: () => this.startDiagnostic(),
        onActionOpenHub: () => this.showHub(),
        onActionOpenReview: () => this.openReviewCenter(),
        onActionRefreshUi: () => this.syncUiFromController(),
        onActionChooseSkill: (id) => this.handleChooseSkill(id),
      });

      this.wireGlobalEvents();
      this.showHub();
      void this.initCloudAuth(storageInit.state);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.appRoot.innerHTML = `
        <div class="boot-screen">
          <div class="boot-card">
            <div class="boot-emblem">!</div>
            <h1 class="boot-title">无法加载《狮城转学生》</h1>
            <p class="boot-subtitle">${escapeHtml(msg)}</p>
            <p class="boot-subtitle">请双击 <strong>Start-LionCityTransfer.bat</strong> 或运行 <code>node serve.mjs</code> 启动。</p>
          </div>
        </div>
      `;
    }
  }

  private async initCloudAuth(initialState: PersistedState): Promise<void> {
    if (this.storage.getBackendKind() === 'portable-file') return;
    const me = await fetchEddeAuthMe();
    if (me.offline) return;

    let authUser: EddeAuthUser | null = me.authenticated ? me.user : null;
    let syncText = '☁️ 已同步';
    const authBar = document.createElement('div');
    authBar.className = 'edde-auth-bar';
    this.appRoot.insertBefore(authBar, this.appRoot.firstChild);

    const renderBar = () => {
      if (authUser) {
        authBar.innerHTML = `
          <div class="edde-auth-pill is-authed">
            <span>${escapeHtml(authUser.avatar || '🎋')} <strong>${escapeHtml(authUser.displayName)}</strong></span>
            <span class="edde-auth-chip" id="edde-sync-status">${escapeHtml(syncText)}</span>
            <a class="edde-auth-link" href="${escapeHtml(getAuthAccountUrl())}">账号中心</a>
            <button type="button" class="edde-auth-btn" id="edde-btn-logout">退出</button>
          </div>
        `;
        authBar.querySelector('#edde-btn-logout')?.addEventListener('click', async () => {
          await logoutEddeAuth();
          authUser = null;
          setLionCloudSync(null);
          renderBar();
        });
      } else {
        authBar.innerHTML = `
          <div class="edde-auth-pill">
            <span class="edde-auth-guest">本地离线进度</span>
            <a class="edde-auth-login-btn" href="${escapeHtml(getAuthLoginUrl())}">🔐 登录云端保存进度</a>
          </div>
        `;
      }
    };

    renderBar();
    if (!authUser) {
      setLionCloudSync(null);
      return;
    }

    const uid = authUser.id;
    const statusCb = (st: string) => {
      syncText = st;
      const el = authBar.querySelector('#edde-sync-status');
      if (el) el.textContent = st;
    };

    const cloud = await pullEddeCloudSave<PersistedState>('lion-city-transfer');
    if (!cloud.ok) {
      setLionCloudSync(uid, statusCb);
      return;
    }

    const cloudState =
      cloud.exists && cloud.data
        ? normalizePersistedState(cloud.data as unknown as Record<string, unknown>).state
        : null;
    const localCards = Object.keys(initialState.cards || {}).length;
    const cloudCards = cloudState ? Object.keys(cloudState.cards || {}).length : 0;
    const storedVer = getLionCloudVersion(uid);

    if (cloudState && cloudCards > 0 && localCards === 0) {
      setLionCloudVersion(cloud.version, uid);
      await this.storage.saveState(cloudState, { skipCloudPush: true });
      window.location.reload();
      return;
    }
    if (localCards > 0 && (!cloudState || cloudCards === 0)) {
      setLionCloudSync(uid, statusCb);
      await pushLionCloudSave(initialState, true);
      return;
    }
    if (cloudState && cloudCards > 0 && localCards > 0 && storedVer !== cloud.version) {
      const choice = await promptSyncConflictChoice({
        appName: '狮城转学生',
        localSummary: `已学 ${localCards} 词 · 历史场次 ${initialState.sessions.length} 场`,
        cloudSummary: `已学 ${cloudCards} 词 · 历史场次 ${cloudState.sessions.length} 场`,
      });
      if (choice === 'cloud') {
        setLionCloudVersion(cloud.version, uid);
        await this.storage.saveState(cloudState, { skipCloudPush: true });
        window.location.reload();
        return;
      }
      setLionCloudVersion(cloud.version, uid);
      setLionCloudSync(uid, statusCb);
      await pushLionCloudSave(initialState, true);
      return;
    }
    if (cloud.exists) setLionCloudVersion(cloud.version, uid);
    setLionCloudSync(uid, statusCb);
  }

  private wireGlobalEvents(): void {
    const unlock = () => {
      this.audio.unlock();
      if (this.controller && !this.audio.isBgmMuted() && !this.audio.isMuted()) {
        const mode = this.controller.getMode();
        if (mode === 'hub' || mode === 'review') this.audio.startBgm('campus');
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', (e) => {
      unlock();
      this.handleGlobalKey(e);
    });
  }

  private handleGlobalKey(e: KeyboardEvent): void {
    if (this.activeModalCleanup) return;

    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';
    const mode = this.controller.getMode();

    if (mode === 'episode') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.openPauseModal();
        return;
      }
      if (!isTyping && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        void this.toggleMute();
        return;
      }
      if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        this.toggleStageCollapse();
        return;
      }
      this.deckView?.handleKey(e);
      return;
    }

    if (mode === 'diagnostic') {
      this.diagnosticView?.handleKey(e);
      return;
    }

    if (mode === 'review') {
      if (!isTyping && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        void this.toggleMute();
        return;
      }
      this.reviewView?.handleKey(e);
      return;
    }

    if (mode === 'blossom') {
      this.blossomView?.handleKey(e);
      return;
    }

    if (!isTyping && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      void this.toggleMute();
    }
  }

  private clearActiveView(): void {
    this.closeActiveModal();
    this.reviewView?.destroy();
    this.reviewView = null;
    this.blossomView?.destroy();
    this.blossomView = null;
    this.reviewController?.cancelActiveSession();
    this.audio.stopSpeech();
    this.stageView?.destroy();
    this.stageView = null;
    this.deckView?.destroy();
    this.deckView = null;
    this.diagnosticView?.destroy();
    this.diagnosticView = null;
    this.diagnosticSession = null;
    this.pendingLeechItem = null;
    this.viewRoot.innerHTML = '';
  }

  private closeActiveModal(): void {
    if (this.activeModalCleanup) {
      const fn = this.activeModalCleanup;
      this.activeModalCleanup = null;
      fn();
    }
    this.pauseModalOpen = false;
    this.overlayRoot.innerHTML = '';
  }

  private showToast(msg: string): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastSlot.innerHTML = `<div class="toast-pill">${escapeHtml(msg)}</div>`;
    this.toastTimer = window.setTimeout(() => {
      this.toastSlot.innerHTML = '';
      this.toastTimer = null;
    }, 2400);
  }

  // =========================================================================
  // Campus Hub View
  // =========================================================================

  showHub(): void {
    this.clearActiveView();
    this.controller.setMode('hub');
    this.renderHubIntoView();
  }

  private renderHubIntoView(): void {
    if (this.controller.getMode() !== 'hub') return;
    const state = this.controller.getPersistedState();
    const metrics = this.controller.getHubMetrics();
    const reviewOverview = this.reviewController.getReviewOverview();
    const nextEpisode = this.controller.getNextRecommendedEpisode();

    renderCampusHub(
      this.viewRoot,
      {
        profile: state.profile,
        metrics,
        reviewOverview,
        nextEpisode,
        manifestLicense: this.manifest.license,
      },
      {
        onStartEpisode: (targetId) => this.startEpisode(targetId),
        onStartDiagnostic: () => this.startDiagnostic(),
        onOpenReview: (tab) => this.openReviewCenter(tab),
        onOpenBlossom: () => this.openBlossom(),
        onChangeTrack: (track: SprintTrack) => {
          void this.controller.setTrack(track);
          this.renderHubIntoView();
          const msg =
            track === 'A'
              ? '已切换 Track A（初三→中四衔接：自动开启 650 词 Bridge + 中文提示）'
              : track === 'C'
                ? '已切换 Track C（冲 A 拔高：优先 P1 → P2 → P0）'
                : '已切换 Track B（标准冲刺：P0 → P1 → P2）';
          this.showToast(msg);
        },
        onChangeStudyScope: (scope: StudyScope) => {
          void this.controller.setStudyScope(scope);
          this.renderHubIntoView();
          const label =
            scope === 'stem'
              ? '已切换：🔬 数理化 STEM 特训模式（强化英式听课听力）'
              : scope === 'all'
                ? '已切换：🌐 英语 + 数理化 全部词库混合模式'
                : '已切换：📖 英语 O-Level 1184 模式';
          this.showToast(label);
        },
        onToggleStemSubject: (subject: keyof StemSubjectFilter) => {
          const cur = this.controller.getStemFilter();
          const want = !cur[subject];
          void this.controller.setStemFilter({ [subject]: want });
          const after = this.controller.getStemFilter();
          this.renderHubIntoView();
          if (after[subject] !== want) {
            this.showToast('数理化模式下至少需保留 1 个科目');
          }
        },
        onToggleBridge: (enabled: boolean) => {
          void this.controller.setIncludeBridge(enabled);
          this.renderHubIntoView();
          this.showToast(enabled ? '已开启 Bridge 衔接词包' : '已关闭 Bridge 衔接词包');
        },
        onToggleCnHints: (enabled: boolean) => {
          this.setCnHints(enabled);
        },
        onToggleMute: () => {
          this.toggleMute();
        },
        onToggleBgm: () => {
          this.toggleBgm();
        },
        onOpenDailyStats: () => this.openDailyStatsModal(),
        onOpenBackup: () => this.openBackupModal(),
        onOpenNotebook: () => this.openNotebookModal(),
        onOpenBadges: () => this.openBadgesModal(),
      }
    );
  }

  // =========================================================================
  // Library Review Center (图书馆复习自习室)
  // =========================================================================

  openReviewCenter(initialTab?: ReviewTabId): void {
    this.clearActiveView();
    this.controller.setMode('review');
    if (!this.audio.isBgmMuted() && !this.audio.isMuted()) {
      this.audio.startBgm('campus');
    }
    this.reviewView = new ReviewCenterView({
      reviewController: this.reviewController,
      audio: this.audio,
      ukUsVariants: this.ukUsVariants,
      initialTab,
      callbacks: {
        onReturnHub: () => this.showHub(),
        onToggleMute: () => this.toggleMute(),
        onToggleBgm: () => this.toggleBgm(),
        onOpenDailyStats: () => this.openDailyStatsModal(),
        onNotify: (msg) => this.showToast(msg),
      },
    });
    this.viewRoot.appendChild(this.reviewView.element);
  }

  // =========================================================================
  // Debate Club Word-Blossom (辩论社 · 词林飞花令)
  // =========================================================================

  openBlossom(): void {
    this.clearActiveView();
    this.controller.setMode('blossom');
    if (!this.audio.isBgmMuted() && !this.audio.isMuted()) {
      this.audio.startBgm('campus');
    }
    this.blossomView = new LionBlossomView({
      getState: () => this.controller.getPersistedState(),
      bank: this.bank,
      ukUsVariants: this.ukUsVariants,
      audio: this.audio,
      persistState: async () => {
        await this.storage.saveState(this.controller.getPersistedState());
      },
      getBgmPreset: () => this.controller.getBgmPreset(),
      callbacks: {
        onReturnHub: () => this.showHub(),
        onToggleMute: () => this.toggleMute(),
        onToggleBgm: () => this.toggleBgm(),
        onOpenDailyStats: () => this.openDailyStatsModal(),
        onNotify: (msg) => this.showToast(msg),
      },
    });
    this.viewRoot.appendChild(this.blossomView.element);
  }

  private setCnHints(enabled: boolean): void {
    void this.controller.setShowCnGlossInStage2(enabled);
    if (this.controller.getMode() === 'hub') {
      this.renderHubIntoView();
    } else if (this.controller.getMode() === 'episode') {
      this.stageView?.updateHud(this.controller.getHudSnapshot());
      const prompt = this.controller.getCurrentPrompt();
      if (prompt) this.deckView?.refreshCnCue(prompt);
    }
    this.showToast(enabled ? '阶段二中文提示已开启 (CN Hints ON)' : '已切换纯英 O-Level 模式 (CN Hints OFF)');
  }

  private toggleStageCollapse(): void {
    const next = !this.controller.getStageCollapsed();
    void this.controller.setStageCollapsed(next);
    if (this.controller.getMode() === 'episode' && this.stageView) {
      this.stageView.updateHud(this.controller.getHudSnapshot());
    }
    this.showToast(next ? '已折叠剧情画面 · 文字区已最大化 (V)' : '已展开剧情画面与人物立绘 (V)');
  }

  private toggleMute(): void {
    const nextMuted = !this.controller.getPersistedState().profile.muted;
    void this.controller.setMuted(nextMuted);
    this.deckView?.setMuted(nextMuted);
    if (this.controller.getMode() === 'hub') {
      this.renderHubIntoView();
    } else if (this.controller.getMode() === 'review') {
      this.reviewView?.syncAudioPills();
    } else if (this.controller.getMode() === 'blossom') {
      this.blossomView?.syncAudioPills();
    } else if (this.stageView) {
      this.stageView.updateHud(this.controller.getHudSnapshot());
    }
    this.showToast(nextMuted ? '已静音（纯视觉模式）' : '已开启英式语音与庭审音效');
  }

  private toggleBgm(): void {
    this.openBgmPickerModal();
  }

  private openBgmPickerModal(): void {
    this.closeActiveModal();
    const current = this.controller.getBgmPreset();
    const modal = new BgmPresetModal(current, {
      onSelectPreset: (preset) => {
        void this.selectBgmPreset(preset);
      },
      onClose: () => {
        this.activeModalCleanup = null;
      },
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private async selectBgmPreset(preset: BgmPresetId): Promise<void> {
    this.audio.unlock();
    await this.controller.setBgmPreset(preset);
    if (this.controller.getMode() === 'hub') {
      this.renderHubIntoView();
    } else if (this.controller.getMode() === 'review') {
      this.reviewView?.syncAudioPills();
    } else if (this.controller.getMode() === 'blossom') {
      this.blossomView?.syncAudioPills();
    } else if (this.stageView) {
      this.stageView.updateHud(this.controller.getHudSnapshot());
    }
    const meta = BGM_PRESETS.find((p) => p.id === preset);
    this.showToast(
      preset === 'off'
        ? '🔇 助学轻音乐已关闭'
        : `🎵 轻音乐已切换：${meta?.icon ?? '🎵'} ${meta?.labelCn ?? preset}`
    );
  }

  private openBackupModal(): void {
    const wasEp = this.controller.getMode() === 'episode' && this.deckView !== null;
    if (wasEp) this.deckView?.setPaused(true);

    this.closeActiveModal();
    const modal = new BackupModal({
      getExportJson: () => this.controller.exportBackupJson(),
      getTransferCode: () => this.controller.exportTransferCode(),
      portableSavePath: this.controller.getPortableSavePath(),
      lastSavedAt: this.controller.getLastSavedAt(),
      onImportJson: async (raw) => {
        const summary = await this.controller.importBackup(raw);
        if (this.controller.getMode() === 'hub') this.renderHubIntoView();
        return summary;
      },
      onClose: () => {
        this.activeModalCleanup = null;
        if (wasEp && !this.pauseModalOpen) this.deckView?.setPaused(false);
      },
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private openNotebookModal(): void {
    this.closeActiveModal();
    const modal = new EvidenceNotebookModal(this.controller.getEvidenceNotebook(), {
      onPlayAudio: (wid, word) => {
        void this.audio.playWord(wid, word);
      },
      onClose: () => {
        this.activeModalCleanup = null;
      },
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private openBadgesModal(): void {
    this.closeActiveModal();
    const unlocked = this.controller.getHubMetrics().unlockedBadgeIds;
    const modal = new BadgesDrawerModal(unlocked, () => {
      this.activeModalCleanup = null;
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private openDailyStatsModal(): void {
    this.closeActiveModal();
    const isHub = this.controller.getMode() === 'hub';
    const modal = new DailyStatsModal({
      getSnapshot: () => this.controller.getDailyStatsSnapshot(),
      bankById: this.controller.bankById,
      onChangeGoal: async (goal) => {
        await this.controller.setDailyWordGoal(goal);
        if (this.controller.getMode() === 'hub') {
          this.renderHubIntoView();
        } else if (this.controller.getMode() === 'review') {
          this.reviewView?.syncAudioPills();
        }
        this.showToast(`🎯 每日背词目标已调整为 ${goal} 词/天`);
      },
      onPlayAudio: (wid, word) => {
        void this.audio.playWord(wid, word);
      },
      onOpenReview: isHub ? () => this.openReviewCenter() : undefined,
      onClose: () => {
        this.activeModalCleanup = null;
      },
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  // =========================================================================
  // 42-Item Diagnostic Placement Flow (Guided by Ms Tan)
  // =========================================================================

  startDiagnostic(): void {
    this.clearActiveView();
    this.controller.setMode('diagnostic');
    this.diagnosticSession = new DiagnosticSession(this.diagnosticDataset);
    this.diagnosticView = new DiagnosticScreenView({
      onSelectChoice: (choiceId, selectedAtMs) =>
        this.handleDiagnosticChoice(choiceId, selectedAtMs),
      onPlayWordText: (word) => {
        void this.audio.playWord(`diag_${word}`, word);
      },
      onCancel: () => this.showHub(),
    });
    this.viewRoot.appendChild(this.diagnosticView.element);
    this.showNextDiagnosticItem();
  }

  private showNextDiagnosticItem(): void {
    if (!this.diagnosticSession || !this.diagnosticView) return;
    const next = this.diagnosticSession.currentItem(performance.now());
    if (!next) {
      this.showHub();
      return;
    }
    this.diagnosticView.showItem(
      next.item,
      next.choices,
      this.diagnosticSession.currentIndex,
      this.diagnosticSession.total
    );
    if (!this.audio.isMuted() && !next.item.is_pseudoword) {
      void this.audio.playWord(next.item.id, next.item.headword);
    }
  }

  private handleDiagnosticChoice(choiceId: string, selectedAtMs?: number): void {
    if (!this.diagnosticSession) return;
    const out = this.diagnosticSession.submit(choiceId, selectedAtMs ?? performance.now());
    this.audio.playSfx('text_blip', 1);

    if (out.completed && out.result) {
      const res = out.result;
      void this.controller.applyDiagnosticResult(res).then(() => {
        this.showHub();
        const modal = new DiagnosticReportModal(res, {
          onStartCase: () => {
            this.activeModalCleanup = null;
            this.startEpisode();
          },
          onReturnHub: () => {
            this.activeModalCleanup = null;
          },
        });
        this.overlayRoot.appendChild(modal.element);
        this.activeModalCleanup = () => modal.destroy();
      });
      return;
    }
    this.showNextDiagnosticItem();
  }

  // =========================================================================
  // 4-Act Visual Novel × Ace Attorney Episode Flow
  // =========================================================================

  startEpisode(episodeOrCaseId?: string): void {
    this.clearActiveView();
    const step = this.controller.startEpisode(episodeOrCaseId);
    this.mountTheaterShell();
    this.applyEpisodeStep(step, null);
  }

  private mountTheaterShell(): void {
    const theater = document.createElement('div');
    theater.className = 'vn-theater';
    theater.classList.toggle('is-stage-collapsed', this.controller.getStageCollapsed());

    this.stageView = new VnStageView({
      onToggleCnHints: () => {
        void this.setCnHints(!this.controller.getShowCnGlossInStage2());
      },
      onToggleStageCollapse: () => this.toggleStageCollapse(),
      onToggleBgm: () => {
        void this.toggleBgm();
      },
      onToggleMute: () => {
        void this.toggleMute();
      },
      onPause: () => this.openPauseModal(),
    });

    this.deckView = new DialogueDeckView({
      onAdvanceDialogue: () => {
        const prev = this.controller.getCurrentPhase();
        const next = this.controller.advanceDialogue();
        this.applyEpisodeStep(next, prev);
      },
      onSkipDialogue: () => {
        const prev = this.controller.getCurrentPhase();
        const next = this.controller.skipDialogue();
        this.applyEpisodeStep(next, prev);
      },
      onTextBlip: () => {
        this.audio.playSfx('text_blip', 1);
      },
      onTalkingStateChange: (talking) => {
        const dlg = this.controller.getCurrentDialogue();
        if (!dlg || !this.stageView) return;
        const hud = this.controller.getHudSnapshot();
        const spk = dlg.currentLine.speaker;
        const side =
          spk === hud.partner ? 'left' : spk === hud.rival ? 'right' : 'none';
        this.stageView.updateHud(hud, {
          speakingSide: side,
          partnerEmotion: spk === hud.partner ? dlg.currentLine.emotion : hud.partnerEmotion,
          rivalEmotion: spk === hud.rival ? dlg.currentLine.emotion : hud.rivalEmotion,
          talking,
          showRival:
            hud.partner !== hud.rival &&
            (hud.phase !== 'dialogue_intro' || spk === hud.rival),
        });
      },
      onSubmitDuel: (sub) => this.handleDuelSubmit(sub),
      onDuelAdvanceReady: () => this.handleDuelAdvanceReady(),
      onReplayAudio: (wordId) => {
        const it = this.controller.bankById.get(wordId);
        if (it) void this.audio.playWord(it.id, it.headword);
      },
      onSwiftSkip: () => this.handleSwiftSkip(),
      ukUsVariants: this.controller.getUkUsVariants(),
    });

    theater.appendChild(this.stageView.element);
    theater.appendChild(this.deckView.element);
    this.viewRoot.appendChild(theater);
  }

  private applyEpisodeStep(step: EpisodeStepResult, prevPhase: EpisodePhase | null): void {
    const hud = step.hud;

    if (step.phase === 'dialogue_solved' && prevPhase !== 'dialogue_solved') {
      this.vfx.triggerSplash('case_solved');
      this.stageView?.triggerStageShake();
    } else if (
      (step.phase === 'dialogue_court' || step.phase === 'dialogue_boss') &&
      prevPhase !== step.phase
    ) {
      this.stageView?.triggerStageShake();
    }

    if (step.phase === 'partner_skill_draft') {
      this.stageView?.updateHud(hud, { speakingSide: 'left', showRival: false });
      const opts = step.skillOptions ?? this.controller.getPartnerSkillOptions();
      this.openPartnerSkillModal(opts);
      return;
    }

    if (step.phase === 'episode_complete') {
      this.stageView?.updateHud(hud, {
        speakingSide: 'left',
        partnerEmotion: 'happy',
        showRival: false,
      });
      const summary = step.summary ?? this.controller.getLastEpisodeSummary();
      if (summary) {
        this.openEpisodeSummaryModal(summary);
      } else {
        this.showHub();
      }
      return;
    }

    if (step.dialogue) {
      this.closeActiveModal();
      const line = step.dialogue.currentLine;
      const spk = line.speaker;
      const side = spk === hud.partner ? 'left' : spk === hud.rival ? 'right' : 'none';
      const showRival =
        hud.partner !== hud.rival &&
        (hud.phase !== 'dialogue_intro' || spk === hud.rival);
      this.stageView?.updateHud(hud, {
        speakingSide: side,
        partnerEmotion: spk === hud.partner ? line.emotion : hud.partnerEmotion,
        rivalEmotion: spk === hud.rival ? line.emotion : hud.rivalEmotion,
        talking: true,
        showRival,
      });
      this.deckView?.showDialogue(step.dialogue);
      return;
    }

    if (step.prompt) {
      this.closeActiveModal();
      const showRival =
        hud.partner !== hud.rival && hud.phase !== 'investigation_scan';
      this.stageView?.updateHud(hud, {
        speakingSide: 'none',
        showRival,
      });
      this.deckView?.showPrompt(step.prompt, hud.muted);

      if (!hud.muted && step.prompt.stage === 1) {
        void this.audio.playWord(step.prompt.item.id, step.prompt.item.headword);
      }
    }
  }

  private handleDuelSubmit(sub: DuelSubmission): void {
    const ev = sub.timedOut
      ? this.controller.submitTimeout()
      : sub.choiceId !== undefined
        ? this.controller.submitChoiceAnswer(sub.choiceId, {
            rtMs: sub.rtMs,
            usedHint: sub.usedHint,
          })
        : this.controller.submitProductionAnswer(sub.typedAnswer ?? '', {
            rtMs: sub.rtMs,
            usedHint: sub.usedHint,
          });

    const hud = this.controller.getHudSnapshot();
    const showRival = hud.partner !== hud.rival && hud.phase !== 'investigation_scan';

    if (ev.correct) {
      this.stageView?.updateHud(hud, {
        speakingSide: 'left',
        partnerEmotion: ev.partnerQuip?.emotion ?? (ev.isCrit ? 'excited' : 'happy'),
        rivalEmotion: ev.rivalDamage > 0 ? 'shocked' : hud.rivalEmotion,
        showRival,
      });

      if (ev.callout === 'TAKE THAT!') {
        this.vfx.triggerSplash('take_that');
        this.stageView?.triggerStageShake();
        this.stageView?.triggerRivalRecoil(ev.rivalQuip);
      } else if (ev.callout === 'CRITICAL OBJECTION!') {
        this.vfx.triggerSplash('critical');
        this.stageView?.triggerStageShake();
        this.stageView?.triggerRivalRecoil(ev.rivalQuip);
      } else if (ev.callout === 'OBJECTION!') {
        this.vfx.triggerSplash('objection');
        this.stageView?.triggerStageShake();
        this.stageView?.triggerRivalRecoil(ev.rivalQuip);
      } else {
        this.vfx.triggerClueLock(undefined, ev.isCrit);
        this.stageView?.triggerPartnerCheer(ev.partnerQuip);
      }

      if (ev.suspicionCleared) {
        this.vfx.triggerCluePurged(this.stageView?.getSuspicionTargetPoint() ?? undefined);
      }
    } else {
      this.stageView?.updateHud(hud, {
        speakingSide: showRival ? 'right' : 'left',
        partnerEmotion: ev.partnerQuip?.emotion ?? 'sweat',
        rivalEmotion: ev.rivalQuip?.emotion ?? 'smug',
        showRival,
      });
      this.vfx.triggerMissShock(undefined, this.stageView?.getSuspicionTargetPoint() ?? undefined);
      if (ev.rivalQuip && showRival) {
        this.stageView?.showQuip('right', ev.rivalQuip);
      } else if (ev.partnerQuip) {
        this.stageView?.showQuip('left', ev.partnerQuip);
      }
    }

    this.pendingLeechItem = ev.triggerLeechCard && ev.leechItem ? ev.leechItem : null;
    this.deckView?.showEvaluation(ev, sub.choiceId);
  }

  private handleDuelAdvanceReady(): void {
    if (this.pendingLeechItem) {
      const item = this.pendingLeechItem;
      this.pendingLeechItem = null;
      this.openLeechCardModal(item);
      return;
    }
    const prev = this.controller.getCurrentPhase();
    const next = this.controller.advanceAfterFeedback();
    this.applyEpisodeStep(next, prev);
  }

  private handleSwiftSkip(): void {
    const res = this.controller.swiftSkipCurrent();
    if (!res) return;
    this.audio.playSfx('clue_lock', 2);
    this.showToast(`"${res.headword}" 已标记熟词，下集复核确认`);
    this.applyEpisodeStep(res.nextStep, this.controller.getCurrentPhase());
  }

  private openLeechCardModal(item: VocabItem): void {
    this.closeActiveModal();
    if (!this.audio.isMuted()) {
      void this.audio.playWord(item.id, item.headword);
    }
    const modal = new RedPenLeechModal(item, {
      onPlayAudio: (wid) => {
        const it = this.controller.bankById.get(wid);
        if (it) void this.audio.playWord(it.id, it.headword);
      },
      onContinue: () => {
        this.activeModalCleanup = null;
        this.controller.acknowledgeLeechCard(item.id);
        const prev = this.controller.getCurrentPhase();
        const next = this.controller.advanceAfterFeedback();
        this.applyEpisodeStep(next, prev);
      },
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private openPartnerSkillModal(options: PartnerSkillDef[]): void {
    this.closeActiveModal();
    const modal = new PartnerSkillModal(options, (id) => {
      this.activeModalCleanup = null;
      this.handleChooseSkill(id);
    });
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private handleChooseSkill(skillId: PartnerSkillId | null): void {
    this.closeActiveModal();
    const prev = this.controller.getCurrentPhase();
    const next = this.controller.choosePartnerSkill(skillId);
    if (skillId && next.hud.activeSkill) {
      this.showToast(`伙伴技能已装备：${next.hud.activeSkill.nameCn}`);
    }
    this.applyEpisodeStep(next, prev);
  }

  private openEpisodeSummaryModal(summary: import('./types').EpisodeSummary): void {
    this.closeActiveModal();
    const dailySnap = this.controller.getDailyStatsSnapshot();
    const modal = new EpisodeSummaryModal(
      summary,
      {
        onNextEpisode: () => {
          this.activeModalCleanup = null;
          this.startEpisode();
        },
        onReturnHub: () => {
          this.activeModalCleanup = null;
          this.showHub();
        },
      },
      {
        uniqueWords: dailySnap.today.uniqueWords,
        newWords: dailySnap.today.newWords,
        reviewedWords: dailySnap.today.reviewedWords,
        goal: dailySnap.dailyGoal,
        goalReached: dailySnap.today.goalReached,
      }
    );
    this.overlayRoot.appendChild(modal.element);
    this.activeModalCleanup = () => modal.destroy();
  }

  private openPauseModal(): void {
    if (this.pauseModalOpen || this.controller.getMode() !== 'episode') return;
    this.closeActiveModal();
    this.pauseModalOpen = true;
    this.deckView?.setPaused(true);

    const hud = this.controller.getHudSnapshot();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="modal-card" style="max-width:420px">
        <div class="modal-header">
          <div>
            <span class="pill pill-crimson">案件休庭暂停</span>
            <h2 class="modal-title" style="margin-top:5px">${escapeHtml(hud.actLabelCn)}</h2>
            <p class="modal-sub">已完成检索：${hud.totalRetrievals} &middot; 得分：${hud.score.toLocaleString()}</p>
          </div>
        </div>
        <div class="modal-actions" style="flex-direction:column;align-items:stretch">
          <button type="button" class="btn btn-hero" data-p="resume">继续案件 (Esc)</button>
          <button type="button" class="btn" data-p="backup">导出 / 备份进度</button>
          <button type="button" class="btn" style="color:var(--crimson)" data-p="quit">结束本集并返回校园主页</button>
        </div>
      </div>
    `;

    const resume = () => {
      this.closeActiveModal();
      this.deckView?.setPaused(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resume();
      }
    };
    window.addEventListener('keydown', onKey);
    backdrop.querySelector('[data-p="resume"]')?.addEventListener('click', resume);
    backdrop.querySelector('[data-p="backup"]')?.addEventListener('click', () => this.openBackupModal());
    backdrop.querySelector('[data-p="quit"]')?.addEventListener('click', () => {
      this.closeActiveModal();
      this.controller.abandonEpisode();
      this.showHub();
    });

    this.overlayRoot.appendChild(backdrop);
    this.activeModalCleanup = () => {
      window.removeEventListener('keydown', onKey);
      backdrop.remove();
    };
  }

  /** Reconciles DOM UI after programmatic `window.__omGame.sendAction()` mutations. */
  private syncUiFromController(): void {
    const mode = this.controller.getMode();
    if (mode === 'hub') {
      this.showHub();
      return;
    }
    if (mode === 'review') {
      if (!this.reviewView) this.openReviewCenter();
      else this.reviewView.syncAudioPills();
      return;
    }
    if (mode === 'episode') {
      if (!this.stageView || !this.deckView) {
        this.clearActiveView();
        this.mountTheaterShell();
      }
      const hud = this.controller.getHudSnapshot();
      const dlg = this.controller.getCurrentDialogue();
      const prompt = this.controller.getCurrentPrompt();

      if (hud.phase === 'partner_skill_draft') {
        this.stageView?.updateHud(hud, { speakingSide: 'left', showRival: false });
        this.openPartnerSkillModal(this.controller.getPartnerSkillOptions());
        return;
      }
      if (hud.phase === 'episode_complete') {
        const sum = this.controller.getLastEpisodeSummary();
        if (sum) this.openEpisodeSummaryModal(sum);
        return;
      }
      if (dlg) {
        this.closeActiveModal();
        this.applyEpisodeStep(
          { phase: hud.phase, dialogue: dlg, prompt: null, hud },
          null
        );
        return;
      }
      if (prompt) {
        this.closeActiveModal();
        this.stageView?.updateHud(hud);
        if (this.deckView?.getCurrentPrompt()?.uid === prompt.uid) {
          this.deckView.refreshCnCue(prompt);
        } else {
          this.deckView?.showPrompt(prompt, hud.muted);
        }
      }
    }
  }
}

const appRoot = document.getElementById('app');
const canvasEl = document.getElementById('vn-vfx-canvas') as HTMLCanvasElement | null;

if (appRoot && canvasEl) {
  const app = new LionCityTransferApp(appRoot, canvasEl);
  void app.boot();
}
