import { RotateCcw } from 'lucide-react';
import { generateKey, generatePin } from '../utils/exam-creator.utils';
import { supabase } from '@/shared/services/supabase-client';
import { toast } from 'sonner';
import { ExamRow } from '../types/exam-creator.types';

interface RegenKeyModalProps {
  exam: ExamRow;
  onSuccess: () => void;
  onClose: () => void;
}

export function RegenKeyModal({ exam, onSuccess, onClose }: RegenKeyModalProps) {
  const handleRegen = async () => {
    const key = generateKey();
    const pin = generatePin();
    const { error } = await supabase.from('exams').update({ exam_key: key, exam_pin: pin }).eq('id', exam.id);
    if (error) {
      toast.error('Failed to regenerate key');
      return;
    }
    toast.success(`New Key: ${key} · PIN: ${pin}`);
    onSuccess();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="ui-card--dialog w-full max-w-sm p-6">
        <div className="mb-4 flex items-start gap-3">
          <RotateCcw className="mt-1 h-5 w-5 shrink-0 text-orbit-saf-ink" aria-hidden="true" />
          <div>
            <h3 className="font-display text-lg font-semibold text-orbit-ink">Regenerate key and PIN?</h3>
            <p className="text-xs text-orbit-muted">The old credentials will stop working.</p>
          </div>
        </div>
        <p className="mb-6 text-sm text-orbit-muted">Students who had the old key will need the new one. This cannot be undone.</p>
        <div className="flex gap-2">
          <button onClick={onClose}
            className="ui-btn ui-btn--secondary flex-1">Cancel</button>
          <button onClick={handleRegen} className="ui-btn ui-btn--primary flex-1">
            Regenerate
          </button>
        </div>
      </div>
    </div>
  );
}
