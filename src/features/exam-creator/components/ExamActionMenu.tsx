import { useState, useRef } from 'react';
import { Edit2, Settings, Eye, Copy, Key, BookOpen, Archive, Trash2, MoreVertical } from 'lucide-react';
import { ExamRow } from '../types/exam-creator.types';
import { useClickOutside } from '@/shared/hooks/useClickOutside';

interface ExamActionMenuProps {
  exam: ExamRow;
  hasAttempts: boolean;
  onEdit: () => void;
  onSettings: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onRegenKey: () => void;
  onViewResults: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function ExamActionMenu({
  exam,
  onEdit,
  onSettings,
  onPreview,
  onDuplicate,
  onRegenKey,
  onViewResults,
  onArchive,
  onDelete,
}: ExamActionMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => setOpen(false));

  const actions = [
    { icon: Edit2, label: 'Edit', onClick: onEdit },
    { icon: Settings, label: 'Update Settings', onClick: onSettings },
    { icon: Eye, label: 'Preview', onClick: onPreview },
    { icon: Copy, label: 'Duplicate', onClick: onDuplicate },
    { icon: Key, label: exam.exam_key ? 'Regenerate Key & PIN' : 'Generate Key & PIN', onClick: onRegenKey },
    { icon: BookOpen, label: 'View Results', onClick: onViewResults },
    { icon: Archive, label: exam.status === 'archived' ? 'Unarchive' : 'Archive', onClick: onArchive },
    { icon: Trash2, label: 'Delete', onClick: onDelete, danger: true },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="ui-icon-button border-transparent bg-transparent text-orbit-muted"
        title="More actions"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="ui-menu right-0 top-9 text-sm">
          {actions.map(({ icon: Icon, label, onClick, danger }) => (
            <button
              type="button"
              key={label}
              onClick={() => { setOpen(false); onClick(); }}
              className={`ui-menu__item ${danger ? 'ui-menu__item--danger' : ''}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
