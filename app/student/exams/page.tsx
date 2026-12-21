import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentExamsPage } from '@/features/student-exams/components/StudentExamsPage';

export const metadata: Metadata = {
  title: 'Tests | Orbit Student',
  description: 'Take exams from your enrolled batches.',
};

export default async function StudentExamsRoute() {
  await auth.protect();
  return <StudentExamsPage />;
}
