import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { TeacherLiveConsolePage } from '@/features/live-exam-console/components/TeacherLiveConsolePage';

export const metadata: Metadata = {
  title: 'Live exam console | Orbit Teacher',
  description: 'Monitor student progress and manage an active test.',
};

export default async function TeacherLiveConsoleRoute() {
  await auth.protect();
  return <TeacherLiveConsolePage />;
}
