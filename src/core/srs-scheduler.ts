import { fsrs } from 'ts-fsrs';
import { reviewRetention, type ReviewRetention } from './srs-policy';

const schedulers = new Map<ReviewRetention, ReturnType<typeof fsrs>>();

/** The quality setting changes the next transition, never a stored card's due date by itself. */
export function schedulerFor(requested?: ReviewRetention) {
  const request_retention = reviewRetention(requested);
  let scheduler = schedulers.get(request_retention);
  if (!scheduler) {
    scheduler = fsrs({ enable_fuzz: true, request_retention, maximum_interval: 3650 });
    schedulers.set(request_retention, scheduler);
  }
  return scheduler;
}
