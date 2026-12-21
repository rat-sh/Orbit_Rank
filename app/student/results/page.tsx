import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentResultsPage } from '@/features/student-results/components/StudentResultsPage';

export const metadata: Metadata = {
  title: 'Results | Orbit Student',
  description: 'View your exam scores and performance history.',
};

export default async function StudentResultsRoute() {
  await auth.protect();
  return <StudentResultsPage />;
}
