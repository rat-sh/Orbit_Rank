import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { StudentProvider } from '@/contexts/StudentContext';
import { Toaster } from 'sonner';
import { startKeepAlive } from '@/lib/keepAlive';

// Start keep-alive pinger on server boot (prevents Render free-tier sleep)
startKeepAlive();

export const metadata: Metadata = {
  title: 'Orbit — Class, tests, and results',
  description: 'Create, manage, and take exams online. Built for teachers and students.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const missingEnvironmentVariables = [
    ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY],
    ['CLERK_SECRET_KEY', process.env.CLERK_SECRET_KEY],
    ['NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL],
    ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY],
    ['SUPABASE_SECRET_KEY', process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY],
  ].filter(([, value]) => !value).map(([name]) => name);

  return (
    <html lang="en">
      <body className="min-h-screen bg-orbit-bg font-sans text-orbit-ink" suppressHydrationWarning>
        {missingEnvironmentVariables.length === 0 ? (
          <ClerkProvider>
            <AuthProvider>
              <StudentProvider>
                {children}
              </StudentProvider>
            </AuthProvider>
            <Toaster position="top-right" richColors />
          </ClerkProvider>
        ) : (
          <main className="grid min-h-[80vh] place-items-center px-5 py-12">
            <section className="ui-card max-w-xl p-7">
              <p className="text-xs font-semibold uppercase tracking-widest text-orbit-pine">Authentication setup</p>
              <h1 className="mt-2 font-display text-2xl font-semibold text-orbit-ink">Connect Clerk and Orbit profile storage</h1>
              <p className="mt-3 text-sm leading-6 text-orbit-muted">
                Sign-in is handled by Clerk. Add the Clerk publishable key and server secret, Supabase URL and publishable key, and server-only Supabase secret key to the local environment, then configure Clerk as Supabase Third-Party Auth. Supabase Auth is not used as a fallback.
              </p>
              <p className="mt-4 text-sm font-medium text-orbit-ink">Missing configuration variables:</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-orbit-muted">
                {missingEnvironmentVariables.map((name) => <li key={name}><code>{name}</code></li>)}
              </ul>
            </section>
          </main>
        )}
      </body>
    </html>
  );
}
