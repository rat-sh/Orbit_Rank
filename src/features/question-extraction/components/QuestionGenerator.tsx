'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import type { ExtractedQuestion } from './QuestionExtractionUpload';

type DraftOptions = {
  topic: string;
  count: number;
  type: 'mixed' | 'mcq' | 'true_false' | 'numerical' | 'theoretical';
  difficulty: 'mixed' | 'easy' | 'medium' | 'hard';
};

export function QuestionGenerator({
  title,
  subject,
  onGenerated,
}: {
  title: string;
  subject: string;
  onGenerated: (questions: ExtractedQuestion[]) => void;
}) {
  const [options, setOptions] = useState<DraftOptions>({ topic: '', count: 5, type: 'mixed', difficulty: 'mixed' });
  const [loading, setLoading] = useState(false);

  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!options.topic.trim()) {
      toast.error('Add the chapter or topic to draft questions.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch('/api/questions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, subject, ...options }),
      });
      const result = await response.json() as { questions?: ExtractedQuestion[]; partial?: boolean; error?: string };
      if (!response.ok || !result.questions?.length) {
        toast.error(result.error ?? 'Could not draft questions.');
        return;
      }
      onGenerated(result.questions);
      toast.success(`${result.questions.length} question drafts added. Review all answers before publishing.${result.partial ? ' Some answers need checking.' : ''}`);
    } catch {
      toast.error('Could not draft questions. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={generate} className="space-y-3 border-b border-orbit-line pb-4">
      <div>
        <h4 className="flex items-center gap-2 text-sm font-semibold text-orbit-ink"><Sparkles className="h-4 w-4 text-orbit-pine" />Draft questions with AI</h4>
        <p className="mt-1 text-xs text-orbit-muted">Draft only. Check the wording and answer key before saving or publishing.</p>
      </div>
      <label className="ui-field block">
        <span className="ui-field__label">Chapter or topic</span>
        <textarea value={options.topic} onChange={(event) => setOptions((current) => ({ ...current, topic: event.target.value }))} maxLength={1500} rows={2} className="ui-input min-h-16 resize-y" placeholder={`Topics for ${subject || 'this subject'}`} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="ui-field"><span className="ui-field__label">Questions</span><input type="number" min={1} max={40} value={options.count} onChange={(event) => setOptions((current) => ({ ...current, count: Number(event.target.value) }))} className="ui-input" /></label>
        <label className="ui-field"><span className="ui-field__label">Format</span><select value={options.type} onChange={(event) => setOptions((current) => ({ ...current, type: event.target.value as DraftOptions['type'] }))} className="ui-input"><option value="mixed">Mixed</option><option value="mcq">Multiple choice</option><option value="true_false">True / false</option><option value="numerical">Numerical</option><option value="theoretical">Written</option></select></label>
        <label className="ui-field"><span className="ui-field__label">Difficulty</span><select value={options.difficulty} onChange={(event) => setOptions((current) => ({ ...current, difficulty: event.target.value as DraftOptions['difficulty'] }))} className="ui-input"><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
      </div>
      <button type="submit" disabled={loading || !title.trim() || !subject.trim()} className="ui-btn ui-btn--secondary ui-btn--sm">
        <Sparkles className="h-4 w-4" />{loading ? 'Drafting…' : 'Add question drafts'}
      </button>
    </form>
  );
}
