import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { CalendarPage } from '@/features/calendar-schedule/components/CalendarPage';

export const metadata: Metadata = {
  title: 'Calendar — Orbit Teacher',
  description: 'Schedule and view your classes and exams.',
};

export default async function TeacherCalendarRoute() {
  await auth.protect();
  return <CalendarPage />;
}
