import { GAME_CONFIG } from '../config';
import type { MasteryStage, SuspicionEntry, SuspicionHudItem } from '../types';

export interface SuspicionMissOutcome {
  entry: SuspicionEntry;
  triggerLeech: boolean;
}

export interface SuspicionSuccessOutcome {
  purged: boolean;
  advancedToStep?: 2 | 3;
}

/**
 * Suspicion Clues (迷雾疑点) expanding micro-spacing queue (+30s -> +2m -> Final Rebuttal Sweep).
 * Branded VN/Detective adaptation of the intra-session working-memory SRS loop.
 */
export class SuspicionQueue {
  private readonly entries = new Map<string, SuspicionEntry>();
  private readonly allMissedIds = new Set<string>();
  private purgedCount = 0;

  recordMiss(
    wordId: string,
    headword: string,
    stageAtMiss: MasteryStage,
    lifetimeLapses: number,
    currentPromptIndex: number,
    nowMs: number,
  ): SuspicionMissOutcome {
    this.allMissedIds.add(wordId);
    const prev = this.entries.get(wordId);
    const missesInRun = (prev?.missesInRun ?? 0) + 1;
    const stepOffset =
      GAME_CONFIG.quarantine.step1MinPrompts + (missesInRun % 2 === 0 ? 1 : 0);

    const entry: SuspicionEntry = {
      wordId,
      headword,
      missesInRun,
      stageAtMiss,
      step: 1,
      dueAfterPromptCount: currentPromptIndex + stepOffset,
      dueAtMs: nowMs + GAME_CONFIG.quarantine.step1DelayMs,
      leechShown: prev?.leechShown ?? false,
    };

    this.entries.set(wordId, entry);

    const hitLeechThreshold =
      missesInRun >= GAME_CONFIG.quarantine.leechRunMissThreshold ||
      lifetimeLapses >= GAME_CONFIG.quarantine.leechLifetimeLapseThreshold;
    const triggerLeech = hitLeechThreshold && !entry.leechShown;

    return { entry, triggerLeech };
  }

  markLeechShown(wordId: string): void {
    const entry = this.entries.get(wordId);
    if (entry) entry.leechShown = true;
  }

  recordSuccess(
    wordId: string,
    currentPromptIndex: number,
    nowMs: number,
    inFinalSweep: boolean,
  ): SuspicionSuccessOutcome {
    const entry = this.entries.get(wordId);
    if (!entry) return { purged: false };

    if (inFinalSweep || entry.step === 3) {
      this.entries.delete(wordId);
      this.purgedCount += 1;
      return { purged: true };
    }

    if (entry.step === 1) {
      const gapPrompts = GAME_CONFIG.quarantine.step2MinPrompts + (entry.missesInRun % 3);
      entry.step = 2;
      entry.dueAfterPromptCount = currentPromptIndex + gapPrompts;
      entry.dueAtMs = nowMs + GAME_CONFIG.quarantine.step2DelayMs;
      return { purged: false, advancedToStep: 2 };
    }

    entry.step = 3;
    entry.dueAfterPromptCount = Number.MAX_SAFE_INTEGER;
    entry.dueAtMs = Number.MAX_SAFE_INTEGER;
    return { purged: false, advancedToStep: 3 };
  }

  peekDueEntry(currentPromptIndex: number, nowMs: number, lastWordId?: string): SuspicionEntry | null {
    let best: SuspicionEntry | null = null;
    for (const entry of this.entries.values()) {
      if (entry.step === 3) continue;
      if (entry.wordId === lastWordId) continue;

      const promptReady = currentPromptIndex >= entry.dueAfterPromptCount;
      const timeReady =
        nowMs >= entry.dueAtMs && currentPromptIndex >= entry.dueAfterPromptCount - 1;
      if (!promptReady && !timeReady) continue;

      if (!best || entry.step < best.step || (entry.step === best.step && entry.dueAtMs < best.dueAtMs)) {
        best = entry;
      }
    }
    return best;
  }

  peekNextFinalSweep(lastWordId?: string): SuspicionEntry | null {
    const list = Array.from(this.entries.values());
    if (list.length === 0) return null;
    const candidates =
      list.length > 1 && lastWordId ? list.filter((e) => e.wordId !== lastWordId) : list;
    candidates.sort((a, b) => a.step - b.step || b.missesInRun - a.missesInRun);
    return candidates[0] ?? list[0] ?? null;
  }

  has(wordId: string): boolean {
    return this.entries.has(wordId);
  }

  pendingCount(): number {
    return this.entries.size;
  }

  hasPending(): boolean {
    return this.entries.size > 0;
  }

  getPurgedCount(): number {
    return this.purgedCount;
  }

  getAllMissedWordIds(): string[] {
    return Array.from(this.allMissedIds);
  }

  getHudItems(currentPromptIndex: number, nowMs: number): SuspicionHudItem[] {
    return Array.from(this.entries.values())
      .sort((a, b) => a.step - b.step || a.dueAtMs - b.dueAtMs)
      .map((entry) => {
        const isDue =
          entry.step !== 3 &&
          (currentPromptIndex >= entry.dueAfterPromptCount || nowMs >= entry.dueAtMs);
        const readyInSec =
          entry.step === 3 ? 0 : Math.max(0, Math.ceil((entry.dueAtMs - nowMs) / 1000));
        return {
          wordId: entry.wordId,
          headword: entry.headword,
          step: entry.step,
          readyInSec,
          isDue,
        };
      });
  }

  reset(): void {
    this.entries.clear();
    this.allMissedIds.clear();
    this.purgedCount = 0;
  }
}

export { SuspicionQueue as QuarantineQueue };
