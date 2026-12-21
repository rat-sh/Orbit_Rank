import { auth } from '@clerk/nextjs/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type OrbitRole = 'teacher' | 'student';

export type OrbitServerIdentity = {
  clerkUserId: string;
  orbitUserId: string;
  role: OrbitRole;
  db: SupabaseClient;
};

export type OrbitIdentityResult =
  | { ok: true; identity: OrbitServerIdentity }
  | { ok: false; status: number; message: string };

/** Resolve a Clerk session to its persisted Orbit role before privileged server work. */
export async function requireOrbitRole(expectedRole: OrbitRole): Promise<OrbitIdentityResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, status: 401, message: 'Sign in to continue.' };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return { ok: false, status: 503, message: 'Orbit profile storage is not configured.' };

  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error } = await db
    .from('users')
    .select('id, role')
    .eq('clerk_user_id', userId)
    .maybeSingle();

  if (error) return { ok: false, status: 503, message: 'Could not verify your Orbit account role.' };
  if (!profile || profile.role !== expectedRole) {
    return { ok: false, status: 403, message: `A ${expectedRole} Orbit account is required.` };
  }

  return {
    ok: true,
    identity: { clerkUserId: userId, orbitUserId: profile.id, role: expectedRole, db },
  };
}
