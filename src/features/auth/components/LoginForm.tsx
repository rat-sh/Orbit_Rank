'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSignIn } from '@clerk/nextjs';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { AuthCanvas } from '@/shared/components/layouts/AuthCanvas';
import { toast } from 'sonner';
import { LoginSchema } from '@/features/auth/schemas/auth.schema';

/**
 * LoginForm
 *
 * Self-contained teacher login form.
 * Validates with Zod, calls auth service, redirects by role.
 * Handles password reset flow via modal popup.
 */
export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, fetchStatus } = useSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationType, setVerificationType] = useState<'email_code' | 'phone_code' | 'totp' | 'backup_code' | null>(null);
  const [finishing, setFinishing] = useState(false);
  const loading = fetchStatus === 'fetching' || finishing;
  const studentMode = searchParams.get('role') === 'student';
  const forgotPasswordHref = studentMode ? '/forgot-password?role=student' : '/forgot-password';

  const finalizeSignIn = async () => {
    setFinishing(true);
    try {
      await signIn.finalize({
        navigate: async ({ session, decorateUrl }) => {
          if (session?.currentTask) return;
          const response = await fetch('/api/auth/profile', { method: 'POST', cache: 'no-store' });
          const result = await response.json() as { role?: string; error?: string };
          if (!response.ok || (result.role !== 'teacher' && result.role !== 'student' && result.role !== 'parent')) {
            toast.error(result.error ?? 'This account does not have a usable Orbit profile.');
            return;
          }
          const destination = result.role === 'teacher' ? '/teacher' : '/student';
          if (studentMode && result.role !== 'student') toast.error('This account is registered as a Teacher.');
          if (!studentMode && result.role === 'student') toast.error('This account is registered as a Student.');
          const url = decorateUrl(destination);
          if (url.startsWith('http')) window.location.href = url;
          else router.replace(url);
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not complete sign-in.');
    } finally {
      setFinishing(false);
    }
  };

  const continueWithVerification = async () => {
    const factor = signIn.supportedSecondFactors?.find((item) =>
      item.strategy === 'email_code' || item.strategy === 'phone_code' || item.strategy === 'totp' || item.strategy === 'backup_code',
    );
    if (!factor) {
      toast.error('This account requires an additional sign-in method that is not available. Contact support.');
      return;
    }
    if (factor.strategy === 'email_code') {
      const { error } = await signIn.mfa.sendEmailCode();
      if (error) { toast.error(error.message); return; }
    } else if (factor.strategy === 'phone_code') {
      const { error } = await signIn.mfa.sendPhoneCode();
      if (error) { toast.error(error.message); return; }
    }
    setVerificationType(factor.strategy);
  };

  const handleVerifySignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    let error: { message?: string } | null = null;
    if (verificationType === 'email_code') ({ error } = await signIn.mfa.verifyEmailCode({ code: verificationCode.trim() }));
    else if (verificationType === 'phone_code') ({ error } = await signIn.mfa.verifyPhoneCode({ code: verificationCode.trim() }));
    else if (verificationType === 'totp') ({ error } = await signIn.mfa.verifyTOTP({ code: verificationCode.trim() }));
    else if (verificationType === 'backup_code') ({ error } = await signIn.mfa.verifyBackupCode({ code: verificationCode.trim() }));
    if (error) { toast.error(error.message ?? 'The verification code was not accepted.'); return; }
    if (signIn.status === 'complete') await finalizeSignIn();
  };

  const validate = () => {
    const result = LoginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: typeof errors = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as 'email' | 'password';
        if (field) fieldErrors[field] = issue.message;
      });
      setErrors(fieldErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const { error } = await signIn.password({ identifier: email.trim(), password });
    if (error) {
      toast.error(error.message ?? 'Login failed. Please try again.');
      return;
    }
    if (signIn.status === 'complete') await finalizeSignIn();
    else if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') await continueWithVerification();
    else toast.error('This account has additional sign-in requirements.');
  };

  return (
    <AuthCanvas
      title={studentMode ? 'Welcome back.' : <>Everything<br />for your class,<br />in one place.</>}
      body={studentMode ? 'Your next test, results and fees are waiting.' : 'Tests, batches, results and fees. Calm, fast and yours.'}
    >
      <div className="mx-auto w-full max-w-[380px]">
        <div className="mb-6">
          <h1 className="font-display text-[28px] font-semibold text-orbit-ink">{studentMode ? 'Sign in' : 'Welcome back'}</h1>
          <p className="mt-1 text-sm text-orbit-muted">{studentMode ? 'Use the email you signed up with.' : 'Teacher sign-in. Students join with a link from their teacher.'}</p>
        </div>

        {verificationType ? (
        <form onSubmit={handleVerifySignIn} className="space-y-5" noValidate>
          <div>
            <label htmlFor="signin-verification-code" className="ui-field__label">
              {verificationType === 'totp' ? 'Authenticator code' : verificationType === 'backup_code' ? 'Backup code' : 'Verification code'}
            </label>
            <input
              id="signin-verification-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={verificationCode}
              onChange={(event) => setVerificationCode(event.target.value)}
              className="ui-input"
              required
            />
          </div>
          <button type="submit" disabled={loading || !verificationCode.trim()} className="ui-btn ui-btn--primary w-full">
            {loading ? 'Verifying…' : 'Verify and continue'}
          </button>
          {(verificationType === 'email_code' || verificationType === 'phone_code') && (
            <button type="button" disabled={loading} onClick={() => void continueWithVerification()} className="w-full text-sm font-medium text-orbit-pine hover:underline">
              Resend code
            </button>
          )}
        </form>
        ) : (
        <form onSubmit={handleLogin} className="space-y-5" noValidate>
          <div>
            <label htmlFor="login-email" className="ui-field__label">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              className="ui-input"
            />
            {errors.email && <p className="ui-field__error">{errors.email}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="ui-field__label">
                Password
              </label>
              <Link
                href={forgotPasswordHref}
                className="text-xs font-medium text-orbit-pine hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                className="ui-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-orbit-muted hover:bg-orbit-bg hover:text-orbit-ink"
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            {errors.password && <p className="ui-field__error">{errors.password}</p>}
          </div>

          <button
            type="submit"
            id="login-submit-btn"
            disabled={loading}
            className="ui-btn ui-btn--primary w-full"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        )}

        <p className="mt-6 text-center text-sm text-orbit-muted">
          {studentMode ? 'New to Orbit?' : 'New teacher?'}{' '}
          <Link href={studentMode ? '/student/join' : '/signup'} className="font-medium text-orbit-pine hover:underline">
            {studentMode ? 'Create an account' : 'Create account'}
          </Link>
        </p>
      </div>

    </AuthCanvas>
  );
}
