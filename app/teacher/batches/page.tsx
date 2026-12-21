import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { BatchManagerPage } from '@/features/batch-manager/components/BatchManagerPage';

export const metadata: Metadata = {
  title: 'Batches & students — Orbit Teacher',
  description: 'Manage your teaching groups, enrollments, and student records.',
};

export default async function TeacherBatchesRoute() {
  await auth.protect();
  return <BatchManagerPage />;
}
