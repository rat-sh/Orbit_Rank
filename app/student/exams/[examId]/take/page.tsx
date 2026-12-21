import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentExamsPage } from '@/features/student-exams/components/StudentExamsPage';

export const metadata: Metadata = {
  title: 'Take a test | Orbit Student',
  description: 'Exam in progress.',
};

interface Props {
  params: Promise<{ examId: string }>;
}

export default async function ExamTakePage({ params }: Props) {
  await auth.protect();
  const { examId } = await params;
  return <StudentExamsPage initialExamId={examId} />;
}
