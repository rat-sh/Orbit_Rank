import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { QuestionBankPage } from '@/features/question-bank/components/QuestionBankPage';

export const metadata: Metadata = {
  title: 'Question bank — Orbit Teacher',
  description: 'Manage your stored question papers.',
};

export default async function TeacherBankRoute() {
  await auth.protect();
  return <QuestionBankPage />;
}
