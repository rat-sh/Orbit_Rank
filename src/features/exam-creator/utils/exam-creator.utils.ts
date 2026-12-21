import { ExtractedQuestion } from '@/features/question-extraction/components/QuestionExtractionUpload';
import { PaperItem, SectionItem, blankQuestion, blankSection } from '@/features/question-builder/components/QuestionPaperBuilder';

export function generateKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
  const random = new Uint32Array(10);
  crypto.getRandomValues(random);
  return 'EXM' + Array.from(random, (value) => chars[value % chars.length]).join('');
}

export function generatePin(): string {
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return String(100000 + (random[0] % 900000));
}

export function statusBadge(status: string | undefined): { label: string; className: string } {
  switch (status) {
    case 'scheduled': return { label: 'Scheduled', className: 'ui-pill--pine' };
    case 'active':    return { label: 'Active',    className: 'ui-pill--sage' };
    case 'completed': return { label: 'Completed', className: 'ui-pill--mul' };
    case 'archived':  return { label: 'Archived',  className: 'ui-pill--neutral' };
    default:          return { label: 'Draft',     className: 'ui-pill--neutral' };
  }
}

export function createInitialPaper(): PaperItem[] {
  const section = { ...blankSection(), title: 'Section 1' };
  return [section, blankQuestion('mcq', section.id, section)];
}

export function paperItemsFromExtracted(questions: ExtractedQuestion[]): PaperItem[] {
  const items: PaperItem[] = [];
  let activeSection: SectionItem | null = null;
  let activeTitle = '';

  for (const question of questions) {
    const title = question.section_title?.trim() || 'Questions';
    if (title !== activeTitle) {
      activeTitle = title;
      activeSection = { ...blankSection(), title, positive_marks: question.positive_marks, negative_marks: question.negative_marks };
      items.push(activeSection);
    }
    items.push({
      ...blankQuestion(question.question_type, activeSection?.id ?? null, activeSection),
      question_text: question.question_text,
      options: question.question_type === 'mcq' ? question.options.map((text) => ({ text, imageUrl: null })) : [],
      correct_answer: question.correct_answer,
      positive_marks: question.positive_marks,
      negative_marks: question.negative_marks,
      difficulty: question.difficulty,
    });
  }
  return items.length ? items : createInitialPaper();
}
