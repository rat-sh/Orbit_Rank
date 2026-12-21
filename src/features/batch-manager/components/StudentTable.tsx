import { Fragment, useState } from 'react';
import Link from 'next/link';
import { CheckCircle, ChevronDown, ChevronUp, Save, Trash2, X } from 'lucide-react';
import { Batch, BatchStudent, TeacherStudentNote } from '../types/batch.types';

interface StudentTableProps {
  batches: Batch[];
  students: BatchStudent[];
  selectedBatch: string;
  onSelectBatch: (batchId: string) => void;
  onRemoveStudent: (studentId: string, batchId: string, studentName: string) => void;
  notes: TeacherStudentNote[];
  notesLoading: boolean;
  notesEnabled: boolean;
  busyNoteKey: string | null;
  onSaveNote: (studentId: string, batchId: string, note: string) => Promise<boolean>;
}

export function StudentTable({
  batches,
  students,
  selectedBatch,
  onSelectBatch,
  onRemoveStudent,
  notes,
  notesLoading,
  notesEnabled,
  busyNoteKey,
  onSaveNote,
}: StudentTableProps) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const filteredStudents = selectedBatch === 'all'
    ? students
    : students.filter((student) => student.batch_id === selectedBatch);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-orbit-line pb-3">
        <h3 className="text-sm font-semibold text-orbit-ink">Students ({filteredStudents.length})</h3>
        <select
          value={selectedBatch}
          onChange={(event) => onSelectBatch(event.target.value)}
          className="ui-input ml-auto w-auto"
          aria-label="Filter students by batch"
        >
          <option value="all">All Batches</option>
          {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-0">
          <thead className="border-b border-orbit-line bg-transparent">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted">Name</th>
              <th className="hidden px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted sm:table-cell">Batch</th>
              <th className="hidden px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted md:table-cell">Roll / contact</th>
              <th className="px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted">Joined</th>
              <th className="px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted">Status</th>
              {notesEnabled && <th className="px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted">Private note</th>}
              <th className="px-4 py-3 text-left text-xs font-medium tracking-wide text-orbit-muted">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-orbit-line">
            {filteredStudents.map((student) => {
              const batchName = batches.find((batch) => batch.id === student.batch_id)?.name ?? '—';
              const rowKey = `${student.batch_id}:${student.student_id}`;
              const savedNote = notes.find((item) => item.student_id === student.student_id && item.batch_id === student.batch_id)?.note ?? '';
              const isEditing = editingKey === rowKey;
              const isSaving = busyNoteKey === rowKey;

              return (
                <Fragment key={rowKey}>
                  <tr className="transition-colors hover:bg-orbit-bg">
                    <td className="px-4 py-3">
                      <Link href={`/teacher/students/${student.student_id}`} className="text-sm font-medium text-orbit-ink hover:text-orbit-pine hover:underline">{student.name}</Link>
                      <p className="text-xs text-orbit-muted sm:hidden">{batchName}</p>
                    </td>
                    <td className="hidden px-4 py-3 text-sm text-orbit-muted sm:table-cell">{batchName}</td>
                    <td className="hidden px-4 py-3 text-sm text-orbit-muted md:table-cell">
                      <span>{student.roll_number || 'No roll number'}</span>
                      {student.phone && <span className="block text-xs text-orbit-muted">{student.phone}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-orbit-muted">
                      {new Date(student.joined_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                    </td>
                    <td className="px-4 py-3"><CheckCircle className="h-5 w-5 text-orbit-sage-ink" aria-label="Enrolled" /></td>
                    {notesEnabled && (
                      <td className="px-4 py-3">
                        {notesLoading ? <span className="text-xs text-gray-400">Loading…</span> : (
                          <button
                            type="button"
                            aria-expanded={isEditing}
                            onClick={() => {
                              setEditingKey(isEditing ? null : rowKey);
                              setDraft(savedNote);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-orbit-pine hover:underline"
                          >
                            {savedNote ? 'Edit note' : 'Add note'}
                            {isEditing ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onRemoveStudent(student.student_id, student.batch_id, student.name)}
                        className="ui-icon-button text-orbit-clay-ink"
                        title="Remove student"
                        aria-label={`Remove ${student.name} from ${batchName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                  {notesEnabled && isEditing && (
                    <tr className="bg-orbit-bg">
                      <td colSpan={notesEnabled ? 7 : 6} className="px-4 py-3">
                        <label htmlFor={`teacher-note-${student.student_id}`} className="ui-field__label mb-1 block">
                          Private note for {student.name}
                        </label>
                        <textarea
                          id={`teacher-note-${student.student_id}`}
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          maxLength={4000}
                          rows={3}
                          placeholder="Add a note visible only to you…"
                          className="ui-input w-full"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-orbit-muted">Only you can read this note. {draft.length}/4000</p>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => setEditingKey(null)} className="ui-btn ui-btn--ghost ui-btn--sm">
                              <X className="h-3.5 w-3.5" /> Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isSaving || notesLoading}
                              onClick={async () => {
                                const saved = await onSaveNote(student.student_id, student.batch_id, draft);
                                if (saved) setEditingKey(null);
                              }}
                              className="ui-btn ui-btn--primary ui-btn--sm disabled:cursor-not-allowed"
                            >
                              <Save className="h-3.5 w-3.5" /> {isSaving ? 'Saving…' : 'Save note'}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {filteredStudents.length === 0 && (
          <div className="py-10 text-center text-sm text-orbit-muted">No students enrolled yet. Share the join code with your students.</div>
        )}
      </div>
    </div>
  );
}
