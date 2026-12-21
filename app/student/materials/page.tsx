import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { MaterialsBrowserPage } from '@/features/study-materials/components/student/MaterialsBrowserPage';

export const metadata: Metadata = {
  title: 'Study materials | Orbit Student',
  description: 'Browse study materials shared by your teachers.',
};

export default async function StudentMaterialsRoute() {
  await auth.protect();
  return <MaterialsBrowserPage />;
}
