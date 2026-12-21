import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';

// Redirect dynamic slug to root — folders are handled client-side in MaterialsManagerPage
export default async function TeacherMaterialsSlug() {
  await auth.protect();
  redirect('/teacher/materials');
}
