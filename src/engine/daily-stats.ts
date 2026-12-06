import { GAME_CONFIG } from '../config';
import type {
  DailyStatsDaySummary,
  DailyStatsSnapshot,
  DailyStudyLog,
  LearnerCard,
  LearnerProfile,
  PersistedState,
  PriorityTier,
  VocabItem,
} from '../types';
import { toIsoDate } from './fsrs';

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isStemTierLocal(tier: PriorityTier | undefined): boolean {
  return (
    tier === 'STEM_Math' ||
    tier === 'STEM_Physics' ||
    tier === 'STEM_Chem' ||
    tier === 'STEM_Lab'
  );
}

export function clampDailyWordGoal(val: unknown): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n <= 0) {
    return GAME_CONFIG.dailyStats.defaultDailyWordGoal;
  }
  return Math.max(
    GAME_CONFIG.dailyStats.minDailyWordGoal,
    Math.min(GAME_CONFIG.dailyStats.maxDailyWordGoal, n),
  );
}

export function createEmptyDailyStudyLog(date: string): DailyStudyLog {
  return {
    date,
    newWordIds: [],
    reviewedWordIds: [],
    spelledWordIds: [],
    masteredWordIds: [],
    attempts: 0,
    correct: 0,
    sessionsCompleted: 0,
    studyTimeMs: 0,
  };
}

function uniqueStrings(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of arr) {
    if (typeof x === 'string' && x.length > 0 && !seen.has(x)) {
      seen.add(x);
      out.push(x);
    }
  }
  return out;
}

export function normalizeDailyStudyLogs(
  raw: unknown,
): Record<string, DailyStudyLog> {
  const out: Record<string, DailyStudyLog> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!ISO_DATE_RE.test(key) || !val || typeof val !== 'object') continue;
    const obj = val as Partial<DailyStudyLog>;
    const newWordIds = uniqueStrings(obj.newWordIds);
    const newSet = new Set(newWordIds);
    const reviewedWordIds = uniqueStrings(obj.reviewedWordIds).filter((id) => !newSet.has(id));
    const attempts = Math.max(0, Math.round(Number(obj.attempts ?? 0) || 0));
    const correct = Math.max(0, Math.min(attempts, Math.round(Number(obj.correct ?? 0) || 0)));
    out[key] = {
      date: key,
      newWordIds,
      reviewedWordIds,
      spelledWordIds: uniqueStrings(obj.spelledWordIds),
      masteredWordIds: uniqueStrings(obj.masteredWordIds),
      attempts,
      correct,
      sessionsCompleted: Math.max(0, Math.round(Number(obj.sessionsCompleted ?? 0) || 0)),
      studyTimeMs: Math.max(0, Math.round(Number(obj.studyTimeMs ?? 0) || 0)),
    };
  }
  return pruneDailyStudyLogs(out);
}

export function pruneDailyStudyLogs(
  logs: Record<string, DailyStudyLog>,
): Record<string, DailyStudyLog> {
  const keys = Object.keys(logs).filter((k) => ISO_DATE_RE.test(k)).sort();
  const maxDays = GAME_CONFIG.dailyStats.maxHistoryDaysStored;
  if (keys.length <= maxDays) return logs;
  const keep = new Set(keys.slice(-maxDays));
  const trimmed: Record<string, DailyStudyLog> = {};
  for (const k of keep) {
    trimmed[k] = logs[k];
  }
  return trimmed;
}

export function mergeDailyStudyLogs(
  a: Record<string, DailyStudyLog> | undefined,
  b: Record<string, DailyStudyLog> | undefined,
): Record<string, DailyStudyLog> {
  const merged: Record<string, DailyStudyLog> = {};
  const allDates = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const day of allDates) {
    if (!ISO_DATE_RE.test(day)) continue;
    const la = a?.[day];
    const lb = b?.[day];
    if (la && !lb) {
      merged[day] = {
        ...la,
        newWordIds: [...la.newWordIds],
        reviewedWordIds: [...la.reviewedWordIds],
        spelledWordIds: [...la.spelledWordIds],
        masteredWordIds: [...la.masteredWordIds],
      };
      continue;
    }
    if (!la && lb) {
      merged[day] = {
        ...lb,
        newWordIds: [...lb.newWordIds],
        reviewedWordIds: [...lb.reviewedWordIds],
        spelledWordIds: [...lb.spelledWordIds],
        masteredWordIds: [...lb.masteredWordIds],
      };
      continue;
    }
    if (la && lb) {
      const newWordIds = Array.from(new Set([...la.newWordIds, ...lb.newWordIds]));
      const newSet = new Set(newWordIds);
      const reviewedWordIds = Array.from(
        new Set([...la.reviewedWordIds, ...lb.reviewedWordIds]),
      ).filter((id) => !newSet.has(id));
      const spelledWordIds = Array.from(new Set([...la.spelledWordIds, ...lb.spelledWordIds]));
      const masteredWordIds = Array.from(new Set([...la.masteredWordIds, ...lb.masteredWordIds]));
      const attempts = Math.max(la.attempts, lb.attempts);
      const correct = Math.min(attempts, Math.max(la.correct, lb.correct));
      merged[day] = {
        date: day,
        newWordIds,
        reviewedWordIds,
        spelledWordIds,
        masteredWordIds,
        attempts,
        correct,
        sessionsCompleted: Math.max(la.sessionsCompleted, lb.sessionsCompleted),
        studyTimeMs: Math.max(la.studyTimeMs, lb.studyTimeMs),
      };
    }
  }
  return pruneDailyStudyLogs(merged);
}

/**
 * Reconstructs historical per-day statistics from legacy v1.0–v2.2 saves
 * (dailyNewIntroduced + cards.firstSeenDate / lastReviewedAt + sessions[])
 * without clobbering existing v2.3 logs!
 */
export function backfillDailyStudyLogsFromLegacy(state: PersistedState): void {
  const logs = state.profile.dailyStudyLogs ?? (state.profile.dailyStudyLogs = {});
  const hadExistingLogs = Object.keys(logs).length > 0;

  const ensureDay = (date: string): DailyStudyLog => {
    let entry = logs[date];
    if (!entry) {
      entry = createEmptyDailyStudyLog(date);
      logs[date] = entry;
    }
    return entry;
  };

  // 1. Merge dailyNewIntroduced word lists
  for (const [day, ids] of Object.entries(state.profile.dailyNewIntroduced ?? {})) {
    if (!ISO_DATE_RE.test(day) || !Array.isArray(ids)) continue;
    const entry = ensureDay(day);
    for (const id of ids) {
      if (typeof id === 'string' && id && !entry.newWordIds.includes(id)) {
        entry.newWordIds.push(id);
        const revIdx = entry.reviewedWordIds.indexOf(id);
        if (revIdx !== -1) entry.reviewedWordIds.splice(revIdx, 1);
      }
    }
  }

  // 2. If migrating a save without v2.3 logs, backfill from cards & session logs
  if (!hadExistingLogs) {
    for (const [wordId, card] of Object.entries(state.cards ?? {})) {
      if (!card || (card.reviewCount === 0 && card.status === 'new')) continue;
      if (card.firstSeenDate && ISO_DATE_RE.test(card.firstSeenDate)) {
        const d = ensureDay(card.firstSeenDate);
        if (!d.newWordIds.includes(wordId)) {
          d.newWordIds.push(wordId);
          const revIdx = d.reviewedWordIds.indexOf(wordId);
          if (revIdx !== -1) d.reviewedWordIds.splice(revIdx, 1);
        }
      }
      if (card.lastReviewedAt) {
        const dt = new Date(card.lastReviewedAt);
        if (Number.isFinite(dt.getTime())) {
          const revDay = toIsoDate(dt);
          const d = ensureDay(revDay);
          if (!d.newWordIds.includes(wordId) && !d.reviewedWordIds.includes(wordId)) {
            d.reviewedWordIds.push(wordId);
          }
          if (card.status === 'exam_locked' && !d.masteredWordIds.includes(wordId)) {
            d.masteredWordIds.push(wordId);
          }
        }
      }
    }

    for (const s of state.sessions ?? []) {
      const dt = new Date(s.endedAt || s.startedAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const day = toIsoDate(dt);
      const d = ensureDay(day);
      d.attempts += Math.max(0, Math.round(Number(s.retrievals) || 0));
      d.correct += Math.max(
        0,
        Math.min(Math.round(Number(s.retrievals) || 0), Math.round(Number(s.correct) || 0)),
      );
      d.sessionsCompleted += 1;
      d.studyTimeMs += Math.max(0, Math.min(3600_000, Math.round(Number(s.durationMs) || 0)));
    }
  }

  state.profile.dailyStudyLogs = pruneDailyStudyLogs(logs);
}

/**
 * Idempotently updates `currentStreakDays` & `lastActiveDate` when a real study action happens today.
 */
export function touchDailyActiveStreak(profile: LearnerProfile, today: string): void {
  const prevDate = profile.lastActiveDate;
  if (!prevDate) {
    profile.currentStreakDays = 1;
  } else if (prevDate !== today) {
    const diffDays = Math.round(
      (new Date(`${today}T00:00:00`).getTime() - new Date(`${prevDate}T00:00:00`).getTime()) /
        86400_000,
    );
    if (diffDays === 1) {
      profile.currentStreakDays = Math.max(1, profile.currentStreakDays) + 1;
    } else if (diffDays > 1) {
      profile.currentStreakDays = 1;
    }
  }
  profile.lastActiveDate = today;
}

function getOrCreateDayLog(state: PersistedState, today: string): DailyStudyLog {
  if (!state.profile.dailyStudyLogs) {
    state.profile.dailyStudyLogs = {};
  }
  let log = state.profile.dailyStudyLogs[today];
  if (!log) {
    log = createEmptyDailyStudyLog(today);
    state.profile.dailyStudyLogs[today] = log;
    state.profile.dailyStudyLogs = pruneDailyStudyLogs(state.profile.dailyStudyLogs);
  }
  return log;
}

export function recordDailyWordActivity(
  state: PersistedState,
  params: {
    wordId: string;
    isNew: boolean;
    correct: boolean;
    isSpellingPass?: boolean;
    examLockedNow?: boolean;
    now?: Date;
  },
): void {
  const now = params.now ?? new Date();
  const today = toIsoDate(now);
  const log = getOrCreateDayLog(state, today);

  if (params.isNew) {
    if (!log.newWordIds.includes(params.wordId)) {
      log.newWordIds.push(params.wordId);
    }
    const revIdx = log.reviewedWordIds.indexOf(params.wordId);
    if (revIdx !== -1) log.reviewedWordIds.splice(revIdx, 1);

    const introList = state.profile.dailyNewIntroduced[today] ?? [];
    if (!introList.includes(params.wordId)) {
      introList.push(params.wordId);
      state.profile.dailyNewIntroduced[today] = introList;
    }
  } else if (
    !log.newWordIds.includes(params.wordId) &&
    !log.reviewedWordIds.includes(params.wordId)
  ) {
    log.reviewedWordIds.push(params.wordId);
  }

  if (params.isSpellingPass && !log.spelledWordIds.includes(params.wordId)) {
    log.spelledWordIds.push(params.wordId);
  }
  if (params.examLockedNow && !log.masteredWordIds.includes(params.wordId)) {
    log.masteredWordIds.push(params.wordId);
  }

  log.attempts += 1;
  if (params.correct) log.correct += 1;

  touchDailyActiveStreak(state.profile, today);
}

export function recordDailyAudioWords(
  state: PersistedState,
  wordIds: string[],
  now: Date = new Date(),
): void {
  if (wordIds.length === 0) return;
  const today = toIsoDate(now);
  const log = getOrCreateDayLog(state, today);
  for (const wid of wordIds) {
    if (!wid) continue;
    if (!log.newWordIds.includes(wid) && !log.reviewedWordIds.includes(wid)) {
      log.reviewedWordIds.push(wid);
    }
  }
  touchDailyActiveStreak(state.profile, today);
}

export function recordDailySessionFinished(
  state: PersistedState,
  durationMs: number,
  now: Date = new Date(),
): void {
  const today = toIsoDate(now);
  const log = getOrCreateDayLog(state, today);
  log.sessionsCompleted += 1;
  log.studyTimeMs += Math.max(0, Math.min(3600_000, Math.round(durationMs)));
  touchDailyActiveStreak(state.profile, today);
}

function getLogUniqueCount(log: DailyStudyLog | undefined): number {
  if (!log) return 0;
  const set = new Set<string>();
  for (const id of log.newWordIds) set.add(id);
  for (const id of log.reviewedWordIds) set.add(id);
  return set.size;
}

function buildDaySummary(
  dateObj: Date,
  log: DailyStudyLog | undefined,
  goal: number,
  todayIso: string,
  bankById: Map<string, VocabItem>,
): DailyStatsDaySummary {
  const date = toIsoDate(dateObj);
  const shortLabel = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
  const weekdayCn = WEEKDAY_CN[dateObj.getDay()];

  const newWordIds = log ? [...log.newWordIds] : [];
  const newSet = new Set(newWordIds);
  const reviewedWordIds = log
    ? log.reviewedWordIds.filter((id) => !newSet.has(id))
    : [];
  const spelledWordIds = log ? [...log.spelledWordIds] : [];
  const masteredWordIds = log ? [...log.masteredWordIds] : [];

  const allUniqueIds = [...newWordIds, ...reviewedWordIds];
  let englishWords = 0;
  let stemWords = 0;
  for (const id of allUniqueIds) {
    const item = bankById.get(id);
    if (isStemTierLocal(item?.tier)) stemWords += 1;
    else englishWords += 1;
  }

  const uniqueWords = allUniqueIds.length;
  const attempts = log?.attempts ?? 0;
  const correct = log?.correct ?? 0;
  const accuracyPct = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
  const studyTimeMs = log?.studyTimeMs ?? 0;
  const studyMinutes =
    studyTimeMs > 0 ? Math.max(1, Math.round(studyTimeMs / 60_000)) : 0;
  const goalProgressPct =
    goal > 0 ? Math.min(100, Math.round((uniqueWords / goal) * 100)) : 0;

  return {
    date,
    shortLabel,
    weekdayCn,
    uniqueWords,
    newWords: newWordIds.length,
    reviewedWords: reviewedWordIds.length,
    spelledWords: spelledWordIds.length,
    masteredWords: masteredWordIds.length,
    englishWords,
    stemWords,
    attempts,
    correct,
    accuracyPct,
    sessionsCompleted: log?.sessionsCompleted ?? 0,
    studyMinutes,
    goal,
    goalProgressPct,
    goalReached: uniqueWords >= goal && goal > 0,
    isToday: date === todayIso,
    newWordIds,
    reviewedWordIds,
    spelledWordIds,
  };
}

function computeStreakStats(
  logs: Record<string, DailyStudyLog>,
  todayIso: string,
  profileStreak: number,
  profileLastActive?: string,
): { currentStreakDays: number; longestStreakDays: number; totalActiveDays: number } {
  const activeDates = Object.keys(logs)
    .filter((d) => ISO_DATE_RE.test(d) && (getLogUniqueCount(logs[d]) > 0 || (logs[d]?.attempts ?? 0) > 0))
    .sort();

  let longest = 0;
  let run = 0;
  let prevMs = -Infinity;

  for (const d of activeDates) {
    const ms = new Date(`${d}T00:00:00`).getTime();
    if (Math.round((ms - prevMs) / 86400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prevMs = ms;
  }

  // Current streak: consecutive active days ending today (or yesterday if not studied yet today)
  const activeSet = new Set(activeDates);
  const todayDate = new Date(`${todayIso}T00:00:00`);
  const yesterdayDate = new Date(todayDate.getTime() - 86400_000);
  const yesterdayIso = toIsoDate(yesterdayDate);

  let current = 0;
  let cursor: Date | null = activeSet.has(todayIso)
    ? todayDate
    : activeSet.has(yesterdayIso)
      ? yesterdayDate
      : null;

  while (cursor) {
    const iso = toIsoDate(cursor);
    if (!activeSet.has(iso)) break;
    current += 1;
    cursor = new Date(cursor.getTime() - 86400_000);
  }

  // Respect existing streak if user migrated from v2.2 with lastActiveDate today/yesterday
  if (
    current === 0 &&
    profileStreak > 0 &&
    (profileLastActive === todayIso || profileLastActive === yesterdayIso)
  ) {
    current = profileStreak;
  }

  return {
    currentStreakDays: current,
    longestStreakDays: Math.max(longest, current),
    totalActiveDays: activeDates.length,
  };
}

export function buildDailyStatsSnapshot(
  state: PersistedState,
  bankById: Map<string, VocabItem>,
  now: Date = new Date(),
): DailyStatsSnapshot {
  const todayIso = toIsoDate(now);
  const goal = clampDailyWordGoal(state.profile.dailyWordGoal);
  const logs = state.profile.dailyStudyLogs ?? {};

  const last30Days: DailyStatsDaySummary[] = [];
  const todayMidnight = new Date(`${todayIso}T00:00:00`);
  for (let offset = 29; offset >= 0; offset -= 1) {
    const d = new Date(todayMidnight.getTime() - offset * 86400_000);
    const iso = toIsoDate(d);
    last30Days.push(buildDaySummary(d, logs[iso], goal, todayIso, bankById));
  }

  const last14Days = last30Days.slice(-14);
  const last7Days = last30Days.slice(-7);
  const today = last30Days[last30Days.length - 1];

  const weekTotalWords = last7Days.reduce((acc, d) => acc + d.uniqueWords, 0);
  const monthTotalWords = last30Days.reduce((acc, d) => acc + d.uniqueWords, 0);
  const avgDailyWords7d = Math.round(weekTotalWords / 7);

  let bestDay: { date: string; uniqueWords: number } | null = null;
  let activeSum = 0;
  let activeCount = 0;
  for (const [date, log] of Object.entries(logs)) {
    if (!ISO_DATE_RE.test(date)) continue;
    const u = getLogUniqueCount(log);
    if (u > 0) {
      activeSum += u;
      activeCount += 1;
      if (!bestDay || u > bestDay.uniqueWords || (u === bestDay.uniqueWords && date > bestDay.date)) {
        bestDay = { date, uniqueWords: u };
      }
    }
  }
  const avgDailyWordsActive = activeCount > 0 ? Math.round(activeSum / activeCount) : 0;

  let totalUniqueLearned = 0;
  let totalExamLocked = 0;
  for (const card of Object.values(state.cards ?? {}) as LearnerCard[]) {
    if (card && (card.reviewCount > 0 || card.status !== 'new')) {
      totalUniqueLearned += 1;
      if (card.status === 'exam_locked' || card.status === 'assumed_known') {
        totalExamLocked += 1;
      }
    }
  }

  const streaks = computeStreakStats(
    logs,
    todayIso,
    state.profile.currentStreakDays,
    state.profile.lastActiveDate,
  );

  return {
    today,
    dailyGoal: goal,
    currentStreakDays: streaks.currentStreakDays,
    longestStreakDays: streaks.longestStreakDays,
    totalActiveDays: streaks.totalActiveDays,
    weekTotalWords,
    monthTotalWords,
    avgDailyWords7d,
    avgDailyWordsActive,
    bestDay,
    totalUniqueLearned,
    totalExamLocked,
    totalBankItems: bankById.size,
    last14Days,
    last30Days,
  };
}
