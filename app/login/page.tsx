import { Suspense } from 'react';
import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/components/LoginForm';

export const metadata: Metadata = {
  title: 'Sign in — Orbit',
  description: 'Sign in to your Orbit teacher or student account.',
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-orbit-bg"><div className="h-8 w-8 animate-spin rounded-full border-4 border-orbit-pine border-t-transparent" /></div>}>
      <LoginForm />
    </Suspense>
  );
}
