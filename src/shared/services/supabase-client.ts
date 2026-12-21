import { createClient } from '@supabase/supabase-js';

const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const configuredSupabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseUrl = configuredSupabaseUrl ?? 'https://placeholder.supabase.co';
const supabasePublishableKey = configuredSupabasePublishableKey ?? 'placeholder-publishable-key';

if (
  typeof window !== 'undefined' &&
  (!configuredSupabaseUrl || !configuredSupabasePublishableKey)
) {
  console.error('[supabase-client] Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to connect Orbit to Supabase.');
}

type AccessTokenProvider = () => Promise<string | null>;

let accessTokenProvider: AccessTokenProvider = async () => null;

/** Clerk supplies the session JWT; Supabase remains the application-data client. */
export function setSupabaseAccessTokenProvider(provider: AccessTokenProvider) {
  accessTokenProvider = provider;
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  accessToken: async () => accessTokenProvider(),
});
