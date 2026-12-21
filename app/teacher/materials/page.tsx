import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { MaterialsManagerPage } from '@/features/study-materials/components/teacher/MaterialsManagerPage';

export const metadata: Metadata = {
  title: 'Study materials — Orbit Teacher',
  description: 'Organise notes, videos and PDFs for your students.',
};

export default async function TeacherMaterialsRoute() {
  await auth.protect();
  return <MaterialsManagerPage />;
}
