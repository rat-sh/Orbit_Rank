import { supabase } from '@/shared/services/supabase-client';
import type { SignupInput } from '@/features/auth/schemas/auth.schema';
import type { UserProfile } from '@/shared/types/database.types';

/**
 * auth.service.ts
 *
 * All Supabase auth operations. No UI concerns here.
 */

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

export async function signUp(input: SignupInput) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_APP_URL.trim() !== '')
    ? process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
    : (typeof window !== 'undefined' ? window.location.origin : '');

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${origin}/login`,
      data: {
        full_name: input.full_name,
        role: 'teacher',
        phone: input.phone ?? null,
      },
    },
  });

  if (authError || !authData.user) {
    return { data: null, error: authError };
  }

  // If Supabase returns empty identities, this email is already registered
  if (authData.user.identities && authData.user.identities.length === 0) {
    return {
      data: null,
      error: new Error('An account with this email already exists. Please sign in.'),
    };
  }

  // If we have an immediate session (email confirmation disabled), update teacher profile
  if (authData.session && input.subject) {
    await supabase.from('teachers').update({
      institution_name: `Subject: ${input.subject}`,
    }).eq('id', authData.user.id);
  }

  return { data: authData, error: null };
}

export async function signOut() {
  return supabase.auth.signOut();
}

/**
 * Sends a password reset email via Supabase.
 * Redirects to /login?reset=true after the user clicks the link.
 */
export async function resetPassword(email: string) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_APP_URL.trim() !== '')
    ? process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
    : (typeof window !== 'undefined' ? window.location.origin : '');
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/login?reset=true`,
  });
  return { data, error };
}

/**
 * Updates the user's password using the current recovery session.
 */
export async function updatePassword(newPassword: string) {
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  return { data, error };
}

/**
 * Fetches the signed-in user's profile, optionally checking its Orbit user ID.
 */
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
  if (!isUserProfile(data) || (expectedUserId !== undefined && data.id !== expectedUserId)) {
    return { data: null, error: new Error('Profile does not match the authenticated user.') };
  }
  return { data, error: null };
}
