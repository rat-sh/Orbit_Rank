import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { StudentFeePage } from '@/features/fee-desk/components/StudentFeePage';

export const metadata: Metadata = {
  title: 'Fees | Orbit Student',
  description: 'View fee invoices and submit payment claims for review.',
};

export default async function StudentFeeRoute() {
  await auth.protect();
  return <StudentFeePage />;
}
