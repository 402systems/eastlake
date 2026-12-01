import type { Item } from './types';

/**
 * Small spaced-repetition scheduler for in-conversation practice.
 *
 * Each item has a stability (days until it's worth bringing back). A correct
 * use multiplies it; the more often an item has been missed, the smaller the
 * multiplier. A mistake drops stability sharply and makes the item due at
 * once, so the next session's tutor works it back into the conversation.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CORRECT_DAYS = 1;
const MAX_EASE = 2.5;
const MIN_EASE = 1.3;
const LAPSE_FACTOR = 0.3;
const MIN_STABILITY_DAYS = 0.25;

type SrsState = Pick<Item, 'times_correct' | 'times_wrong' | 'stability_days'>;

export interface SrsUpdate {
  times_correct: number;
  times_wrong: number;
  stability_days: number;
  due_at: string;
  last_seen_at: string;
}

export function review(
  item: SrsState,
  correct: boolean,
  now = new Date()
): SrsUpdate {
  const times_correct = item.times_correct + (correct ? 1 : 0);
  const times_wrong = item.times_wrong + (correct ? 0 : 1);

  let stability_days: number;
  let dueMs: number;
  if (correct) {
    const missRate = times_wrong / (times_correct + times_wrong);
    const ease = Math.max(MIN_EASE, MAX_EASE - 1.5 * missRate);
    stability_days =
      item.stability_days === 0
        ? FIRST_CORRECT_DAYS
        : item.stability_days * ease;
    dueMs = now.getTime() + stability_days * DAY_MS;
  } else {
    stability_days = Math.max(
      MIN_STABILITY_DAYS,
      item.stability_days * LAPSE_FACTOR
    );
    dueMs = now.getTime();
  }

  return {
    times_correct,
    times_wrong,
    stability_days,
    due_at: new Date(dueMs).toISOString(),
    last_seen_at: now.toISOString(),
  };
}

/** Higher = the learner struggles more with it. Used to order focus items and the Review screen. */
export function struggleScore(item: SrsState): number {
  return (item.times_wrong + 1) / (item.times_correct + 1);
}
