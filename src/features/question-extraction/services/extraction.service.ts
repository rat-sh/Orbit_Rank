import type { ExtractedQuestion } from '../types/extraction.types';

export async function extractQuestionsFromFile(file: File): Promise<{ questions: ExtractedQuestion[]; partial?: boolean }> {
  const form = new FormData();
  form.append('file', file);

  const response = await fetch('/api/questions/extract', {
    method: 'POST',
    body: form,
  });

  const result = await response.json() as { questions?: ExtractedQuestion[]; error?: string; partial?: boolean };
  if (!response.ok || !result.questions?.length) {
    throw new Error(result.error ?? "Couldn't extract questions from this file.");
  }
  return { questions: result.questions, partial: result.partial };
}
