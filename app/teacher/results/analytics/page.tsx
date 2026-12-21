import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { TeacherAnalyticsPage } from '@/features/teacher-results/components/TeacherAnalyticsPage';

export const metadata: Metadata = {
  title: 'Test analytics | Orbit Teacher',
  description: 'Review score patterns and question performance for your tests.',
};

export default async function TeacherAnalyticsRoute() {
  await auth.protect();
  return <TeacherAnalyticsPage />;
}
