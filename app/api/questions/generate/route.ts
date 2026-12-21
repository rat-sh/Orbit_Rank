import { NextResponse } from 'next/server';
import { normalizeQuestions } from '../extract/extraction-utils';
import { generatedQuestionSchema, requestStructuredOutput } from '@/shared/services/openai-server';
import { requireOrbitRole } from '@/shared/services/orbit-server-auth';
import { consumeAiRequest } from '@/shared/services/ai-rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 90;

const questionTypes = ['mixed', 'mcq', 'true_false', 'numerical', 'theoretical'] as const;
const difficulties = ['mixed', 'easy', 'medium', 'hard'] as const;

export async function POST(request: Request) {
  const authState = await requireOrbitRole('teacher');
  if (!authState.ok) return NextResponse.json({ error: authState.message }, { status: authState.status });
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({ error: 'AI question drafting is not configured.' }, { status: 503 });
  if (!consumeAiRequest(authState.identity.orbitUserId)) return NextResponse.json({ error: 'AI request limit reached. Try again later.' }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Enter the subject and topic details first.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 1_500) : '';
  const count = typeof body.count === 'number' ? Math.floor(body.count) : 0;
  const type = questionTypes.includes(body.type as typeof questionTypes[number]) ? body.type as string : '';
  const difficulty = difficulties.includes(body.difficulty as typeof difficulties[number]) ? body.difficulty as string : '';
  if (!title || !subject || !topic || count < 1 || count > 40 || !type || !difficulty) {
    return NextResponse.json({ error: 'Provide a topic, 1–40 questions, a question type, and a difficulty.' }, { status: 400 });
  }

  try {
    const draft = await requestStructuredOutput<{ questions: unknown[] }>({
      name: 'orbit_draft_exam_questions',
      schema: generatedQuestionSchema,
      maxOutputTokens: 12_000,
      timeoutMs: 80_000,
      input: [
        {
          role: 'system',
          content: 'You help a teacher prepare editable assessment drafts. Create clear, age-appropriate questions grounded only in the supplied subject and topic. Do not claim the draft is validated. Write defensible answer keys and unambiguous questions. For MCQ, provide 4 plausible options and set correct_answer to the exact full option text. For non-MCQ, use an empty options array. Use chapter_tag for the topic. Keep section_title empty unless a helpful section name is evident.',
        },
        {
          role: 'user',
          content: `Exam title: ${title}\nSubject: ${subject}\nTopic/syllabus: ${topic}\nNumber of questions: ${count}\nQuestion type: ${type}\nDifficulty: ${difficulty}\nUse 1 mark per question unless a different value is pedagogically necessary. Return exactly ${count} questions when possible.`,
        },
      ],
    });
    const normalized = normalizeQuestions(draft.questions);
    if (!normalized.questions.length) return NextResponse.json({ error: 'The AI could not make a reliable draft. Try a narrower topic.' }, { status: 502 });
    return NextResponse.json(normalized);
  } catch {
    return NextResponse.json({ error: 'AI question drafting failed. Check the server AI configuration and try again.' }, { status: 502 });
  }
}
