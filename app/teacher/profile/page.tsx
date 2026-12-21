import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { TeacherProfilePage } from '@/features/teacher-profile/components/TeacherProfilePage';

export const metadata: Metadata = {
  title: 'Profile — Orbit Teacher',
  description: 'Manage your teacher profile and notification preferences.',
};

export default async function TeacherProfileRoute() {
  await auth.protect();
  return <TeacherProfilePage />;
}
