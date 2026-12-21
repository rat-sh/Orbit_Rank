import { NextRequest, NextResponse } from 'next/server';
import { hasSupportedMagicBytes, normalizeQuestions } from './extraction-utils';
import { generatedQuestionSchema, requestStructuredOutput } from '@/shared/services/openai-server';
import { requireOrbitRole } from '@/shared/services/orbit-server-auth';
import { consumeAiRequest } from '@/shared/services/ai-rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 120;

const maximumFileBytes = 10 * 1024 * 1024;
const supportedTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function responseError(message: string, status = 422) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const authState = await requireOrbitRole('teacher');
    if (!authState.ok) return responseError(authState.message, authState.status);
    if (!process.env.OPENAI_API_KEY) {
      return responseError('AI paper import is not configured on this deployment.', 503);
    }
    if (!consumeAiRequest(authState.identity.orbitUserId)) return responseError('AI request limit reached. Try again later.', 429);

    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return responseError('Choose a PDF, image, or Word document first.', 400);
    if (file.size === 0) return responseError('The selected file is empty.', 400);
    if (file.size > maximumFileBytes) return responseError('Files must be 10 MB or smaller.', 413);

    const mimeType = file.type;
    if (!supportedTypes.has(mimeType)) return responseError('Unsupported file type. Use PDF, PNG, JPG, WebP, or DOCX.', 415);

    const fileBuffer = new Uint8Array(await file.arrayBuffer());
    if (!hasSupportedMagicBytes(mimeType, fileBuffer)) {
      return responseError('The file contents do not match the selected file type.', 415);
    }

    const base64 = Buffer.from(fileBuffer).toString('base64');
    const documentPart = mimeType.startsWith('image/')
      ? { type: 'input_image', image_url: `data:${mimeType};base64,${base64}`, detail: 'high' }
      : { type: 'input_file', filename: file.name.slice(0, 160), file_data: `data:${mimeType};base64,${base64}`, ...(mimeType === 'application/pdf' ? { detail: 'high' } : {}) };
    const prompt = `Extract assessable questions from the attached educational paper. Return every readable question and preserve the exact section headings in section_title. Use mcq, true_false, numerical, or theoretical. For MCQ, options must contain the full option text without A/B/C/D labels. correct_answer must be the full matching option text, never a letter; use an empty string when the source does not establish the answer. Do not guess unreadable content or answer keys. Preserve formulas, tables, diagrams, chart labels, units, and relationships needed to solve a question. Set marks and positive_marks to the printed value, or 1 if no value is shown; negative_marks is 0 unless the document specifies otherwise. Set chapter_tag to a printed chapter/topic when identifiable, otherwise an empty string. Omit only content that is not a question. Keep the extracted questions in source order.`;

    const result = await requestStructuredOutput<{ questions: unknown[] }>({
      name: 'orbit_extracted_questions',
      schema: generatedQuestionSchema,
      input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }, documentPart] }],
      maxOutputTokens: 12_000,
      timeoutMs: 110_000,
    });
    const normalized = normalizeQuestions(result.questions);
    if (!normalized.questions.length) return responseError('No reliable questions were found. Try a clearer file or manual entry.');

    return NextResponse.json(normalized);
  } catch {
    return responseError('Question extraction failed. Try again or use manual entry.', 502);
  }
}
