'use client';

import { useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useSignIn } from '@clerk/nextjs';
import { toast } from 'sonner';
import { AuthCanvas } from '@/shared/components/layouts/AuthCanvas';
import { ForgotPasswordSchema, MIN_PASSWORD_LENGTH, ResetPasswordSchema } from '@/features/auth/schemas/auth.schema';

type ResetStep = 'email' | 'code' | 'password';

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { signIn, fetchStatus } = useSignIn();
  const studentMode = searchParams.get('role') === 'student';
  const signInHref = studentMode ? '/login?role=student' : '/login';
  const [step, setStep] = useState<ResetStep>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const loading = fetchStatus === 'fetching';

  const sendCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = ForgotPasswordSchema.safeParse({ email });
    if (!validation.success) {
      setErrorMessage(validation.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }
    setErrorMessage('');
    const { error: createError } = await signIn.create({ identifier: email.trim() });
    if (createError) { toast.error(createError.message ?? 'Could not start password recovery.'); return; }
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) { toast.error(error.message ?? 'Could not send the reset code.'); return; }
    setStep('code');
    toast.success('Check your inbox for a password reset code.');
  };

  const verifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (error) { toast.error(error.message ?? 'That reset code was not accepted.'); return; }
    setStep('password');
  };

  const submitPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = ResetPasswordSchema.safeParse({ password, confirmPassword });
    if (!validation.success) {
      setErrorMessage(validation.error.issues[0]?.message ?? 'Check the new password.');
      return;
    }
    setErrorMessage('');
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      signOutOfOtherSessions: true,
    });
    if (error) { toast.error(error.message ?? 'Could not update the password.'); return; }
    if (signIn.status === 'complete') {
      await signIn.finalize({
        navigate: async ({ session, decorateUrl }) => {
          if (session?.currentTask) return;
          const response = await fetch('/api/auth/profile', { method: 'POST', cache: 'no-store' });
          const profile = await response.json() as { role?: string; error?: string };
          if (!response.ok) { toast.error(profile.error ?? 'Password changed, but profile sync failed.'); return; }
          toast.success('Password updated.');
          const destination = profile.role === 'teacher' ? '/teacher' : '/student';
          const url = decorateUrl(destination);
          if (url.startsWith('http')) window.location.href = url;
          else router.replace(url);
        },
      });
    }
  };

  return (
    <AuthCanvas
      title={studentMode ? 'Locked out?' : <>Locked out?<br />It happens.</>}
      body={studentMode ? 'It takes about a minute. Your results stay exactly as they are.' : 'A new password takes under a minute. Your tests, batches and fees stay as you left them.'}
    >
      <div className="mx-auto w-full max-w-[380px]">
        {step === 'email' ? (
          <>
            <div className="mb-6">
              <h1 className="font-display text-[28px] font-semibold text-orbit-ink">{studentMode ? 'Forgot password' : 'Forgot your password?'}</h1>
              <p className="mt-1 text-sm leading-relaxed text-orbit-muted">Enter the email on your account. Clerk will send a one-time reset code.</p>
            </div>
            <form onSubmit={sendCode} className="space-y-5" noValidate>
              <div>
                <label htmlFor="forgot-email" className="ui-field__label">Email address</label>
                <input id="forgot-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); setErrorMessage(''); }} autoComplete="email" aria-invalid={Boolean(errorMessage)} className="ui-input" />
                {errorMessage && <p className="ui-field__error">{errorMessage}</p>}
              </div>
              <button type="submit" disabled={loading} className="ui-btn ui-btn--primary w-full">{loading ? 'Sending code…' : 'Send reset code'}</button>
            </form>
          </>
        ) : step === 'code' ? (
          <>
            <div className="mb-6 flex flex-col items-center gap-4 text-center">
              <div className="grid h-16 w-16 place-items-center rounded-full bg-orbit-sage-bg"><CheckCircle2 className="h-8 w-8 text-orbit-sage-ink" /></div>
              <h1 className="font-display text-xl font-semibold text-orbit-ink">Check your inbox</h1>
              <p className="text-sm leading-relaxed text-orbit-muted">Enter the password reset code sent to <span className="font-medium text-orbit-ink">{email}</span>.</p>
            </div>
            <form onSubmit={verifyCode} className="space-y-4">
              <input aria-label="Password reset code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} className="ui-input" required />
              <button type="submit" disabled={loading || !code.trim()} className="ui-btn ui-btn--primary w-full">{loading ? 'Verifying…' : 'Verify code'}</button>
              <button type="button" disabled={loading} onClick={async () => {
                const { error } = await signIn.resetPasswordEmailCode.sendCode();
                if (error) toast.error(error.message ?? 'Could not resend the reset code.');
                else toast.success('A new reset code was sent.');
              }} className="w-full text-sm font-medium text-orbit-pine hover:underline">Resend code</button>
            </form>
          </>
        ) : (
          <>
            <div className="mb-6">
              <h1 className="font-display text-[28px] font-semibold text-orbit-ink">Choose a new password</h1>
              <p className="mt-1 text-sm leading-relaxed text-orbit-muted">Your Clerk password protects your Orbit account.</p>
            </div>
            <form onSubmit={submitPassword} className="space-y-4" noValidate>
              <div><label htmlFor="reset-new-password" className="ui-field__label">New password</label><input id="reset-new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} className="ui-input" /></div>
              <div><label htmlFor="reset-confirm-password" className="ui-field__label">Confirm new password</label><input id="reset-confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} className="ui-input" /></div>
              {errorMessage && <p className="ui-field__error">{errorMessage}</p>}
              <button type="submit" disabled={loading} className="ui-btn ui-btn--primary w-full">{loading ? 'Updating…' : 'Update password'}</button>
            </form>
          </>
        )}
        <Link href={signInHref} className="ui-btn ui-btn--ghost mt-6 w-full"><ArrowLeft className="h-4 w-4" /> Back to sign in</Link>
      </div>
    </AuthCanvas>
  );
}
