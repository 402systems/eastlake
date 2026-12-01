export interface Env {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  OPENROUTER_API_KEY: string;
  SARVAM_API_KEY: string;
}

export type ItemKind = 'vocab' | 'grammar';

export interface Item {
  id: string;
  kind: ItemKind;
  key: string;
  label: string;
  gloss: string | null;
  times_correct: number;
  times_wrong: number;
  stability_days: number;
  due_at: string;
  last_seen_at: string | null;
}

/** Frozen at session start so the tutor's system prompt is stable across turns. */
export interface SessionContext {
  focus: Pick<Item, 'kind' | 'key' | 'label' | 'gloss'>[];
  known_keys: string[];
}

export interface Session {
  id: string;
  scenario: string;
  context: SessionContext;
  created_at: string;
}
