import { db } from './db';
import { DEFAULT_NEW_PER_DAY, DEFAULT_REVIEW_RETENTION, reviewRetention, type ReviewRetention } from './srs-policy';
import { applySystemBars } from './platform';
import { resolveWinterTheme, type WinterPref, type WinterTheme } from './season';

export type { WinterPref, WinterTheme };
export type ThemePref = 'system' | 'light' | 'dark';
export type Accent = 'crimson' | 'malachite' | 'cobalt' | 'gold';
export type ReaderTheme = 'paper' | 'sepia' | 'night' | 'contrast';
export type ReaderFont = 'literata' | 'old' | 'sans';
export type OlympiadTrack = 'vsosh' | 'list' | 'deep';

export interface OlympiadGoal {
  kind: OlympiadTrack;
  /** Target olympiad date in YYYY-MM-DD (optional). */
  date?: string;
}

export interface Settings {
  theme: ThemePref;
  accent: Accent;
  /** Новогодняя тема «Русская зима»: auto (с 15 ноября по 20 января), gzhel, khokhloma или off. */
  winter: WinterPref;
  reducedMotion: boolean;
  uiScale: number;
  haptics: boolean;
  dailyGoal: number;
  newPerDay: number;
  reviewRetention: ReviewRetention;
  /** Twice a day ask GitHub whether a newer APK is out (core/update.svelte.ts). */
  checkUpdates: boolean;
  name: string;
  onboarded: boolean;
  /** Напоминания от Василия: время «ЧЧ:ММ» или null — выключены (core/reminders.ts). */
  remindAt: string | null;
  /** Василий уже спрашивал, напоминать ли (при знакомстве или на главной) — больше не спрашивает. */
  remindAsked: boolean;
  /** Вечером второе напоминание, если серия (от двух дней) сгорит, а сегодня ещё не занимались. */
  remindStreak: boolean;
  /** Помощь Василия (ИИ): разрешена проверка ответов через сервер приложения (core/ai.svelte.ts). */
  ai: boolean;
  /** Персональный олимпиадный маршрут: цель (ВсОШ / перечневые / углублённо) и целевая дата. */
  olympiad: OlympiadGoal | null;
  packs: Record<string, boolean>;
  reader: {
    fontSize: number;
    lineHeight: number;
    theme: ReaderTheme;
    font: ReaderFont;
    justify: boolean;
    flow: 'paginated' | 'scrolled';
  };
}

const DEFAULTS: Settings = {
  theme: 'system',
  accent: 'crimson',
  winter: 'gzhel',
  reducedMotion: false,
  uiScale: 1,
  haptics: true,
  dailyGoal: 50,
  newPerDay: DEFAULT_NEW_PER_DAY,
  reviewRetention: DEFAULT_REVIEW_RETENTION,
  checkUpdates: true,
  name: '',
  onboarded: false,
  remindAt: null,
  remindAsked: false,
  remindStreak: true,
  ai: false,
  olympiad: null,
  packs: {},
  reader: { fontSize: 108, lineHeight: 1.55, theme: 'paper', font: 'literata', justify: true, flow: 'paginated' },
};

export const settings = $state<Settings>(structuredClone(DEFAULTS));

let loaded = false;

export async function loadSettings(): Promise<void> {
  const row = await db.kv.get('settings');
  if (row?.value && typeof row.value === 'object') {
    const v = row.value as Partial<Settings>;
    Object.assign(settings, {
      ...DEFAULTS, ...v,
      reviewRetention: reviewRetention(v.reviewRetention),
      reader: { ...DEFAULTS.reader, ...(v.reader ?? {}) },
    });
  }
  loaded = true;
  applyTheme();
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function persistSettings(): void {
  if (!loaded) return;
  clearTimeout(timer);
  const snapshot = $state.snapshot(settings);
  timer = setTimeout(() => void db.kv.put({ key: 'settings', value: snapshot }), 200);
}

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;
media?.addEventListener('change', () => applyTheme());

export const isDark = () => settings.theme === 'dark' || (settings.theme === 'system' && !!media?.matches);

export const activeWinter = (): WinterTheme => resolveWinterTheme(settings.winter, isDark());

export function applyTheme(): void {
  const root = document.documentElement;
  const dark = isDark();
  const winter = activeWinter();
  root.dataset.theme = dark ? 'dark' : 'light';
  if (winter === 'off') delete root.dataset.winter;
  else root.dataset.winter = winter;
  if (settings.accent === 'crimson') delete root.dataset.accent;
  else root.dataset.accent = settings.accent;
  root.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
  root.style.setProperty('--ui-scale', String(settings.uiScale));
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || (dark ? '#14110d' : '#f3ecdf'));
  void applySystemBars(dark);
}

/**
 * Animations are on unless «Меньше анимаций» is switched on in the app. The system «reduce motion» flag is not
 * followed: many phones raise it with battery saver or developer options, and the app looked frozen.
 */
export const motionOK = () => !settings.reducedMotion;

/** Android asks apps for fewer animations (only shown as a hint next to the switch). */
export const systemReducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
