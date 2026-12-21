import { auth, currentUser } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ProfileInput = {
  role?: unknown;
  fullName?: unknown;
  phone?: unknown;
  subject?: unknown;
};

function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseSecretKey) {
    return NextResponse.json({ error: 'Server-side profile storage is not configured.' }, { status: 503 });
  }

  const clerkUser = await currentUser();
  if (!clerkUser || clerkUser.id !== userId) {
    return NextResponse.json({ error: 'Could not verify the signed-in account.' }, { status: 401 });
  }

  let input: ProfileInput = {};
  try {
    input = await request.json() as ProfileInput;
  } catch {
    // A profile is also synced on ordinary sign-in, when there may be no body.
  }

  const metadata = clerkUser.unsafeMetadata as Record<string, unknown>;
  const signupData = (metadata.orbitProfile && typeof metadata.orbitProfile === 'object'
    ? metadata.orbitProfile
    : {}) as Record<string, unknown>;
  const db = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: linkedProfile, error: linkedError } = await db
    .from('users')
    .select('id, role')
    .eq('clerk_user_id', userId)
    .maybeSingle();
  if (linkedError) return NextResponse.json({ error: 'Could not read the application profile.' }, { status: 503 });

  let profile = linkedProfile;
  const legacyId = isUuid(clerkUser.externalId) ? clerkUser.externalId : null;
  if (!profile && legacyId) {
    const { data: legacyProfile, error: legacyError } = await db
      .from('users')
      .select('id, role, email')
      .eq('id', legacyId)
      .maybeSingle();
    if (legacyError) return NextResponse.json({ error: 'Could not link the migrated application profile.' }, { status: 503 });
    if (legacyProfile) {
      const clerkEmail = clerkUser.primaryEmailAddress?.emailAddress?.trim().toLowerCase();
      const legacyEmail = typeof legacyProfile.email === 'string' ? legacyProfile.email.trim().toLowerCase() : '';
      if (clerkUser.primaryEmailAddress?.verification?.status !== 'verified' || !clerkEmail || clerkEmail !== legacyEmail) {
        return NextResponse.json({ error: 'This migrated Orbit profile can only be linked with its verified email address.' }, { status: 403 });
      }
      const { data: updated, error: updateError } = await db
        .from('users')
        .update({ clerk_user_id: userId })
        .eq('id', legacyId)
        .select('id, role')
        .single();
      if (updateError) return NextResponse.json({ error: 'Could not link the migrated application profile.' }, { status: 409 });
      profile = updated;
    }
  }

  if (!profile) {
    const suppliedRole = input.role ?? signupData.role;
    const publicMetadata = clerkUser.publicMetadata as Record<string, unknown>;
    const role = publicMetadata.orbitRole === 'student'
      ? 'student'
      : suppliedRole === 'teacher' || suppliedRole === 'student' ? suppliedRole : null;
    const primaryEmail = clerkUser.primaryEmailAddress?.emailAddress ?? null;
    if (clerkUser.primaryEmailAddress?.verification?.status !== 'verified') {
      return NextResponse.json({ error: 'Verify your email with Clerk before creating an Orbit profile.' }, { status: 403 });
    }
    const fullName = cleanString(input.fullName, 100)
      ?? cleanString(signupData.fullName, 100)
      ?? cleanString(clerkUser.fullName, 100)
      ?? primaryEmail?.split('@')[0]
      ?? 'Orbit user';

    if (!role || !primaryEmail) {
      return NextResponse.json({ error: 'The account is signed in but its Orbit profile is incomplete.' }, { status: 409 });
    }

    const { data: createdProfile, error: createError } = await db
      .from('users')
      .insert({
        clerk_user_id: userId,
        full_name: fullName,
        role,
        email: primaryEmail,
        phone: cleanString(input.phone ?? signupData.phone, 40),
      })
      .select('id, role')
      .single();

    if (createError) {
      const { data: concurrentProfile } = await db
        .from('users')
        .select('id, role')
        .eq('clerk_user_id', userId)
        .maybeSingle();
      if (!concurrentProfile) return NextResponse.json({ error: 'Could not create the Orbit profile.' }, { status: 503 });
      profile = concurrentProfile;
    } else {
      profile = createdProfile;
    }

    const subject = cleanString(input.subject ?? signupData.subject, 120);
    if (profile.role === 'teacher' && subject) {
      const { error: subjectError } = await db.from('teachers').upsert(
        { id: profile.id, subject },
        { onConflict: 'id' },
      );
      if (subjectError) {
        return NextResponse.json({ error: 'The Orbit profile was created, but the teacher subject could not be saved.' }, { status: 503 });
      }
    }
  }

  const publicMetadata = clerkUser.publicMetadata as Record<string, unknown>;
  const importRowId = isUuid(typeof publicMetadata.orbitImportRowId === 'string'
    ? publicMetadata.orbitImportRowId
    : null) ? publicMetadata.orbitImportRowId as string : null;
  if (publicMetadata.orbitRole === 'student' && importRowId) {
    if (profile.role !== 'student') {
      return NextResponse.json({ error: 'This invitation is for a student account, but the Orbit profile has a different role.' }, { status: 409 });
    }
    const { data: linkedImport, error: importError } = await db.rpc('complete_student_import_signup', {
      p_row_id: importRowId,
      p_student_id: profile.id,
    });
    if (importError || linkedImport !== true) {
      return NextResponse.json({ error: 'The student account is verified, but its invited batch could not be linked. Contact the teacher who sent the invitation.' }, { status: 503 });
    }
  }

  return NextResponse.json({ id: profile.id, role: profile.role });
}
