/**
 * «Маршрут до олимпиады» (Этап 5 стратегии Course-First):
 * pure calculation of weekly study rhythm, countdown to the olympiad date, gentle pre-tour
 * revision week (≤ 7 days), and per-epoch roadmap progress (`Уроки → Практикум → Рубежный зачёт`).
 */
import type { LessonItem, Period } from '$lib/core/content/schema';
import type { OlympiadGoal, OlympiadTrack } from '$lib/core/settings.svelte';
import { monthGen, pluralN, WORDS } from '$lib/core/utils/format';
import type { EpochExamMap } from './epoch-exam';
import type { LessonState } from './progress';
import { epochBranches, lessonsInTrack } from './tracks';

export interface OlympiadTrackInfo {
  id: OlympiadTrack;
  short: string;
  title: string;
  subtitle: string;
  defaultLessonsPerWeek: number;
  projectsPerWeek: number;
  mapsPerWeek: number;
}

export const OLYMPIAD_TRACKS: readonly OlympiadTrackInfo[] = [
  {
    id: 'vsosh',
    short: 'ВсОШ',
    title: 'ВсОШ (РЭ / ЗЭ)',
    subtitle: 'Весь основной курс, исторические проекты (50 б.), слепые карты и историография',
    defaultLessonsPerWeek: 5,
    projectsPerWeek: 2,
    mapsPerWeek: 3,
  },
  {
    id: 'list',
    short: 'Перечневые',
    title: 'Перечневые олимпиады',
    subtitle: '«Высшая проба», «Ломоносов», МОШ, РАНХиГС — документы, эссе и карты',
    defaultLessonsPerWeek: 4,
    projectsPerWeek: 2,
    mapsPerWeek: 2,
  },
  {
    id: 'deep',
    short: 'Углублённо',
    title: 'Углублённое изучение',
    subtitle: 'Спокойный темп по основному курсу, картам и монографиям без спешки к дате',
    defaultLessonsPerWeek: 3,
    projectsPerWeek: 1,
    mapsPerWeek: 2,
  },
] as const;

export const OLYMPIAD_TRACK_BY_ID: Record<OlympiadTrack, OlympiadTrackInfo> = {
  vsosh: OLYMPIAD_TRACKS[0]!,
  list: OLYMPIAD_TRACKS[1]!,
  deep: OLYMPIAD_TRACKS[2]!,
};

export interface EpochRoadmap {
  periodId: string;
  short: string;
  title: string;
  color: string;
  coreTotal: number;
  coreDone: number;
  dueCount: number;
  examStatus: 'passed' | 'skipped' | 'ready' | 'pending';
  nextLesson?: LessonItem;
  stage: 'lessons' | 'exam' | 'done';
}

export type PlanPhase = 'unset' | 'steady' | 'sprint' | 'past' | 'completed';

export interface WeeklyPace {
  lessonsPerWeek: number;
  examsPerWeek: number;
  projectsPerWeek: number;
  mapsPerWeek: number;
  /** True when the target date is so close that raw pace exceeded 10 lessons/week. */
  intense: boolean;
}

export interface OlympiadPlan {
  goal: OlympiadGoal | null;
  track: OlympiadTrackInfo | null;
  phase: PlanPhase;
  daysLeft: number | null;
  weeksLeft: number | null;
  coreDone: number;
  coreTotal: number;
  remainingLessons: number;
  remainingExams: number;
  pace: WeeklyPace | null;
  activeEpoch: EpochRoadmap | null;
  roadmaps: EpochRoadmap[];
  rhythmLine: string;
  todayHint: string;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whole calendar days from `now` (local midnight) to an ISO `YYYY-MM-DD` date. */
export function daysUntilDate(isoDate?: string, now = new Date()): number | null {
  if (!isoDate) return null;
  const m = ISO_DATE_RE.exec(isoDate.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const target = new Date(y, mo - 1, d);
  if (target.getFullYear() !== y || target.getMonth() !== mo - 1 || target.getDate() !== d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** Formats an ISO `YYYY-MM-DD` date in Russian («20 января 2027»). */
export function formatGoalDate(isoDate: string): string {
  const m = ISO_DATE_RE.exec(isoDate.trim());
  if (!m) return isoDate;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return isoDate;
  return `${d} ${monthGen(mo)} ${y}`;
}

/** Suggests sensible default upcoming dates (e.g. +30 / +90 / +180 days from today) as `YYYY-MM-DD`. */
export function offsetIsoDate(daysAhead: number, now = new Date()): string {
  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  const y = dt.getFullYear();
  const mo = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function buildEpochRoadmaps(
  periods: readonly Period[],
  lessons: readonly LessonItem[],
  state: Readonly<Record<string, LessonState>>,
  exams: Readonly<EpochExamMap>,
  nowMs = Date.now(),
): EpochRoadmap[] {
  const out: EpochRoadmap[] = [];
  for (const p of periods) {
    const core = epochBranches(lessons, p.id).core;
    if (!core.length) continue;
    let coreDone = 0;
    let dueCount = 0;
    for (const l of core) {
      const s = state[l.id];
      if (s?.done) {
        coreDone++;
        if (s.due && s.due <= nowMs) dueCount++;
      }
    }
    const nextLesson =
      core.find((l) => state[l.id]?.at !== undefined && !state[l.id]?.done) ??
      core.find((l) => !state[l.id]?.done);
    const examRec = exams[p.id];
    const allCoreDone = coreDone >= core.length;
    const examStatus: EpochRoadmap['examStatus'] =
      examRec?.status === 'passed'
        ? 'passed'
        : examRec?.status === 'skipped'
          ? 'skipped'
          : allCoreDone
            ? 'ready'
            : 'pending';
    const stage: EpochRoadmap['stage'] = !allCoreDone
      ? 'lessons'
      : examStatus === 'ready'
        ? 'exam'
        : 'done';
    out.push({
      periodId: p.id,
      short: p.short,
      title: p.title,
      color: p.color,
      coreTotal: core.length,
      coreDone,
      dueCount,
      examStatus,
      nextLesson,
      stage,
    });
  }
  return out;
}

export function computeOlympiadPlan(input: {
  goal: OlympiadGoal | null;
  periods: readonly Period[];
  lessons: readonly LessonItem[];
  state: Readonly<Record<string, LessonState>>;
  exams: Readonly<EpochExamMap>;
  now?: Date;
}): OlympiadPlan {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const core = lessonsInTrack(input.lessons, 'core');
  const coreTotal = core.length;
  const coreDone = core.filter((l) => input.state[l.id]?.done).length;
  const remainingLessons = Math.max(0, coreTotal - coreDone);

  const roadmaps = buildEpochRoadmaps(input.periods, input.lessons, input.state, input.exams, nowMs);
  const remainingExams = roadmaps.filter((r) => r.examStatus === 'pending' || r.examStatus === 'ready').length;

  // Active epoch: started lesson's epoch > ready exam > first epoch with unfinished lessons > last epoch
  const activeEpoch =
    roadmaps.find((r) => r.nextLesson && input.state[r.nextLesson.id]?.at !== undefined) ??
    roadmaps.find((r) => r.examStatus === 'ready') ??
    roadmaps.find((r) => r.stage === 'lessons') ??
    roadmaps[roadmaps.length - 1] ??
    null;

  if (!input.goal) {
    return {
      goal: null,
      track: null,
      phase: 'unset',
      daysLeft: null,
      weeksLeft: null,
      coreDone,
      coreTotal,
      remainingLessons,
      remainingExams,
      pace: null,
      activeEpoch,
      roadmaps,
      rhythmLine: 'Выберите цель и дату — рассчитаем недельный ритм по основному курсу',
      todayHint: activeEpoch
        ? `Текущая эпоха: ${activeEpoch.short} (${activeEpoch.coreDone} из ${activeEpoch.coreTotal})`
        : 'Начните основной маршрут курса',
    };
  }

  const track = OLYMPIAD_TRACK_BY_ID[input.goal.kind];
  const daysLeft = daysUntilDate(input.goal.date, now);
  const weeksLeft = daysLeft !== null && daysLeft > 0 ? Math.max(1, Math.ceil(daysLeft / 7)) : null;

  let phase: PlanPhase;
  if (remainingLessons === 0 && remainingExams === 0) {
    phase = 'completed';
  } else if (daysLeft !== null && daysLeft < 0) {
    phase = 'past';
  } else if (daysLeft !== null && daysLeft <= 7) {
    phase = 'sprint';
  } else {
    phase = 'steady';
  }

  if (phase === 'completed') {
    return {
      goal: input.goal,
      track,
      phase,
      daysLeft,
      weeksLeft,
      coreDone,
      coreTotal,
      remainingLessons,
      remainingExams,
      pace: { lessonsPerWeek: 0, examsPerWeek: 0, projectsPerWeek: 1, mapsPerWeek: 2, intense: false },
      activeEpoch,
      roadmaps,
      rhythmLine: 'Основной курс пройден: держите форму на проектах, картах и повторах',
      todayHint: 'Поддерживайте интервальные повторы и добирайте спецтемы перед туром',
    };
  }

  if (phase === 'sprint') {
    const pace: WeeklyPace = {
      lessonsPerWeek: 0,
      examsPerWeek: activeEpoch?.examStatus === 'ready' ? 1 : 0,
      projectsPerWeek: 1,
      mapsPerWeek: 2,
      intense: false,
    };
    const leftTxt =
      daysLeft === 0
        ? 'Олимпиада сегодня — удачи на туре!'
        : `До тура ${pluralN(daysLeft!, WORDS.day)}: мягкий режим повторения`;
    return {
      goal: input.goal,
      track,
      phase,
      daysLeft,
      weeksLeft,
      coreDone,
      coreTotal,
      remainingLessons,
      remainingExams,
      pace,
      activeEpoch,
      roadmaps,
      rhythmLine: leftTxt,
      todayHint:
        daysLeft === 0
          ? 'Не перегружайте голову — верьте своей подготовке'
          : 'Повторяйте ошибки, слепые карты и даты — новые длинные темы сейчас не берите',
    };
  }

  // Steady (or past target date — fallback to track default rhythm)
  let lessonsPerWeek = track.defaultLessonsPerWeek;
  let intense = false;
  if (phase === 'steady' && daysLeft !== null && daysLeft > 7 && remainingLessons > 0) {
    // Keep 7 days before the olympiad as revision buffer when >= 21 days remain.
    const studyDays = daysLeft >= 21 ? daysLeft - 7 : daysLeft;
    const raw = Math.ceil(remainingLessons / Math.max(1, studyDays / 7));
    intense = raw > 10;
    lessonsPerWeek = Math.min(12, Math.max(2, raw));
  } else if (remainingLessons > 0) {
    lessonsPerWeek = Math.min(lessonsPerWeek, remainingLessons);
  } else {
    lessonsPerWeek = 0;
  }

  const pace: WeeklyPace = {
    lessonsPerWeek,
    examsPerWeek: remainingExams > 0 ? 1 : 0,
    projectsPerWeek: track.projectsPerWeek,
    mapsPerWeek: track.mapsPerWeek,
    intense,
  };

  const parts: string[] = [];
  if (pace.lessonsPerWeek > 0) parts.push(pluralN(pace.lessonsPerWeek, WORDS.lesson));
  if (pace.examsPerWeek > 0) parts.push(pluralN(pace.examsPerWeek, WORDS.exam));
  if (pace.projectsPerWeek > 0) parts.push(pluralN(pace.projectsPerWeek, WORDS.project));
  if (pace.mapsPerWeek > 0) parts.push(pluralN(pace.mapsPerWeek, WORDS.map));
  const rhythmLine = `${parts.join(' · ')} в неделю`;

  const todayHint =
    phase === 'past'
      ? 'Целевая дата уже прошла — обновите дату следующего этапа'
      : intense
        ? 'Срок сжатый: идите по основному курсу и не отвлекайтесь на побочные ветки'
        : activeEpoch?.examStatus === 'ready'
          ? `Все уроки «${activeEpoch.short}» пройдены — пора сдать рубежный зачёт`
          : activeEpoch
            ? `Эпоха «${activeEpoch.short}»: пройдено ${activeEpoch.coreDone} из ${activeEpoch.coreTotal}`
            : 'Идите по основному маршруту курса';

  return {
    goal: input.goal,
    track,
    phase,
    daysLeft,
    weeksLeft,
    coreDone,
    coreTotal,
    remainingLessons,
    remainingExams,
    pace,
    activeEpoch,
    roadmaps,
    rhythmLine,
    todayHint,
  };
}
