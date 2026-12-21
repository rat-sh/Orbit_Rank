'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth as useClerkAuth } from '@clerk/nextjs';
import type { UserProfile } from '@/shared/types/database.types';
import { fetchProfile } from '@/features/auth/services/auth.service';
import { setSupabaseAccessTokenProvider } from '@/shared/services/supabase-client';

export interface AppAuthUser {
  /** Stable Orbit UUID used by existing Supabase relations and RLS. */
  id: string;
  /** Clerk is the authentication identity provider. */
  clerkId: string;
  email: string | null;
}

interface ProfileLoad {
  clerkId: string;
  profile: UserProfile | null;
  error: string | null;
}

interface AuthContextType {
  user: AppAuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  error: null,
  signOut: async () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken, signOut: clerkSignOut } = useClerkAuth();
  const [profileLoad, setProfileLoad] = useState<ProfileLoad | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    setSupabaseAccessTokenProvider(() => getToken());
    return () => setSupabaseAccessTokenProvider(async () => null);
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;

    let active = true;
    void (async () => {
      try {
        const response = await fetch('/api/auth/profile', { method: 'POST', cache: 'no-store' });
        const result = await response.json() as { id?: string; error?: string };
        if (!response.ok || !result.id) {
          throw new Error(result.error ?? 'Could not prepare the Orbit profile.');
        }

        const { data, error } = await fetchProfile(result.id);
        if (error || !data) throw error ?? new Error('The Orbit profile was not found.');
        if (active) setProfileLoad({ clerkId: userId, profile: data, error: null });
      } catch (error) {
        if (active) setProfileLoad({
          clerkId: userId,
          profile: null,
          error: error instanceof Error ? error.message : 'Could not load the Orbit profile.',
        });
      }
    })();

    return () => { active = false; };
  }, [isLoaded, isSignedIn, userId, refreshVersion, getToken]);

  const profile = isSignedIn && userId && profileLoad?.clerkId === userId
    ? profileLoad.profile
    : null;
  const error = isSignedIn && userId && profileLoad?.clerkId === userId
    ? profileLoad.error
    : null;
  const user = useMemo<AppAuthUser | null>(() => profile && userId
    ? { id: profile.id, clerkId: userId, email: profile.email }
    : null, [profile, userId]);
  const loading = !isLoaded || (Boolean(isSignedIn && userId) && profileLoad?.clerkId !== userId);

  const signOut = useCallback(async () => {
    await clerkSignOut();
  }, [clerkSignOut]);
  const refresh = useCallback(async () => {
    setRefreshVersion((version) => version + 1);
  }, []);

  const value = useMemo(() => ({ user, profile, loading, error, signOut, refresh }), [
    user, profile, loading, error, signOut, refresh,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
