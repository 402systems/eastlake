import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from './types';

export interface RequestContext {
  userId: string;
  db: SupabaseClient;
}

/**
 * Verifies the Supabase JWT and returns the user id plus a Supabase client
 * that acts as that user, so row-level security applies to every query.
 */
export async function getContext(
  request: Request,
  env: Env
): Promise<RequestContext> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }
  const token = authHeader.slice(7);
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error || !user) throw new Error('Invalid token');
  return { userId: user.id, db };
}
