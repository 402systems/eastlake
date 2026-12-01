import type { SupabaseClient } from '@supabase/supabase-js';
import { review, struggleScore } from './srs';
import type { TutorOutput } from './tutor';
import type { Item, ItemKind, SessionContext } from './types';

const ITEMS = 'parley_items';
const ATTEMPTS = 'parley_attempts';
const ITEM_COLS =
  'id, kind, key, label, gloss, times_correct, times_wrong, stability_days, due_at, last_seen_at';

const MAX_FOCUS = 8;
const MAX_KNOWN_KEYS = 200;

/** Picks what the tutor should steer toward this session and freezes it. */
export async function buildSessionContext(
  db: SupabaseClient,
  userId: string
): Promise<SessionContext> {
  const { data, error } = await db
    .from(ITEMS)
    .select(ITEM_COLS)
    .eq('user_id', userId)
    .order('last_seen_at', { ascending: false, nullsFirst: false })
    .limit(MAX_KNOWN_KEYS);
  if (error) throw new Error(error.message);
  const items = (data ?? []) as Item[];

  const now = Date.now();
  const focus = items
    .filter((i) => new Date(i.due_at).getTime() <= now)
    .sort((a, b) => struggleScore(b) - struggleScore(a))
    .slice(0, MAX_FOCUS)
    .map(({ kind, key, label, gloss }) => ({ kind, key, label, gloss }));

  // Sorted so the prompt text doesn't depend on row order.
  const known_keys = items.map((i) => `${i.kind}:${i.key}`).sort();
  return { focus, known_keys };
}

type Ref = { kind: ItemKind; key: string; label: string; gloss: string };

const refId = (r: { kind: string; key: string }) => `${r.kind}:${r.key.trim()}`;

/** Loads items by kind:key, creating any that don't exist yet. */
async function ensureItems(
  db: SupabaseClient,
  userId: string,
  refs: Ref[]
): Promise<Map<string, Item>> {
  const unique = new Map(refs.map((r) => [refId(r), r]));
  if (unique.size === 0) return new Map();

  const rows = [...unique.values()].map((r) => ({
    user_id: userId,
    kind: r.kind,
    key: r.key.trim(),
    label: r.label,
    gloss: r.gloss,
  }));
  const { error: upsertError } = await db
    .from(ITEMS)
    .upsert(rows, { onConflict: 'user_id,kind,key', ignoreDuplicates: true });
  if (upsertError) throw new Error(upsertError.message);

  const { data, error } = await db
    .from(ITEMS)
    .select(ITEM_COLS)
    .eq('user_id', userId)
    .in(
      'key',
      rows.map((r) => r.key)
    );
  if (error) throw new Error(error.message);
  const byId = new Map<string, Item>();
  for (const item of (data ?? []) as Item[]) {
    if (unique.has(refId(item))) byId.set(refId(item), item);
  }
  return byId;
}

/**
 * Applies one tutor turn to the learner's items:
 * - each correction counts as a miss on its item (the item is created if needed)
 * - used_correctly counts as a hit, but only on items that already exist
 * - new_vocab items are created so later sessions bring them back
 */
export async function recordTurnResults(
  db: SupabaseClient,
  userId: string,
  turnId: string,
  out: TutorOutput
): Promise<void> {
  const misses = out.corrections.map((c) => c.item);
  const items = await ensureItems(db, userId, [...misses, ...out.new_vocab]);

  // Hits only count toward items that already exist.
  const hitRefs = out.used_correctly.filter(
    (r) => !misses.some((m) => refId(m) === refId(r))
  );
  if (hitRefs.length) {
    const { data } = await db
      .from(ITEMS)
      .select(ITEM_COLS)
      .eq('user_id', userId)
      .in(
        'key',
        hitRefs.map((r) => r.key.trim())
      );
    for (const item of (data ?? []) as Item[]) items.set(refId(item), item);
  }

  const now = new Date();
  const updates: PromiseLike<unknown>[] = [];
  const attempts: Record<string, unknown>[] = [];

  // Several corrections can land on one item: count each, but schedule once.
  const missCounts = new Map<string, number>();
  for (const c of out.corrections) {
    const item = items.get(refId(c.item));
    if (!item) continue;
    missCounts.set(item.id, (missCounts.get(item.id) ?? 0) + 1);
    attempts.push({
      user_id: userId,
      item_id: item.id,
      turn_id: turnId,
      correct: false,
      you_said: c.you_said,
      correction: c.correct,
      explanation: c.explanation,
    });
  }
  for (const [itemId, count] of missCounts) {
    const item = [...items.values()].find((i) => i.id === itemId)!;
    const next = review(item, false, now);
    next.times_wrong = item.times_wrong + count;
    updates.push(db.from(ITEMS).update(next).eq('id', itemId));
  }

  for (const r of hitRefs) {
    const item = items.get(refId(r));
    if (!item || missCounts.has(item.id)) continue;
    attempts.push({
      user_id: userId,
      item_id: item.id,
      turn_id: turnId,
      correct: true,
    });
    updates.push(
      db
        .from(ITEMS)
        .update(review(item, true, now))
        .eq('id', item.id)
    );
  }

  if (attempts.length) updates.push(db.from(ATTEMPTS).insert(attempts));
  const results = await Promise.all(updates);
  for (const r of results as { error?: { message: string } | null }[]) {
    if (r?.error) throw new Error(r.error.message);
  }
}

/** Review screen: items ordered by how much the learner struggles with them. */
export async function listItems(
  db: SupabaseClient,
  userId: string
): Promise<Item[]> {
  const { data, error } = await db
    .from(ITEMS)
    .select(ITEM_COLS)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Item[]).sort(
    (a, b) => struggleScore(b) - struggleScore(a)
  );
}

export async function listAttempts(
  db: SupabaseClient,
  userId: string,
  itemId: string
) {
  const { data, error } = await db
    .from(ATTEMPTS)
    .select('id, correct, you_said, correction, explanation, created_at')
    .eq('user_id', userId)
    .eq('item_id', itemId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
}
