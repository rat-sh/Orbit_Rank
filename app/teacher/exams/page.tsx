import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { ExamCreatorPage } from '@/features/exam-creator/components/ExamCreatorPage';

export const metadata: Metadata = {
  title: 'Tests — Orbit Teacher',
  description: 'Create and manage exams for your batches.',
};

export default async function TeacherExamsRoute() {
  await auth.protect();
  return <ExamCreatorPage />;
}
