'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, GraduationCap, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useStudent } from '@/contexts/StudentContext';
import { Spinner } from '@/shared/components/ui/Spinner';
import { AuthCanvas } from '@/shared/components/layouts/AuthCanvas';

/** Welcome page and role gate. Signed-in users continue to their existing portal. */
export default function Home() {
  const { user, profile, loading: authLoading } = useAuth();
  const { student, loading: studentLoading } = useStudent();
  const router = useRouter();

  useEffect(() => {
    if (authLoading || studentLoading) return;
    if (user && profile?.role === 'teacher') router.replace('/teacher');
    else if (student) router.replace('/student');
  }, [user, profile, student, authLoading, studentLoading, router]);

  if (authLoading || studentLoading) {
    return <div className="grid min-h-screen place-items-center bg-orbit-bg"><Spinner /></div>;
  }

  return (
    <AuthCanvas variant="welcome" title="Run the test. Keep the record." body="Choose your role to get a tailored experience.">
      <div className="auth-roles">
        <div className="auth-roles__heading">
          <p className="auth-roles__eyebrow">Choose your space</p>
          <p className="auth-roles__hint">A focused workspace for every side of learning.</p>
        </div>
        <Link href="/login" className="auth-role" aria-label="I teach. Sign in or create a teacher account.">
          <span className="auth-role__icon"><UserRound className="h-[22px] w-[22px]" strokeWidth={1.7} aria-hidden="true" /></span>
          <span className="auth-role__title">I teach</span>
          <span className="auth-role__description">Create tests, manage batches, collect fees and track results.</span>
          <ArrowRight className="auth-role__arrow h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
        </Link>
        <Link href="/student/join" className="auth-role auth-role--student" aria-label="I'm a student. Join your teacher's batch.">
          <span className="auth-role__icon"><GraduationCap className="h-[22px] w-[22px]" strokeWidth={1.7} aria-hidden="true" /></span>
          <span className="auth-role__title">I&apos;m a student</span>
          <span className="auth-role__description">Take tests, view results, pay fees and study better.</span>
          <ArrowRight className="auth-role__arrow h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
        </Link>
      </div>
    </AuthCanvas>
  );
}
