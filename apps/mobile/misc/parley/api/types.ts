// Mirrors apps/api/misc/parley-api (src/tutor.ts, src/types.ts, src/sessions.ts).

export type ItemKind = 'vocab' | 'grammar';

export interface ItemRef {
  kind: ItemKind;
  key: string;
  label: string;
  gloss: string;
}

export type CorrectionType =
  | 'case'
  | 'tense'
  | 'agreement'
  | 'honorific'
  | 'vocab'
  | 'word_order'
  | 'unnatural';

export interface Correction {
  you_said: string;
  correct: string;
  type: CorrectionType;
  explanation: string;
  item: ItemRef;
}

export interface TutorOutput {
  reply: { kannada: string; romanized: string; english: string };
  corrected_sentence: string | null;
  corrections: Correction[];
  used_correctly: ItemRef[];
  new_vocab: ItemRef[];
}

export interface Turn {
  id: string;
  seq: number;
  raw_transcript: string | null;
  user_text: string | null;
  tutor: TutorOutput;
  created_at: string;
}

export interface Session {
  id: string;
  scenario: string;
  created_at: string;
}

export interface Scenario {
  id: string;
  title: string;
  emoji: string;
}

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

export interface Attempt {
  id: string;
  correct: boolean;
  you_said: string | null;
  correction: string | null;
  explanation: string | null;
  created_at: string;
}
