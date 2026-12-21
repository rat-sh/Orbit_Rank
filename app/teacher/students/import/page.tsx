import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentImportPage } from '@/features/batch-manager/components/StudentImportPage';

export const metadata: Metadata = {
  title: 'Import students | Orbit Teacher',
  description: 'Validate a student CSV and send Clerk invitations to a batch.',
};

export default async function TeacherStudentImportRoute() {
  await auth.protect();
  return <StudentImportPage />;
}
