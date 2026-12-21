import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
export default async function StudentMaterialsSlug() {
  await auth.protect();
  redirect('/student/materials');
}
