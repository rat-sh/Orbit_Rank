type JsonSchema = Record<string, unknown>;

type ResponseContent = {
  type?: string;
  text?: string;
};

type ResponsesApiPayload = {
  status?: string;
  output?: Array<{ content?: ResponseContent[] }>;
};

export class OpenAIRequestError extends Error {
  constructor(public readonly status: number) {
    super('The AI service could not complete this request.');
    this.name = 'OpenAIRequestError';
  }
}

/** Server-only Responses API helper. Never import from a client component. */
export async function requestStructuredOutput<T>(options: {
  name: string;
  schema: JsonSchema;
  input: unknown;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<T> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new OpenAIRequestError(503);

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-6.1-terra',
      input: options.input,
      text: {
        format: {
          type: 'json_schema',
          name: options.name,
          strict: true,
          schema: options.schema,
        },
      },
      max_output_tokens: options.maxOutputTokens ?? 8_000,
      store: false,
    }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 50_000),
    cache: 'no-store',
  });

  if (!response.ok) throw new OpenAIRequestError(response.status);
  const payload = await response.json() as ResponsesApiPayload;
  const outputText = payload.output
    ?.flatMap((item) => item.content ?? [])
    .filter((part) => part.type === 'output_text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');

  if (payload.status !== 'completed' || !outputText) throw new OpenAIRequestError(502);

  try {
    return JSON.parse(outputText) as T;
  } catch {
    throw new OpenAIRequestError(502);
  }
}

export const generatedQuestionSchema: JsonSchema = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question_text: { type: 'string' },
          question_type: { type: 'string', enum: ['mcq', 'true_false', 'numerical', 'theoretical'] },
          options: { type: 'array', items: { type: 'string' } },
          correct_answer: { type: 'string' },
          marks: { type: 'number' },
          positive_marks: { type: 'number' },
          negative_marks: { type: 'number' },
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          chapter_tag: { type: 'string' },
          section_title: { type: 'string' },
        },
        required: [
          'question_text', 'question_type', 'options', 'correct_answer', 'marks',
          'positive_marks', 'negative_marks', 'difficulty', 'chapter_tag', 'section_title',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};
