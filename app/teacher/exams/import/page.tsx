import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { PaperImportPage } from '@/features/question-extraction/components/PaperImportPage';

export const metadata: Metadata = {
  title: 'Import paper | Orbit Teacher',
  description: 'Extract, review, and save paper questions into an unpublished draft test.',
};

export default async function TeacherPaperImportRoute() {
  await auth.protect();
  return <PaperImportPage />;
}
