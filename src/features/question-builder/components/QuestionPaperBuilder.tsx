'use client';
import { useState, useRef } from 'react';
import {
  Plus, Trash2, ChevronDown, Check, Copy, Heading2,
  AlignLeft, List, Image as ImageIcon, X,
} from 'lucide-react';
import type {
  QuestionType, DraftOption, SectionItem, QuestionItem, PaperItem,
} from '../types/paper-builder.types';
import { uid, blankQuestion, blankSection, questionsToPaperItems, getQuestionsFromItems } from '../utils/paper-builder.utils';

export type { QuestionType, DraftOption, SectionItem, QuestionItem, PaperItem };
export { uid, blankQuestion, blankSection, questionsToPaperItems, getQuestionsFromItems };

interface Props {
  items: PaperItem[];
  onChange: (items: PaperItem[]) => void;
  onUploadImage: (file: File) => Promise<string | null>;
  uploading?: boolean;
}

const TYPE_META: Record<QuestionType, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  mcq:         { label: 'Multiple Choice', icon: List },
  true_false:  { label: 'True / False',    icon: Check },
  numerical:   { label: 'Numerical',       icon: AlignLeft },
  theoretical: { label: 'Theoretical',     icon: AlignLeft },
};

const ALL_TYPES = Object.keys(TYPE_META) as QuestionType[];

function TypeDropdown({ value, onChange }: { value: QuestionType; onChange: (t: QuestionType) => void }) {
  const [open, setOpen] = useState(false);
  const Meta = TYPE_META[value];
  const Icon = Meta.icon;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="ui-btn ui-btn--secondary min-w-[170px] justify-between">
        <span className="flex items-center gap-2"><Icon className="h-4 w-4 text-orbit-muted" />{Meta.label}</span>
        <ChevronDown className={`h-4 w-4 text-orbit-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 min-w-[190px] rounded-lg border border-orbit-line bg-orbit-surface py-1 shadow-[var(--orbit-shadow-menu)]">
          {ALL_TYPES.map((t) => {
            const M = TYPE_META[t]; const Ic = M.icon;
            return (
              <button key={t} type="button" onClick={() => { onChange(t); setOpen(false); }}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors ${t === value ? 'bg-orbit-pine-bg font-medium text-orbit-pine' : 'text-orbit-ink hover:bg-orbit-bg'}`}>
                <Ic className="w-4 h-4 shrink-0" />{M.label}
                {t === value && <Check className="w-3.5 h-3.5 ml-auto" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function OptionRow({ index, opt, isCorrect, onTextChange, onToggleCorrect, onDelete, onImageUpload, onRemoveImage, canDelete, uploading }: {
  index: number; opt: DraftOption; isCorrect: boolean;
  onTextChange: (v: string) => void; onToggleCorrect: () => void; onDelete: () => void;
  onImageUpload: (f: File) => void; onRemoveImage: () => void; canDelete: boolean; uploading?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 group">
      <button type="button" onClick={onToggleCorrect}
        aria-label={`Mark option ${String.fromCharCode(65 + index)} as correct answer`}
        aria-pressed={isCorrect}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${isCorrect ? 'border-orbit-pine bg-orbit-pine' : 'border-orbit-line hover:border-orbit-pine'}`}>
        {isCorrect && <Check className="w-3 h-3 text-white" />}
      </button>
      {opt.imageUrl ? (
        <div className="flex-1 flex items-center gap-2">
          <img src={opt.imageUrl} alt={`option ${index + 1}`} className="h-14 rounded object-contain" />
          <button type="button" onClick={onRemoveImage} className="ui-link text-xs">Remove</button>
        </div>
      ) : (
        <input type="text" value={opt.text} onChange={(e) => onTextChange(e.target.value)}
          placeholder={`Option ${String.fromCharCode(65 + index)}`}
          className="min-w-0 flex-1 border-b border-orbit-line bg-transparent px-0 py-1 text-sm text-orbit-ink placeholder:text-orbit-muted/70 focus:border-orbit-pine focus-visible:outline focus-visible:outline-2 focus-visible:outline-orbit-pine" />
      )}
      <label aria-label="Upload option image" className="ui-icon-button shrink-0 cursor-pointer">
        <ImageIcon className="w-4 h-4" />
        <input type="file" accept="image/*" className="hidden" disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onImageUpload(f); e.target.value = ''; }} />
      </label>
      {canDelete && (
        <button type="button" onClick={onDelete} aria-label={`Remove option ${String.fromCharCode(65 + index)}`} className="ui-icon-button opacity-100 transition-[color,background-color,border-color,box-shadow,transform] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

function SectionCard({ s, onUpdate, onDelete }: { s: SectionItem; onUpdate: (p: Partial<SectionItem>) => void; onDelete: () => void }) {
  return (
    <section className="space-y-3 border-y border-orbit-line py-4 group">
      <div className="flex items-center gap-3">
        <Heading2 className="h-4 w-4 shrink-0 text-orbit-pine" />
        <input type="text" value={s.title} onChange={(e) => onUpdate({ title: e.target.value })}
          aria-label="Section title"
          className="min-w-0 flex-1 border-b border-orbit-line bg-transparent py-1 text-base font-semibold text-orbit-ink focus:border-orbit-pine focus-visible:outline focus-visible:outline-2 focus-visible:outline-orbit-pine"
          placeholder="Section Title (e.g. Part A)" />
        <button type="button" onClick={onDelete} aria-label="Remove section" className="ui-icon-button opacity-100 transition-[color,background-color,border-color,box-shadow,transform] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <div className="ml-7 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-orbit-muted">Pos (+)</label>
          <input type="number" min={0} step={0.5} value={s.positive_marks}
            onChange={(e) => onUpdate({ positive_marks: parseFloat(e.target.value) || 1 })}
            className="ui-input w-16 px-2 py-1 text-center text-sm" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-orbit-muted">Neg (−)</label>
          <input type="number" min={0} step={0.25} value={s.negative_marks}
            onChange={(e) => onUpdate({ negative_marks: parseFloat(e.target.value) || 0 })}
            className="ui-input w-16 px-2 py-1 text-center text-sm" />
        </div>
        <span className="text-xs text-orbit-muted">Default marks for questions in this section</span>
      </div>
    </section>
  );
}

function QuestionCard({ q, index, total, onUpdate, onDelete, onDuplicate, onUploadImage, uploading }: {
  q: QuestionItem; index: number; total: number;
  onUpdate: (p: Partial<QuestionItem>) => void;
  onDelete: () => void; onDuplicate: () => void;
  onUploadImage: (f: File) => Promise<string | null>; uploading?: boolean;
}) {
  const qImageRef = useRef<HTMLInputElement>(null);

  const handleTypeChange = (t: QuestionType) => {
    const patch: Partial<QuestionItem> = { question_type: t };
    patch.options = t === 'mcq' ? (q.options.length >= 2 ? q.options : [{ text: '', imageUrl: null }, { text: '', imageUrl: null }]) : [];
    if (t === 'true_false') patch.correct_answer = '';
    onUpdate(patch);
  };

  const updateOption = (i: number, val: Partial<DraftOption>) => {
    const opts = [...q.options]; opts[i] = { ...opts[i], ...val }; onUpdate({ options: opts });
  };

  return (
    <article className="group border-b border-orbit-line py-5 last:border-b-0">
      <div className="px-1">
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex items-start gap-2">
              <span className="mt-2.5 w-6 shrink-0 text-right font-mono text-xs font-semibold text-orbit-pine">{String(index + 1).padStart(2, '0')}</span>
              <div className="flex-1 space-y-2">
                {q.question_image && (
                  <div className="relative inline-block">
                    <img src={q.question_image} alt="Question attachment" className="h-24 rounded-md object-contain" />
                    <button type="button" onClick={() => onUpdate({ question_image: null })}
                      aria-label="Remove question image"
                      className="ui-icon-button absolute -right-2 -top-2 h-7 w-7 bg-orbit-surface text-orbit-clay-ink shadow-sm">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <textarea value={q.question_text} onChange={(e) => onUpdate({ question_text: e.target.value })}
                  placeholder="Question" rows={2}
                  className="w-full resize-none border-b border-orbit-line bg-transparent py-1 text-sm leading-relaxed text-orbit-ink placeholder:text-orbit-muted/70 focus:border-orbit-pine focus-visible:outline focus-visible:outline-2 focus-visible:outline-orbit-pine" />
                <button type="button" onClick={() => qImageRef.current?.click()} disabled={uploading}
                  className="ui-link inline-flex items-center gap-1 text-xs disabled:opacity-50">
                  <ImageIcon className="w-3.5 h-3.5" /> {q.question_image ? 'Change image' : 'Add image'}
                </button>
                <input ref={qImageRef} type="file" accept="image/*" className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) { const url = await onUploadImage(f); if (url) onUpdate({ question_image: url }); }
                    e.target.value = '';
                  }} />
              </div>
            </div>
            {q.question_type === 'mcq' && (
              <div className="ml-8 space-y-2">
                {q.options.map((opt, i) => (
                  <OptionRow key={i} index={i} opt={opt}
                    isCorrect={q.correct_answer === opt.text && !!(opt.text || opt.imageUrl)}
                    onTextChange={(v) => { const wasCorrect = q.correct_answer === opt.text; updateOption(i, { text: v }); if (wasCorrect) onUpdate({ correct_answer: v }); }}
                    onToggleCorrect={() => onUpdate({ correct_answer: opt.text || `__img_${i}__` })}
                    onDelete={() => { const opts = q.options.filter((_, j) => j !== i); onUpdate({ options: opts, correct_answer: q.correct_answer === opt.text ? '' : q.correct_answer }); }}
                    onImageUpload={async (f) => { const url = await onUploadImage(f); if (url) updateOption(i, { imageUrl: url, text: opt.text || `Option ${String.fromCharCode(65 + i)}` }); }}
                    onRemoveImage={() => updateOption(i, { imageUrl: null })}
                    canDelete={q.options.length > 2} uploading={uploading} />
                ))}
                <button type="button" onClick={() => onUpdate({ options: [...q.options, { text: '', imageUrl: null }] })}
                  className="ui-link ml-7 mt-1 inline-flex items-center gap-1 text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add option
                </button>
              </div>
            )}
            {q.question_type === 'true_false' && (
              <div className="ml-8 flex gap-4">
                {['True', 'False'].map((opt) => (
                  <label key={opt} className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="radio" name={`tf-${q.id}`} checked={q.correct_answer === opt}
                      onChange={() => onUpdate({ correct_answer: opt })} className="h-4 w-4 accent-[var(--orbit-primary)]" />
                    {opt}
                  </label>
                ))}
              </div>
            )}
            {q.question_type === 'numerical' && (
              <div className="ml-8">
                <input type="text" placeholder="Correct numerical answer" value={q.correct_answer}
                  onChange={(e) => onUpdate({ correct_answer: e.target.value })}
                  className="w-full border-b border-dashed border-orbit-line bg-transparent py-1 text-sm text-orbit-ink focus:border-orbit-pine focus-visible:outline focus-visible:outline-2 focus-visible:outline-orbit-pine" />
              </div>
            )}
            {q.question_type === 'theoretical' && (
              <div className="ml-8 border-l-2 border-orbit-sage pl-3 py-2 text-xs italic text-orbit-muted">
                Long answer · manually graded
              </div>
            )}
          </div>
          <div className="flex w-full shrink-0 flex-col gap-3 pt-0.5 lg:w-[190px]">
            <TypeDropdown value={q.question_type} onChange={handleTypeChange} />
            <div className="flex items-center gap-2">
              <label className="shrink-0 text-xs text-orbit-muted">Pos (+)</label>
              <input type="number" min={0} step={0.5} value={q.positive_marks}
                onChange={(e) => onUpdate({ positive_marks: parseFloat(e.target.value) || 1 })}
                className="ui-input w-full px-2 py-1.5 text-center text-sm" />
            </div>
            <div className="flex items-center gap-2">
              <label className="shrink-0 text-xs text-orbit-muted">Neg (−)</label>
              <input type="number" min={0} step={0.25} value={q.negative_marks}
                onChange={(e) => onUpdate({ negative_marks: parseFloat(e.target.value) || 0 })}
                className="ui-input w-full px-2 py-1.5 text-center text-sm" />
            </div>
            <select value={q.difficulty} onChange={(e) => onUpdate({ difficulty: e.target.value as QuestionItem['difficulty'] })}
              className="ui-input text-xs">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-orbit-muted">
              <input type="checkbox" checked={q.is_pyq} onChange={(e) => onUpdate({ is_pyq: e.target.checked })}
                className="h-3.5 w-3.5 accent-[var(--orbit-primary)]" />
              PYQ
            </label>
            <div className="flex items-center gap-1 border-t border-orbit-line pt-1">
              <button type="button" onClick={onDuplicate} title="Duplicate"
                className="ui-icon-button flex-1" aria-label="Duplicate question">
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={onDelete} title="Delete" disabled={total <= 1}
                className="ui-icon-button flex-1 text-orbit-clay-ink disabled:opacity-30" aria-label="Delete question">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function AddBar({ onAddQuestion, onAddSection }: { onAddQuestion: () => void; onAddSection: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-orbit-line pt-4">
      <button type="button" onClick={onAddQuestion}
        className="ui-btn ui-btn--secondary ui-btn--sm">
        <Plus className="w-4 h-4" /> Question
      </button>
      <button type="button" onClick={onAddSection}
        className="ui-btn ui-btn--secondary ui-btn--sm">
        <Heading2 className="w-4 h-4" /> Section
      </button>
    </div>
  );
}

export function QuestionPaperBuilder({ items, onChange, onUploadImage, uploading }: Props) {
  const lastTypeRef = useRef<QuestionType>('mcq');

  const getSection = (sectionId: string | null): SectionItem | null => {
    if (!sectionId) return null;
    const s = items.find((i) => i.id === sectionId && i.itemType === 'section');
    return s ? (s as SectionItem) : null;
  };

  const updateItem = (id: string, patch: Partial<PaperItem>) => {
    const next = items.map((item) => item.id !== id ? item : { ...item, ...patch } as PaperItem);
    if (patch && ('positive_marks' in patch || 'negative_marks' in patch)) {
      const sec = next.find((i) => i.id === id && i.itemType === 'section') as SectionItem | undefined;
      if (sec) {
        onChange(next.map((item) => {
          if (item.itemType === 'question' && (item as QuestionItem).sectionId === id) {
            return { ...item, positive_marks: sec.positive_marks, negative_marks: sec.negative_marks } as QuestionItem;
          }
          return item;
        }));
        return;
      }
    }
    if ('question_type' in patch) lastTypeRef.current = (patch as Partial<QuestionItem>).question_type!;
    onChange(next);
  };

  const deleteItem = (id: string) => onChange(items.filter((i) => i.id !== id));

  const duplicateQuestion = (q: QuestionItem) => {
    const copy: QuestionItem = { ...q, id: uid(), dbId: undefined };
    const idx = items.findIndex((i) => i.id === q.id);
    const next = [...items]; next.splice(idx + 1, 0, copy); onChange(next);
  };

  const addQuestion = () => {
    const sections = items.filter((i) => i.itemType === 'section') as SectionItem[];
    const lastSection = sections.length > 0 ? sections[sections.length - 1] : null;
    onChange([...items, blankQuestion(lastTypeRef.current, lastSection?.id ?? null, lastSection)]);
  };

  const addSection = () => onChange([...items, blankSection()]);

  const updateSection = (section: SectionItem, patch: Partial<SectionItem>) => {
    const updated = { ...section, ...patch };
    onChange(items.map((item) => {
      if (item.id === section.id) return updated;
      if (item.itemType === 'question' && (item as QuestionItem).sectionId === section.id) {
        return { ...item, positive_marks: patch.positive_marks ?? (item as QuestionItem).positive_marks, negative_marks: patch.negative_marks ?? (item as QuestionItem).negative_marks };
      }
      return item;
    }));
  };

  const questions = items.filter((i) => i.itemType === 'question') as QuestionItem[];

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        if (item.itemType === 'section') {
          const s = item as SectionItem;
          return <SectionCard key={s.id} s={s} onUpdate={(p) => updateSection(s, p)} onDelete={() => deleteItem(s.id)} />;
        }
        const q = item as QuestionItem;
        const qIndex = items.slice(0, idx).filter((i) => i.itemType === 'question').length;
        return (
          <QuestionCard key={q.id} q={q} index={qIndex} total={questions.length}
            onUpdate={(p) => updateItem(q.id, p)}
            onDelete={() => deleteItem(q.id)}
            onDuplicate={() => duplicateQuestion(q)}
            onUploadImage={onUploadImage} uploading={uploading} />
        );
      })}
      <AddBar onAddQuestion={addQuestion} onAddSection={addSection} />
      {questions.length > 0 && (
        <div className="pb-2 text-center text-xs text-orbit-muted">
          {questions.length} question{questions.length !== 1 ? 's' : ''} · {questions.reduce((s, q) => s + q.positive_marks, 0)} marks total
        </div>
      )}
    </div>
  );
}
