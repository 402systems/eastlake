-- Parley (Kannada voice tutor) — Supabase schema
-- Run in Supabase Studio (SQL editor) against the shared eastlake project.
-- Mirrored in /SCHEMAS.md.

-- ============================================================
-- SESSIONS: one conversation. context ({ focus: Item[], known_keys: string[] })
-- is frozen at session start so the tutor's system prompt stays byte-identical
-- across turns (prompt caching).
-- ============================================================
CREATE TABLE public.parley_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario text NOT NULL,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parley_sessions_pkey PRIMARY KEY (id)
);
CREATE INDEX parley_sessions_user_id_idx ON public.parley_sessions (user_id, created_at DESC);

-- ============================================================
-- TURNS: one exchange. seq 0 is the tutor's opener (user_text NULL).
-- assistant_content is the assistant chat message, replayed verbatim on the
-- next turn.
-- ============================================================
CREATE TABLE public.parley_turns (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.parley_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seq int NOT NULL,
  raw_transcript text NULL,       -- what speech-to-text heard
  user_text text NULL,            -- what was graded (after the user's edits)
  user_message jsonb NULL,        -- the user message sent to the tutor model
  assistant_content jsonb NOT NULL,
  tutor jsonb NOT NULL,           -- parsed tutor output (reply, corrections, ...)
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parley_turns_pkey PRIMARY KEY (id),
  CONSTRAINT parley_turns_session_seq_unique UNIQUE (session_id, seq)
);

-- ============================================================
-- ITEMS: one vocab word or grammar pattern the learner is working on, with
-- spaced-repetition state. key is the canonical id the tutor reuses
-- (vocab: dictionary form in Kannada script; grammar: snake_case slug).
-- ============================================================
CREATE TABLE public.parley_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('vocab', 'grammar')),
  key text NOT NULL,
  label text NOT NULL,            -- learner-facing form, e.g. "ಅಂಗಡಿಗೆ" or "Dative -ಗೆ"
  gloss text NULL,                -- short English meaning / rule
  times_correct int NOT NULL DEFAULT 0,
  times_wrong int NOT NULL DEFAULT 0,
  stability_days real NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parley_items_pkey PRIMARY KEY (id),
  CONSTRAINT parley_items_user_kind_key_unique UNIQUE (user_id, kind, key)
);
CREATE INDEX parley_items_due_idx ON public.parley_items (user_id, due_at);

-- ============================================================
-- ATTEMPTS: every right/wrong use of an item, linked to the turn.
-- ============================================================
CREATE TABLE public.parley_attempts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.parley_items(id) ON DELETE CASCADE,
  turn_id uuid NOT NULL REFERENCES public.parley_turns(id) ON DELETE CASCADE,
  correct boolean NOT NULL,
  you_said text NULL,
  correction text NULL,
  explanation text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parley_attempts_pkey PRIMARY KEY (id)
);
CREATE INDEX parley_attempts_item_idx ON public.parley_attempts (item_id, created_at DESC);

-- ============================================================
-- RLS: every row belongs to its user.
-- ============================================================
ALTER TABLE public.parley_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parley_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parley_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parley_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY parley_sessions_own ON public.parley_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY parley_turns_own ON public.parley_turns
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY parley_items_own ON public.parley_items
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY parley_attempts_own ON public.parley_attempts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
