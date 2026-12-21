import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { UpcomingExamsPage } from '@/features/upcoming-exams/components/UpcomingExamsPage';

export const metadata: Metadata = {
  title: 'Upcoming tests — Orbit Teacher',
  description: 'View all upcoming scheduled exams.',
};

export default async function TeacherUpcomingRoute() {
  await auth.protect();
  return <UpcomingExamsPage />;
}
