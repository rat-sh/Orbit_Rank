import { auth } from '@clerk/nextjs/server';
import TeacherHomeClient from './TeacherHomeClient';

export default async function TeacherHomeRoute() {
  await auth.protect();
  return <TeacherHomeClient />;
}
