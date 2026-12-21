import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { supabase } from '@/shared/services/supabase-client';
import { ExamRow } from '../types/exam-creator.types';

interface ExamPreviewModalProps {
  exam: ExamRow;
  onClose: () => void;
}

interface PreviewQuestion {
  id: string;
  question_text: string;
  question_image?: string | null;
  question_type: string;
  options: string[] | null;
  option_images?: (string | null)[] | null;
  positive_marks?: number;
  marks: number;
  negative_marks?: number;
}

export function ExamPreviewModal({ exam, onClose }: ExamPreviewModalProps) {
  const [questions, setQuestions] = useState<PreviewQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('questions').select('*').eq('exam_id', exam.id).order('order_index').then(({ data }) => {
      setQuestions(data ?? []);
      setLoading(false);
    });
  }, [exam.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-2xl max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="exam-preview-title">
        <div className="sticky top-0 flex items-center justify-between border-b border-orbit-line bg-orbit-surface px-6 py-4">
          <div>
            <h2 id="exam-preview-title" className="font-display text-lg font-semibold text-orbit-ink">{exam.title}</h2>
            <p className="mt-0.5 text-xs text-orbit-muted">Student preview · {exam.duration_minutes} min · {exam.total_marks} marks</p>
          </div>
          <button onClick={onClose} aria-label="Close exam preview" className="grid h-9 w-9 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-orbit-pine border-t-transparent" role="status" aria-label="Loading questions" />
          </div>
        ) : (
          <div className="space-y-5 px-6 py-5">
            {questions.length === 0 && <p className="py-8 text-center text-orbit-muted">No questions added yet.</p>}
            {questions.map((q, i) => (
              <article key={q.id} className="border-b border-orbit-line pb-5 last:border-b-0 last:pb-0">
                <div className="mb-3 flex items-start gap-3">
                  <span className="shrink-0 font-mono text-xs font-semibold text-orbit-pine">{String(i + 1).padStart(2, '0')}</span>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-orbit-ink">{q.question_text}</p>
                    {q.question_image && <img src={q.question_image} alt="" className="mt-2 max-h-48 rounded-lg object-contain" />}
                  </div>
                  <div className="shrink-0 text-right text-xs text-orbit-muted">
                    <span className="font-semibold text-orbit-sage-ink">+{q.positive_marks ?? q.marks}</span>
                    {(q.negative_marks ?? 0) > 0 && <span className="text-red-500 font-semibold ml-1">−{q.negative_marks}</span>}
                  </div>
                </div>
                {q.question_type === 'mcq' && q.options && (
                  <div className="mt-3 divide-y divide-orbit-line">
                    {q.options.map((opt, j) => {
                      const imgUrl = q.option_images?.[j];
                      return (
                        <div key={j} className="flex items-center gap-3 py-2.5">
                          <div className="h-4 w-4 shrink-0 rounded-full border border-orbit-muted" />
                          {imgUrl
                            ? <img src={imgUrl} alt={`opt ${j + 1}`} className="h-14 rounded object-contain" />
                            : <span className="text-sm text-orbit-ink">{opt || <span className="italic text-orbit-muted">Empty option</span>}</span>
                          }
                        </div>
                      );
                    })}
                  </div>
                )}
                {q.question_type === 'true_false' && (
                  <div className="mt-3 flex gap-6">
                    {['True', 'False'].map((o) => (
                      <div key={o} className="flex items-center gap-2">
                        <div className="h-4 w-4 rounded-full border border-orbit-muted" />
                        <span className="text-sm text-orbit-ink">{o}</span>
                      </div>
                    ))}
                  </div>
                )}
                {(q.question_type === 'numerical' || q.question_type === 'theoretical') && (
                  <div className="mt-3 border-b border-orbit-line py-3 text-sm italic text-orbit-muted">
                    {q.question_type === 'numerical' ? 'Student enters a number here…' : 'Student writes their answer here…'}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
