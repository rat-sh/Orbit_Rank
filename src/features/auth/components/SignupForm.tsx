'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { useSignUp } from '@clerk/nextjs';
import { toast } from 'sonner';
import { AuthCanvas } from '@/shared/components/layouts/AuthCanvas';
import { clerkPasswordErrorMessage, MIN_PASSWORD_LENGTH, SignupSchema, type SignupInput } from '@/features/auth/schemas/auth.schema';

type FieldErrors = Partial<Record<keyof SignupInput, string>>;

/**
 * SignupForm
 *
 * Teacher registration form.
 * Validates with Zod, calls auth service, redirects on success.
 */
export function SignupForm() {
  const router = useRouter();
  const { signUp, fetchStatus } = useSignUp();
  const [formData, setFormData] = useState<SignupInput>({
    full_name: '',
    phone: '',
    email: '',
    password: '',
    subject: '',
  });
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [verificationCode, setVerificationCode] = useState('');
  const [awaitingEmailVerification, setAwaitingEmailVerification] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const loading = fetchStatus === 'fetching';

  const finishSignup = async (): Promise<boolean> => {
    const response = await fetch('/api/auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'teacher',
        fullName: formData.full_name,
        phone: formData.phone,
        subject: formData.subject,
      }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      toast.error(result.error ?? 'Your account was created, but the Orbit profile could not be saved.');
      return false;
    }
    return true;
  };

  const finalizeSignup = async () => {
    await signUp.finalize({
      navigate: async ({ session, decorateUrl }) => {
        if (session?.currentTask) {
          toast.info('Email verified. Sign in to complete the remaining account step.');
          router.replace('/login?role=teacher');
          return;
        }
        try {
          const profileReady = await finishSignup();
          if (profileReady) toast.success('Teacher account created! Redirecting…');
          const url = decorateUrl('/teacher');
          if (url.startsWith('http')) window.location.href = url;
          else router.replace(url);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not finish account setup.');
        }
      },
    });
  };

  const handleChange = (field: keyof SignupInput, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear field error on change
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const validate = (): boolean => {
    const result = SignupSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: FieldErrors = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as keyof SignupInput;
        if (field) fieldErrors[field] = issue.message;
      });
      setErrors(fieldErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const [firstName, ...lastNameParts] = formData.full_name.trim().split(/\s+/);
    let error: { message?: string } | null | undefined;
    try {
      ({ error } = await signUp.password({
        emailAddress: formData.email.trim(),
        password: formData.password,
        firstName,
        lastName: lastNameParts.join(' ') || undefined,
      }));
    } catch (signupError) {
      toast.error(clerkPasswordErrorMessage(signupError instanceof Error ? signupError.message : undefined));
      return;
    }
    if (error) {
      toast.error(clerkPasswordErrorMessage(error.message));
      return;
    }

    const updateResult = await signUp.update({
      unsafeMetadata: {
        orbitProfile: {
          role: 'teacher',
          fullName: formData.full_name.trim(),
          phone: (formData.phone ?? '').trim(),
          subject: (formData.subject ?? '').trim(),
        },
      },
    });
    if (updateResult.error) {
      toast.error(updateResult.error.message ?? 'Could not save your Orbit profile details.');
      return;
    }

    if (signUp.status === 'complete') {
      await finalizeSignup();
      return;
    }
    if (signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address')) {
      const verification = await signUp.verifications.sendEmailCode();
      if (verification.error) {
        toast.error(verification.error.message ?? 'Could not send the verification code.');
        return;
      }
      setAwaitingEmailVerification(true);
      toast.success('Check your email for a verification code.');
      return;
    }
    toast.error('The account has additional requirements. Check the Clerk sign-up settings.');
  };

  const handleVerifyEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const { error } = await signUp.verifications.verifyEmailCode({ code: verificationCode.trim() });
      if (error) {
        toast.error(error.message ?? 'That verification code was not accepted.');
        return;
      }
      setEmailVerified(true);
      if (signUp.status === 'complete') {
        await finalizeSignup();
      } else {
        toast.info('Email verified. Complete the remaining sign-up steps to continue.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not verify your email. Please try again.');
    }
  };

  return (
    <AuthCanvas
      title="Set up your first class in minutes."
      body="Orbit keeps tests, results and fees in one calm place."
      steps={[
        { title: 'Create your account', body: 'Name, email and subject' },
        { title: 'Add a batch', body: 'Share one link or code with students' },
        { title: 'Run your first test', body: 'Import a paper or build one from scratch' },
      ]}
    >
      <div className="mx-auto w-full max-w-[420px]">
        <div className="mb-6">
          <h1 className="font-display text-[28px] font-semibold text-orbit-ink">Create your teacher account</h1>
          <p className="mt-1 text-sm text-orbit-muted">Free to start. Takes about two minutes.</p>
        </div>

        {awaitingEmailVerification && emailVerified ? (
          <section role="status" className="space-y-3 rounded-lg bg-orbit-sage/20 p-5">
            <h2 className="font-semibold text-orbit-ink">Email verified</h2>
            <p className="text-sm leading-6 text-orbit-muted">{signUp.status === 'complete' ? 'Your teacher account is ready. We’re opening your dashboard now.' : 'Your email is verified. Sign in to complete the remaining account setup.'}</p>
            {signUp.status === 'complete' && <Link href="/teacher" className="ui-btn ui-btn--primary w-full">Continue to teacher home</Link>}
            <Link href="/login?role=teacher" className="block text-center text-sm font-medium text-orbit-pine hover:underline">Go to sign in instead</Link>
          </section>
        ) : awaitingEmailVerification ? (
          <form onSubmit={handleVerifyEmail} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signup-verification-code" className="ui-field__label">Email verification code</label>
              <input id="signup-verification-code" inputMode="numeric" autoComplete="one-time-code" value={verificationCode} onChange={(event) => setVerificationCode(event.target.value)} className="ui-input" />
              <p className="ui-field__hint">We sent a code to {formData.email}.</p>
            </div>
            <button type="submit" disabled={loading || !verificationCode.trim()} className="ui-btn ui-btn--primary w-full">
              {loading ? 'Verifying…' : 'Verify email and continue'}
            </button>
            <button type="button" disabled={loading} onClick={async () => {
              const { error } = await signUp.verifications.sendEmailCode();
              if (error) toast.error(error.message ?? 'Could not resend the code.');
              else toast.success('A new verification code was sent.');
            }} className="w-full text-sm font-medium text-orbit-pine hover:underline">Resend code</button>
          </form>
        ) : (
        <form onSubmit={handleSignup} className="space-y-4" noValidate>
          {/* Full Name */}
          <div>
            <label htmlFor="signup-name" className="ui-field__label">
              Full name <span className="text-red-500">*</span>
            </label>
            <input
              id="signup-name"
              type="text"
              value={formData.full_name}
              onChange={(e) => handleChange('full_name', e.target.value)}
              placeholder="Your full name"
              autoComplete="name"
              aria-invalid={Boolean(errors.full_name)}
              className="ui-input"
            />
            {errors.full_name && <p className="ui-field__error">{errors.full_name}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Email */}
            <div>
              <label htmlFor="signup-email" className="ui-field__label">
                Email <span className="text-red-500">*</span>
              </label>
              <input
                id="signup-email"
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                className="ui-input"
              />
              {errors.email && <p className="ui-field__error">{errors.email}</p>}
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="signup-phone" className="ui-field__label">
                Mobile number <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                id="signup-phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="+91 9876543210"
                autoComplete="tel"
                className="ui-input"
              />
            </div>
          </div>

          {/* Subject */}
          <div>
            <label htmlFor="signup-subject" className="ui-field__label">
              Main subject <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input
              id="signup-subject"
              type="text"
              value={formData.subject}
              onChange={(e) => handleChange('subject', e.target.value)}
              placeholder="e.g., Physics"
              className="ui-input"
            />
          </div>

          {/* Password */}
          <div>
            <label htmlFor="signup-password" className="ui-field__label">
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPass ? 'text' : 'password'}
                value={formData.password}
                onChange={(e) => handleChange('password', e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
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
            <p className="ui-field__hint">At least {MIN_PASSWORD_LENGTH} characters</p>
          </div>

          <button
            type="submit"
            id="signup-submit-btn"
            disabled={loading}
            className="ui-btn ui-btn--primary mt-2 w-full"
          >
            {loading ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        )}

        <p className="mt-6 text-center text-sm text-orbit-muted">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-orbit-pine hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthCanvas>
  );
}
