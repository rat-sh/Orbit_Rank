import { BookOpen, Clock, Calendar, Users, Key, Copy } from 'lucide-react';
import { ExamRow, ExamStatus } from '../types/exam-creator.types';
import { statusBadge } from '../utils/exam-creator.utils';
import { ExamActionMenu } from './ExamActionMenu';
import { supabase } from '@/shared/services/supabase-client';
import { generateKey, generatePin } from '../utils/exam-creator.utils';
import { toast } from 'sonner';

interface ExamCardProps {
  exam: ExamRow;
  onEdit: () => void;
  onSettings: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onRegenKey: () => void;
  onViewResults: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onRefresh: () => void;
}

export function ExamCard({
  exam,
  onEdit,
  onSettings,
  onPreview,
  onDuplicate,
  onRegenKey,
  onViewResults,
  onArchive,
  onDelete,
  onRefresh,
}: ExamCardProps) {
  const badge = statusBadge(exam.status as ExamStatus);
  const batchNames = (() => {
    if (exam.batches) return exam.batches.name;
    return `${exam.batch_ids?.length ?? 1} batch${(exam.batch_ids?.length ?? 1) !== 1 ? 'es' : ''}`;
  })();

  const handleGenerateKeyInline = async () => {
    const { data: qs } = await supabase.from('questions').select('positive_marks, marks').eq('exam_id', exam.id);
    const totalMarks = (qs ?? []).reduce((s: number, q: { positive_marks?: number; marks?: number }) => s + (q.positive_marks ?? q.marks ?? 1), 0);
    const key = generateKey();
    const pin = generatePin();
    const { error } = await supabase.from('exams').update({
      exam_key: key,
      exam_pin: pin,
      status: 'scheduled',
      is_published: true,
      total_marks: totalMarks,
    }).eq('id', exam.id);

    if (error) {
      toast.error('Failed: ' + error.message);
      return;
    }
    toast.success(`Key generated: ${key} · PIN: ${pin}`);
    onRefresh();
  };

  return (
    <article className="border-b border-orbit-line py-5 last:border-b-0">
      <div className="px-1">
        <div className="flex items-start gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-semibold tracking-tight text-orbit-ink">{exam.title}</h3>
              <span className={`ui-pill ${badge.className}`}>{badge.label}</span>
              {exam.is_instant && (
                <span className="ui-pill ui-pill--sage">Instant</span>
              )}
              {exam.allow_pyq && (
                <span className="ui-pill ui-pill--saf">PYQ</span>
              )}
              {exam.hasAttempts && (
                <span className="ui-pill ui-pill--pine inline-flex items-center gap-1">
                  <Users className="h-3 w-3" /> Attempts
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-orbit-muted">
              <span className="flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" />{exam.subject}</span>
              <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{exam.duration_minutes} mins</span>
              {exam.scheduled_at && (
                <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />{new Date(exam.scheduled_at).toLocaleString()}</span>
              )}
              <span className="font-medium text-orbit-ink">{exam.questionCount} questions · {exam.total_marks} marks</span>
              <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" />{batchNames}</span>
            </div>
          </div>
          <ExamActionMenu
            exam={exam}
            hasAttempts={exam.hasAttempts ?? false}
            onEdit={onEdit}
            onSettings={onSettings}
            onPreview={onPreview}
            onDuplicate={onDuplicate}
            onRegenKey={onRegenKey}
            onViewResults={onViewResults}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </div>
      </div>

      {exam.exam_key ? (
        <div className="mt-4 grid gap-x-6 gap-y-2 border-t border-orbit-line px-1 pt-3 sm:grid-cols-2">
          {[
            { label: 'Exam Key', value: exam.exam_key, icon: Key },
            { label: 'PIN', value: exam.exam_pin ?? '—', icon: Key },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-3 py-1">
              <Icon className="h-3.5 w-3.5 shrink-0 text-orbit-muted" />
              <span className="w-20 shrink-0 text-xs text-orbit-muted">{label}:</span>
              <span className="flex-1 truncate font-mono text-sm font-semibold text-orbit-pine">{value}</span>
              <button
                onClick={() => { navigator.clipboard.writeText(value); toast.success(`${label} copied!`); }}
                className="grid h-8 w-8 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg hover:text-orbit-ink"
                title={`Copy ${label}`}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 border-t border-orbit-line px-1 pt-3">
          <button
            onClick={handleGenerateKeyInline}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 py-1 text-sm font-medium text-orbit-pine transition-colors hover:bg-orbit-pine-bg"
          >
            <Key className="w-4 h-4" /> Generate Key & PIN
          </button>
        </div>
      )}
    </article>
  );
}
