import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { TeacherResultsPage } from '@/features/teacher-results/components/TeacherResultsPage';

export const metadata: Metadata = {
  title: 'Results | Orbit Teacher',
  description: 'Review student submissions, grades, and result publication.',
};

export default async function TeacherResultsRoute() {
  await auth.protect();
  return <TeacherResultsPage />;
}
