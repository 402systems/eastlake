import type { SupabaseClient } from '@supabase/supabase-js';
import { buildSessionContext, recordTurnResults } from './items';
import { synthesize } from './sarvam';
import { getScenario } from './scenarios';
import {
  OPENER_MESSAGE,
  runTutor,
  type ChatMessage,
  type TutorOutput,
} from './tutor';
import type { Env, Session } from './types';

const SESSIONS = 'parley_sessions';
const TURNS = 'parley_turns';

export interface TurnView {
  id: string;
  seq: number;
  raw_transcript: string | null;
  user_text: string | null;
  tutor: TutorOutput;
  created_at: string;
}

interface StoredTurn extends TurnView {
  user_message: ChatMessage | null;
  assistant_content: ChatMessage;
}

const TURN_VIEW_COLS = 'id, seq, raw_transcript, user_text, tutor, created_at';

/** TTS failures shouldn't lose a turn: the app can show text and retry audio. */
async function speak(env: Env, text: string): Promise<string | null> {
  try {
    return await synthesize(env.SARVAM_API_KEY, text);
  } catch (err) {
    console.error(err);
    return null;
  }
}

async function loadSession(
  db: SupabaseClient,
  userId: string,
  id: string
): Promise<Session> {
  const { data, error } = await db
    .from(SESSIONS)
    .select('id, scenario, context, created_at')
    .eq('id', id)
    .eq('user_id', userId)
    .single();
  if (error || !data) throw new NotFound('Session not found');
  return data as Session;
}

export class NotFound extends Error {}

export async function startSession(
  env: Env,
  db: SupabaseClient,
  userId: string,
  scenarioId: string
): Promise<{ session: Session; turn: TurnView; audio: string | null }> {
  const scenario = getScenario(scenarioId);
  const context = await buildSessionContext(db, userId);

  const { data: session, error } = await db
    .from(SESSIONS)
    .insert({ user_id: userId, scenario: scenario.id, context })
    .select('id, scenario, context, created_at')
    .single();
  if (error || !session)
    throw new Error(error?.message ?? 'Could not create session');

  const userMessage: ChatMessage = {
    role: 'user',
    content: OPENER_MESSAGE,
  };
  const tutor = await runTutor(
    env.OPENROUTER_API_KEY,
    scenario,
    context,
    [userMessage],
    { sessionId: session.id }
  );

  const [turn, audio] = await Promise.all([
    insertTurn(db, {
      session_id: session.id,
      user_id: userId,
      seq: 0,
      raw_transcript: null,
      user_text: null,
      user_message: userMessage,
      assistant_content: tutor.message,
      tutor: tutor.output,
    }),
    speak(env, tutor.output.reply.kannada),
  ]);
  return { session: session as Session, turn, audio };
}

export async function takeTurn(
  env: Env,
  db: SupabaseClient,
  userId: string,
  sessionId: string,
  text: string,
  rawTranscript: string | null
): Promise<{ turn: TurnView; audio: string | null }> {
  const session = await loadSession(db, userId, sessionId);
  const { data: history, error } = await db
    .from(TURNS)
    .select(`${TURN_VIEW_COLS}, user_message, assistant_content`)
    .eq('session_id', sessionId)
    .order('seq', { ascending: true });
  if (error) throw new Error(error.message);
  const turns = (history ?? []) as StoredTurn[];

  // Replay the conversation exactly as it happened.
  const messages: ChatMessage[] = [];
  for (const t of turns) {
    if (t.user_message) messages.push(t.user_message);
    messages.push(t.assistant_content);
  }
  const userMessage: ChatMessage = {
    role: 'user',
    content: text,
  };
  messages.push(userMessage);

  const tutor = await runTutor(
    env.OPENROUTER_API_KEY,
    getScenario(session.scenario),
    session.context,
    messages,
    { sessionId }
  );

  const audioPromise = speak(env, tutor.output.reply.kannada);
  const turn = await insertTurn(db, {
    session_id: sessionId,
    user_id: userId,
    seq: (turns.at(-1)?.seq ?? -1) + 1,
    raw_transcript: rawTranscript,
    user_text: text,
    user_message: userMessage,
    assistant_content: tutor.message,
    tutor: tutor.output,
  });
  const [audio] = await Promise.all([
    audioPromise,
    recordTurnResults(db, userId, turn.id, tutor.output),
  ]);
  return { turn, audio };
}

export async function getSession(
  db: SupabaseClient,
  userId: string,
  sessionId: string
) {
  const session = await loadSession(db, userId, sessionId);
  const { data, error } = await db
    .from(TURNS)
    .select(TURN_VIEW_COLS)
    .eq('session_id', sessionId)
    .order('seq', { ascending: true });
  if (error) throw new Error(error.message);
  return { session, turns: (data ?? []) as TurnView[] };
}

async function insertTurn(
  db: SupabaseClient,
  row: Record<string, unknown>
): Promise<TurnView> {
  const { data, error } = await db
    .from(TURNS)
    .insert(row)
    .select(TURN_VIEW_COLS)
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Could not save turn');
  return data as TurnView;
}
