'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  /** "danger" renders a red confirm button, "warning" renders orange */
  variant?: 'danger' | 'warning';
}

/**
 * ConfirmModal
 *
 * Generic destructive-action confirmation dialog.
 * Replaces all `window.confirm()` calls in the codebase.
 */
export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
  variant = 'danger',
}: ConfirmModalProps) {
  const confirmColor = variant === 'danger' ? 'ui-btn--danger' : 'ui-btn--primary';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} width="max-w-md" hideClose>
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-orbit-clay-bg">
          <AlertTriangle className="h-6 w-6 text-orbit-clay-ink" />
        </div>
        <p className="text-sm leading-relaxed text-orbit-muted">{message}</p>
        <div className="flex w-full gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="ui-btn ui-btn--secondary min-h-[42px] flex-1"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`ui-btn min-h-[42px] flex-1 ${confirmColor}`}
          >
            {loading ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
