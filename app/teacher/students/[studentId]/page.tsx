import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentRecordPage } from '@/features/batch-manager/components/StudentRecordPage';

export const metadata: Metadata = {
  title: 'Student record | Orbit Teacher',
  description: 'Review a student’s profile and results for your batches.',
};

export default async function TeacherStudentRecordRoute({ params }: PageProps<'/teacher/students/[studentId]'>) {
  await auth.protect();
  const { studentId } = await params;
  return <StudentRecordPage studentId={studentId} />;
}
