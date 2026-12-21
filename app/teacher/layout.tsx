'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  CalendarDays, CalendarClock, ClipboardList, Archive, FileText, Users, FolderOpen, Home, Radio, WalletCards, FileUp,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Spinner } from '@/shared/components/ui/Spinner';
import { PortalShell, type PortalNavGroup } from '@/shared/components/layouts/PortalShell';
import { Button } from '@/shared/components/ui/Button';

const GROUPS: PortalNavGroup[] = [
  {
    label: 'Teach',
    items: [
      { id: 'home', label: 'Home', icon: Home, href: '/teacher' },
      { id: 'calendar', label: 'Calendar', icon: CalendarDays, href: '/teacher/calendar' },
      { id: 'upcoming', label: 'Upcoming tests', icon: CalendarClock, href: '/teacher/upcoming' },
      { id: 'exams', label: 'Tests', icon: ClipboardList, href: '/teacher/exams' },
      { id: 'bank', label: 'Question bank', icon: Archive, href: '/teacher/bank' },
      { id: 'results', label: 'Results', icon: FileText, href: '/teacher/results' },
      { id: 'live', label: 'Live console', icon: Radio, href: '/teacher/live' },
    ],
  },
  {
    label: 'People',
    items: [
      { id: 'batches', label: 'Batches & students', icon: Users, href: '/teacher/batches' },
      { id: 'student-import', label: 'Import students', icon: FileUp, href: '/teacher/students/import' },
      { id: 'fees', label: 'Fee Desk', icon: WalletCards, href: '/teacher/fees' },
    ],
  },
  {
    label: 'Library',
    items: [
      { id: 'materials', label: 'Study materials', icon: FolderOpen, href: '/teacher/materials' },
    ],
  },
];

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, loading, error, signOut, refresh } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !error && (!user || profile?.role !== 'teacher')) {
      router.replace('/login');
    }
  }, [user, profile, loading, error, router]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-orbit-bg">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center bg-orbit-bg px-5 py-10">
        <section className="w-full max-w-lg space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-orbit-clay-ink">Teacher account setup</p>
          <h1 className="font-display text-2xl font-semibold text-orbit-ink">Your Orbit profile could not be loaded</h1>
          <p role="alert" className="text-sm leading-6 text-orbit-muted">{error}</p>
          <p className="text-sm leading-6 text-orbit-muted">Clerk manages sign-in. Orbit then verifies your teacher role in Supabase before opening this area. The dashboard stays closed until that check succeeds.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => void refresh()}>Retry setup</Button><Button variant="secondary" onClick={() => void signOut().then(() => router.replace('/login'))}>Sign out</Button></div>
        </section>
      </main>
    );
  }

  const handleLogout = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <PortalShell
      homeHref="/teacher"
      groups={GROUPS}
      pathname={pathname}
      userName={profile?.full_name || 'Teacher'}
      userMeta="Teacher"
      profileHref="/teacher/profile"
      onSignOut={() => void handleLogout()}
    >
      {children}
    </PortalShell>
  );
}
