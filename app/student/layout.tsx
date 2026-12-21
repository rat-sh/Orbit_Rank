'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { CalendarDays, ClipboardCheck, FileText, FolderOpen, Home, WalletCards } from 'lucide-react';
import { useStudent } from '@/contexts/StudentContext';
import { Spinner } from '@/shared/components/ui/Spinner';
import { PortalShell, type PortalNavGroup } from '@/shared/components/layouts/PortalShell';
import { Button } from '@/shared/components/ui/Button';

const GROUPS: PortalNavGroup[] = [
  {
    label: 'My class',
    items: [
      { id: 'home', label: 'Home', icon: Home, href: '/student' },
      { id: 'calendar', label: 'Calendar', icon: CalendarDays, href: '/student/calendar' },
      { id: 'exams', label: 'Tests', icon: ClipboardCheck, href: '/student/exams' },
      { id: 'results', label: 'Results', icon: FileText, href: '/student/results' },
    ],
  },
  {
    label: 'Learn',
    items: [
      { id: 'materials', label: 'Study materials', icon: FolderOpen, href: '/student/materials' },
    ],
  },
  {
    label: 'Account',
    items: [{ id: 'fees', label: 'Fees', icon: WalletCards, href: '/student/fees' }],
  },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const { student, loading, error, signOut, refresh } = useStudent();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading || error) return;
    if (!student && pathname !== '/student/join') {
      router.replace('/student/join');
    }
  }, [student, loading, error, pathname, router]);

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
          <p className="text-xs font-semibold uppercase tracking-wide text-orbit-clay-ink">Student account setup</p>
          <h1 className="font-display text-2xl font-semibold text-orbit-ink">Your Orbit profile could not be loaded</h1>
          <p role="alert" className="text-sm leading-6 text-orbit-muted">{error}</p>
          <p className="text-sm leading-6 text-orbit-muted">Clerk manages sign-in. Orbit checks your student role and access in Supabase before opening this area.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => void refresh()}>Retry setup</Button><Button variant="secondary" onClick={() => void signOut().then(() => router.replace('/login'))}>Sign out</Button></div>
        </section>
      </main>
    );
  }

  if (!student && pathname === '/student/join') {
    return <>{children}</>;
  }

  if (!student) return null;

  const handleLogout = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <PortalShell
      homeHref="/student"
      groups={GROUPS}
      pathname={pathname}
      userName={student.full_name}
      userMeta={student.email ?? 'Student'}
      onSignOut={() => void handleLogout()}
    >
      {children}
    </PortalShell>
  );
}
