import { auth } from '@clerk/nextjs/server';
import StudentHomeClient from './StudentHomeClient';

export default async function StudentHomeRoute() {
  await auth.protect();
  return <StudentHomeClient />;
}
