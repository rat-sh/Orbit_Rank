'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSignUp } from '@clerk/nextjs';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { AuthCanvas } from '@/shared/components/layouts/AuthCanvas';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Input } from '@/shared/components/ui/Input';
import { useStudent } from '@/contexts/StudentContext';
import { Spinner } from '@/shared/components/ui/Spinner';
import { fetchMyBatchJoinRequests } from '@/features/student-join/services/student-join.service';
import { clerkPasswordErrorMessage, MIN_PASSWORD_LENGTH } from '@/features/auth/schemas/auth.schema';

/**
 * StudentJoinPage
 *
 * Two states:
 * 1. Already authenticated student → show "Join another batch" form
 * 2. Unauthenticated  → show full student signup form
 */
export function StudentJoinPage() {
  const router = useRouter();
  const { signUp, fetchStatus } = useSignUp();
  const { student, loading, joinBatch } = useStudent();
  const studentId = student?.id;

  const [form, setForm] = useState({
    fullName: '', email: '', password: '', code: '',
  });
  const [saving, setSaving] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<{ batchName: string; teacherName: string } | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [awaitingEmailVerification, setAwaitingEmailVerification] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);

  useEffect(() => {
    if (!studentId) return;
    let active = true;
    void fetchMyBatchJoinRequests()
      .then((requests) => {
        const pending = requests.find((request) => request.status === 'pending');
        if (active && pending) {
          setJoinSuccess({ batchName: pending.batch_name, teacherName: 'your teacher' });
        }
      })
      .catch(() => {
        // The join form remains usable if the prior-request summary cannot load.
      });
    return () => { active = false; };
  }, [studentId]);

  const setField = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'code') {
      setJoinError(null);
      setJoinSuccess(null);
    }
  };

  // ─── Create account flow ────────────────────────────────────────────────────

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.email.trim() || !form.password.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (form.password.length < MIN_PASSWORD_LENGTH) {
      toast.error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setSaving(true);
    const [firstName, ...lastNameParts] = form.fullName.trim().split(/\s+/);
    let error: { message?: string } | null | undefined;
    try {
      ({ error } = await signUp.password({
        emailAddress: form.email.trim(),
        password: form.password,
        firstName,
        lastName: lastNameParts.join(' ') || undefined,
      }));
    } catch (signupError) {
      setSaving(false);
      toast.error(clerkPasswordErrorMessage(signupError instanceof Error ? signupError.message : undefined));
      return;
    }
    if (error) {
      setSaving(false);
      toast.error(clerkPasswordErrorMessage(error.message));
      return;
    }

    const updateResult = await signUp.update({
      unsafeMetadata: {
        orbitProfile: { role: 'student', fullName: form.fullName.trim() },
      },
    });
    if (updateResult.error) {
      setSaving(false);
      toast.error(updateResult.error.message ?? 'Could not save the student profile details.');
      return;
    }

    if (signUp.status === 'complete') {
      await finalizeStudentSignup();
      setSaving(false);
      return;
    }
    if (signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address')) {
      const verification = await signUp.verifications.sendEmailCode();
      setSaving(false);
      if (verification.error) {
        toast.error(verification.error.message ?? 'Could not send the verification code.');
        return;
      }
      setAwaitingEmailVerification(true);
      toast.success('Check your email for a verification code.');
      return;
    }
    setSaving(false);
    toast.error('The account has additional requirements. Check the Clerk sign-up settings.');
  };

  const finalizeStudentSignup = async () => {
    await signUp.finalize({
      navigate: async ({ session, decorateUrl }) => {
        if (session?.currentTask) {
          toast.info('Email verified. Sign in to complete the remaining account step.');
          router.replace('/login?role=student');
          return;
        }
        try {
          const response = await fetch('/api/auth/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'student', fullName: form.fullName.trim() }),
          });
          const result = await response.json() as { error?: string };
          if (!response.ok) {
            toast.error(result.error ?? 'Account created, but the Orbit profile could not be saved.');
          } else {
            toast.success('Email verified. Welcome to Orbit.');
          }
          const url = decorateUrl('/student');
          if (url.startsWith('http')) window.location.href = url;
          else router.replace(url);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not finish account setup.');
          router.replace('/student');
        }
      },
    });
  };

  const handleVerifyStudentEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { error } = await signUp.verifications.verifyEmailCode({ code: verificationCode.trim() });
      if (error) {
        toast.error(error.message ?? 'That verification code was not accepted.');
        return;
      }
      setEmailVerified(true);
      if (signUp.status === 'complete') {
        await finalizeStudentSignup();
      } else {
        toast.info('Email verified. Complete the remaining sign-up steps to continue.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not verify your email. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ─── Join batch flow ────────────────────────────────────────────────────────

  const handleJoinBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim()) return;
    setJoinError(null);
    setSaving(true);
    try {
      const joined = await joinBatch(form.code);
      if (!joined) {
        throw new Error('Could not send your request. Please try again.');
      }

      if (joined.status === 'pending') {
        const batchName = joined.batchName ?? 'this batch';
        const teacherName = joined.teacherName ?? 'your teacher';
        setJoinSuccess({ batchName, teacherName });
        toast.success('Your request was sent to the teacher.');
        return;
      }

      if (joined.status === 'already_enrolled') {
        toast.success(`You are already enrolled in ${joined.batchName ?? 'this batch'}.`);
        router.replace('/student');
        return;
      }

      const messages = {
        invalid_code: 'That batch code could not be found. Check it and try again.',
        rate_limited: 'Too many attempts. Please wait a few minutes and try again.',
        removed: 'You can’t request access to this batch. Contact your teacher.',
      } as const;
      const message = messages[joined.status];
      setJoinError(message);
      toast.error(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send your request. Please try again.';
      setJoinError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Spinner size="lg" />
      </div>
    );
  }

  // Already logged in — just join another batch
  if (student) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Join a batch"
          description="Add a class using the code your teacher shared."
        />
        <Card className="max-w-2xl">
          <div className="mb-5 flex items-start gap-3">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-orbit-pine" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-orbit-ink">Join a class with a code</h2>
              <p className="mt-1 text-sm text-orbit-muted">
                Your teacher can share the batch code with you directly.
              </p>
            </div>
          </div>
          <form onSubmit={handleJoinBatch} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Input
                label="Batch code"
                value={form.code}
                onChange={(e) => setField('code', e.target.value.toUpperCase())}
                placeholder="Enter batch code"
                autoComplete="off"
                spellCheck={false}
                required
                error={joinError ?? undefined}
                className="font-mono uppercase tracking-widest"
              />
            </div>
            <Button type="submit" loading={saving} className="w-full sm:w-auto">
              Join batch
            </Button>
          </form>
          {joinSuccess && (
            <div role="status" className="mt-5 rounded-xl border border-orbit-saf bg-orbit-saf-bg p-4">
              <p className="font-semibold text-orbit-saf-ink">Request sent</p>
              <p className="mt-1 text-sm text-orbit-ink">
                Your request to join {joinSuccess.batchName} is waiting for {joinSuccess.teacherName} to approve.
              </p>
            </div>
          )}
        </Card>
      </div>
    );
  }

  // New student — create account
  return (
    <AuthCanvas
      title={<>Join your<br />class on Orbit.</>}
      body="One account for every batch you join."
      steps={[
        { title: 'Create your account', body: 'Name, email and password' },
        { title: 'Join your batch', body: 'With the link or code from your teacher' },
        { title: 'Wait for approval', body: 'Your teacher lets you in' },
      ]}
    >
      <div className="mx-auto w-full max-w-[420px]">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-semibold text-orbit-ink">Create your account</h1>
          <p className="mt-1 text-sm text-orbit-muted">Takes a minute. Next you join your teacher&apos;s batch.</p>
        </div>

        {awaitingEmailVerification && emailVerified ? (
          <section role="status" className="space-y-3 rounded-lg bg-orbit-sage/20 p-5">
            <h2 className="font-semibold text-orbit-ink">Email verified</h2>
            <p className="text-sm leading-6 text-orbit-muted">{signUp.status === 'complete' ? 'Your student account is ready. We’re opening your home screen now. You can join a batch there whenever you have your teacher’s code.' : 'Your email is verified. Sign in to complete the remaining account setup.'}</p>
            {signUp.status === 'complete' && <Link href="/student" className="ui-btn ui-btn--primary w-full">Continue to student home</Link>}
            <Link href="/login?role=student" className="block text-center text-sm font-medium text-orbit-pine hover:underline">Go to sign in instead</Link>
          </section>
        ) : awaitingEmailVerification ? (
          <form onSubmit={handleVerifyStudentEmail} className="space-y-4" noValidate>
            <div>
              <label htmlFor="student-verification-code" className="ui-field__label">Email verification code</label>
              <input id="student-verification-code" inputMode="numeric" autoComplete="one-time-code" value={verificationCode} onChange={(event) => setVerificationCode(event.target.value)} className="ui-input" />
              <p className="ui-field__hint">We sent a code to {form.email}.</p>
            </div>
            <button type="submit" disabled={saving || fetchStatus === 'fetching' || !verificationCode.trim()} className="ui-btn ui-btn--primary w-full">
              {saving || fetchStatus === 'fetching' ? 'Verifying…' : 'Verify email and continue'}
            </button>
            <button type="button" disabled={fetchStatus === 'fetching'} onClick={async () => {
              const { error } = await signUp.verifications.sendEmailCode();
              if (error) toast.error(error.message ?? 'Could not resend the code.');
              else toast.success('A new verification code was sent.');
            }} className="w-full text-sm font-medium text-orbit-pine hover:underline">Resend code</button>
          </form>
        ) : (
        <form onSubmit={handleCreateAccount} className="space-y-4" noValidate>
          <div>
            <label htmlFor="student-name" className="ui-field__label">
              Full name <span className="text-red-500">*</span>
            </label>
            <input
              id="student-name"
              required
              value={form.fullName}
              onChange={(e) => setField('fullName', e.target.value)}
              placeholder="Your full name"
              autoComplete="name"
              className="ui-input"
            />
          </div>

          <div>
            <label htmlFor="student-email" className="ui-field__label">
              Email address <span className="text-red-500">*</span>
            </label>
            <input
              id="student-email"
              required
              type="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="ui-input"
            />
          </div>

          <div>
            <label htmlFor="student-password" className="ui-field__label">
              Password <span className="text-red-500">*</span>
            </label>
            <input
              id="student-password"
              required
              type="password"
              minLength={MIN_PASSWORD_LENGTH}
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
              className="ui-input"
            />
            <p className="ui-field__hint">At least {MIN_PASSWORD_LENGTH} characters</p>
          </div>

          <button
            type="submit"
            id="student-create-account-btn"
            disabled={saving || fetchStatus === 'fetching'}
            className="ui-btn ui-btn--primary w-full"
          >
            {saving || fetchStatus === 'fetching' ? 'Creating…' : 'Create account'}
          </button>
        </form>
        )}

        <p className="mt-6 text-center text-sm text-orbit-muted">
          Already have an account?{' '}
          <Link href="/login?role=student" className="font-medium text-orbit-pine hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthCanvas>
  );
}
