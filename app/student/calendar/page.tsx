import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentCalendarPage } from '@/features/student-exams/components/StudentCalendarPage';

export const metadata: Metadata = {
  title: 'Calendar — Orbit Student',
  description: 'See tests scheduled by your teachers.',
};

export default async function StudentCalendarRoute() {
  await auth.protect();
  return <StudentCalendarPage />;
}
