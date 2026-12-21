import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { FeeDeskPage } from '@/features/fee-desk/components/FeeDeskPage';

export const metadata: Metadata = {
  title: 'Fee Desk | Orbit Teacher',
  description: 'Manage fee plans, invoices, claims, and payment history.',
};

export default async function TeacherFeeDeskRoute() {
  await auth.protect();
  return <FeeDeskPage />;
}
