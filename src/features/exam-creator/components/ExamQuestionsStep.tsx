import { ChevronLeft, Save, Key } from 'lucide-react';
import { PaperItem, getQuestionsFromItems, QuestionPaperBuilder } from '@/features/question-builder/components/QuestionPaperBuilder';
import { QuestionExtractionUpload, ExtractedQuestion } from '@/features/question-extraction/components/QuestionExtractionUpload';
import { QuestionGenerator } from '@/features/question-extraction/components/QuestionGenerator';

interface ExamQuestionsStepProps {
  title: string;
  subject: string;
  paperItems: PaperItem[];
  questionsDirty: boolean;
  savingQuestions: boolean;
  uploadingImg: boolean;
  editingExamId: string | null;
  isInstant: boolean;
  onPaperChange: (items: PaperItem[]) => void;
  onUploadImage: (file: File) => Promise<string | null>;
  onExtractedQuestions: (extracted: ExtractedQuestion[]) => void;
  onBack: () => Promise<void>;
  onSaveQuestions: () => Promise<boolean>;
  onSaveAndGenerateKey: () => Promise<void>;
}

export function ExamQuestionsStep({
  title,
  subject,
  paperItems,
  questionsDirty,
  savingQuestions,
  uploadingImg,
  editingExamId,
  isInstant,
  onPaperChange,
  onUploadImage,
  onExtractedQuestions,
  onBack,
  onSaveQuestions,
  onSaveAndGenerateKey,
}: ExamQuestionsStepProps) {
  return (
    <div className="space-y-4">
      <section aria-labelledby="question-paper-heading">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-orbit-line pb-4">
          <div>
            <h3 id="question-paper-heading" className="font-display text-xl font-semibold tracking-tight text-orbit-ink">
              {title || 'Question Paper'}
            </h3>
            <p className="mt-0.5 text-sm text-orbit-muted">Add sections and questions, then save when ready.</p>
          </div>
          {questionsDirty && (
            <span className="ui-pill ui-pill--saf">Unsaved changes</span>
          )}
        </div>
        <div className="mb-4">
          <QuestionGenerator title={title} subject={subject} onGenerated={onExtractedQuestions} />
        </div>
        <div className="mb-4">
          <QuestionExtractionUpload onExtracted={onExtractedQuestions} />
        </div>
        <QuestionPaperBuilder
          items={paperItems}
          onChange={onPaperChange}
          onUploadImage={onUploadImage}
          uploading={uploadingImg}
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-orbit-line pt-4">
        <button
          onClick={onBack}
          className="ui-btn ui-btn--secondary ui-btn--sm"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onSaveQuestions}
            disabled={savingQuestions}
            className="ui-btn ui-btn--secondary ui-btn--sm"
          >
            <Save className="w-4 h-4" /> {savingQuestions ? 'Saving…' : 'Save Questions'}
          </button>
          <button
            onClick={onSaveAndGenerateKey}
            disabled={getQuestionsFromItems(paperItems).length === 0 || savingQuestions}
            className="ui-btn ui-btn--primary disabled:cursor-not-allowed"
          >
            <Key className="w-4 h-4" /> {editingExamId ? 'Save & Republish' : isInstant ? 'Publish Instant Exam' : 'Save & Generate Key'}
          </button>
        </div>
      </div>
    </div>
  );
}
