import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { ManualGradingPage } from '@/features/teacher-results/components/ManualGradingPage';

export const metadata: Metadata = {
  title: 'Manual grading | Orbit Teacher',
  description: 'Grade written answers and prepare student results for release.',
};

export default async function TeacherManualGradingRoute() {
  await auth.protect();
  return <ManualGradingPage />;
}
