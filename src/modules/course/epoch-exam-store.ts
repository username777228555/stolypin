/** Persistence helpers for optional epoch exams (`epoch-exams-v1` in IndexedDB kv). */
import { kvGet, kvSet } from '$lib/core/db';
import type { EpochExamMap, EpochExamRecord } from './epoch-exam';

const KEY = 'epoch-exams-v1';

export const epochExamState = () => kvGet<EpochExamMap>(KEY, {});

export async function saveEpochExamPassed(periodId: string, score: number, total: number): Promise<EpochExamRecord> {
  const all = await epochExamState();
  const prev = all[periodId];
  const bestScore = prev?.status === 'passed' && (prev.score ?? 0) > score ? prev.score! : score;
  const rec: EpochExamRecord = { status: 'passed', score: bestScore, total, ts: Date.now() };
  all[periodId] = rec;
  await kvSet(KEY, all);
  return rec;
}

export async function markEpochExamSkipped(periodId: string): Promise<EpochExamRecord> {
  const all = await epochExamState();
  const rec: EpochExamRecord = { status: 'skipped', ts: Date.now() };
  all[periodId] = rec;
  await kvSet(KEY, all);
  return rec;
}
