import { createClient } from '@eastlake/lib-core-supabase-auth/native/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { config } from '../parley.config';
import type { Attempt, Item, Scenario, Session, Turn } from './types';

/** Tutor turns run speech-to-text, Claude and text-to-speech, so allow some time. */
const REQUEST_TIMEOUT_MS = 60_000;

let supabase: SupabaseClient | null = null;
function getSupabase(): SupabaseClient {
  supabase ??= createClient();
  return supabase;
}

async function getAccessToken(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not signed in');
  return token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${config.apiBase}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body instanceof FormData
          ? {}
          : { 'Content-Type': 'application/json' }),
        ...init.headers,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('The tutor took too long. Try again.');
    }
    throw new Error("Couldn't reach Parley. Check your connection.");
  } finally {
    clearTimeout(timeout);
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error((body.error as string) ?? `Request failed (${res.status})`);
  }
  return body as T;
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  scenarios: () => request<Scenario[]>('/scenarios'),

  transcribe: (uri: string) => {
    const form = new FormData();
    // React Native's FormData accepts a { uri, name, type } file descriptor.
    form.append('file', {
      uri,
      name: 'speech.m4a',
      type: 'audio/m4a',
    } as unknown as Blob);
    return request<{ transcript: string }>('/transcribe', {
      method: 'POST',
      body: form,
    });
  },

  startSession: (scenario: string) =>
    post<{ session: Session; turn: Turn; audio: string | null }>('/sessions', {
      scenario,
    }),

  getSession: (id: string) =>
    request<{ session: Session; turns: Turn[] }>(`/sessions/${id}`),

  takeTurn: (sessionId: string, text: string, rawTranscript: string | null) =>
    post<{ turn: Turn; audio: string | null }>(`/sessions/${sessionId}/turns`, {
      text,
      raw_transcript: rawTranscript,
    }),

  tts: (text: string, pace?: number) =>
    post<{ audio: string }>('/tts', { text, pace }),

  items: () => request<Item[]>('/items'),
  attempts: (itemId: string) => request<Attempt[]>(`/items/${itemId}/attempts`),
};
