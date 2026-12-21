import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/features/auth/components/ForgotPasswordForm';

export const metadata: Metadata = {
  title: 'Forgot Password — Orbit',
  description: 'Reset your Orbit account password via email.',
};

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-orbit-bg"><div className="h-8 w-8 animate-spin rounded-full border-4 border-orbit-pine border-t-transparent" /></div>}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
