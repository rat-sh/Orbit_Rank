import { supabase } from '@/shared/services/supabase-client';
import type { UserProfile } from '@/shared/types/database.types';

/** Reads the current user's Orbit profile under Clerk's Supabase third-party JWT. */
function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'string'
    && 'full_name' in value && typeof value.full_name === 'string'
    && 'role' in value && (value.role === 'teacher' || value.role === 'student' || value.role === 'parent')
    && 'email' in value && (typeof value.email === 'string' || value.email === null)
    && 'phone' in value && (typeof value.phone === 'string' || value.phone === null)
    && 'created_at' in value && typeof value.created_at === 'string';
}

export async function fetchProfile(expectedUserId?: string): Promise<{ data: UserProfile | null; error: Error | null }> {
  const { data, error } = await supabase.rpc('get_my_user_profile').maybeSingle();
  if (error) return { data: null, error };
  if (!isUserProfile(data) || (expectedUserId && data.id !== expectedUserId)) {
    return { data: null, error: new Error('The authenticated account does not have a matching Orbit profile.') };
  }
  return { data, error: null };
}
