import { auth, clerkClient } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ImportRow = {
  job_id: string;
  batch_id: string;
  row_id: string;
  full_name: string;
  email: string;
  row_state: string;
  clerk_invitation_id: string | null;
};

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function getTeacherDatabase(token: string | null) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !publishableKey || !token) return null;
  return createClient(supabaseUrl, publishableKey, {
    accessToken: async () => token,
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET() {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const supabase = await getTeacherDatabase(await getToken());
  if (!supabase) return NextResponse.json({ error: 'Could not establish the signed-in Orbit database session.' }, { status: 503 });
  const { data: role, error } = await supabase.rpc('current_user_role');
  if (error || role !== 'teacher') return NextResponse.json({ error: 'Teacher access is required.' }, { status: 403 });
  return NextResponse.json({ invitationsAvailable: Boolean(process.env.CLERK_SECRET_KEY) });
}

export async function POST(request: Request) {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  if (!process.env.CLERK_SECRET_KEY) {
    return NextResponse.json({ error: 'Student invitations are unavailable: server-side Clerk invitations are not configured.' }, { status: 503 });
  }

  const supabase = await getTeacherDatabase(await getToken());
  if (!supabase) {
    return NextResponse.json({ error: 'Could not establish the signed-in Orbit database session.' }, { status: 503 });
  }

  let input: { jobId?: unknown; rowIds?: unknown };
  try {
    input = await request.json() as typeof input;
  } catch {
    return NextResponse.json({ error: 'Invalid import request.' }, { status: 400 });
  }
  if (!isUuid(input.jobId) || !Array.isArray(input.rowIds) || input.rowIds.length < 1 || input.rowIds.length > 300
      || !input.rowIds.every(isUuid)) {
    return NextResponse.json({ error: 'Choose between 1 and 300 valid import rows.' }, { status: 400 });
  }
  const rowIds = input.rowIds as string[];

  const { data: role, error: roleError } = await supabase.rpc('current_user_role');
  if (roleError || role !== 'teacher') {
    return NextResponse.json({ error: 'Teacher access is required.' }, { status: 403 });
  }
  const { data: rows, error: rowsError } = await supabase.rpc('get_student_import_rows', { p_job_id: input.jobId });
  if (rowsError) return NextResponse.json({ error: 'Could not load this import preview.' }, { status: 403 });

  const selected = (rows as ImportRow[] | null ?? []).filter((row) => rowIds.includes(row.row_id));
  if (selected.length !== rowIds.length || selected.some((row) => row.row_state !== 'ready' && row.row_state !== 'failed')) {
    return NextResponse.json({ error: 'Some selected rows are missing, invalid, or already processed. Refresh the preview.' }, { status: 409 });
  }

  const clerk = await clerkClient();
  const outcomes: Array<{ rowId: string; email: string; state: string; message?: string }> = [];
  for (const row of selected) {
    let invitationId: string | null = null;
    let errorMessage: string | null = null;
    try {
      const existing = await clerk.invitations.getInvitationList({ query: row.email, status: 'pending', limit: 10 });
      const matching = existing.data.find((invitation) => invitation.emailAddress.toLowerCase() === row.email.toLowerCase());
      const matchingMetadata = matching?.publicMetadata as Record<string, unknown> | null;
      if (matching && matchingMetadata?.orbitImportJobId === row.job_id && matchingMetadata?.orbitImportRowId === row.row_id) {
        invitationId = matching.id;
      } else if (matching) {
        errorMessage = 'An active Clerk invitation already exists for this email.';
      } else {
        const invitation = await clerk.invitations.createInvitation({
          emailAddress: row.email,
          redirectUrl: new URL('/student/join', request.url).toString(),
          publicMetadata: {
            orbitRole: 'student',
            orbitImportJobId: row.job_id,
            orbitImportRowId: row.row_id,
          },
        });
        invitationId = invitation.id;
      }
    } catch {
      errorMessage = 'Clerk could not send this invitation. Check the Clerk invitation settings and retry.';
    }

    const { data: savedState, error: saveError } = await supabase.rpc('record_student_import_invitation', {
      p_job_id: row.job_id,
      p_row_id: row.row_id,
      p_invitation_id: invitationId,
      p_error: errorMessage,
    });
    if (saveError) {
      outcomes.push({
        rowId: row.row_id,
        email: row.email,
        state: 'unknown',
        message: 'Clerk may have accepted the request, but the outcome could not be recorded. Refresh before retrying.',
      });
    } else {
      outcomes.push({
        rowId: row.row_id,
        email: row.email,
        state: String(savedState),
        ...(errorMessage ? { message: errorMessage } : {}),
      });
    }
  }

  return NextResponse.json({ outcomes });
}
