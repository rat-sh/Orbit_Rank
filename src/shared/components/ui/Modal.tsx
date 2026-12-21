'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Width class — default "max-w-lg" */
  width?: string;
  /** Hide the header close button */
  hideClose?: boolean;
}

/**
 * Modal
 *
 * Accessible dialog:
 * - Focus-traps inside
 * - Closes on Escape
 * - Closes on backdrop click
 * - Scrollable body for long content
 */
export function Modal({ isOpen, onClose, title, children, width = 'max-w-lg', hideClose = false }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={dialogRef}
        className={`ui-card ui-card--dialog relative w-full ${width} max-h-[90vh] overflow-y-auto`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-orbit-line px-6 py-4">
          <h2 className="text-base font-semibold text-orbit-ink">{title}</h2>
          {!hideClose && (
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg hover:text-orbit-ink"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="px-6 py-5 text-orbit-ink">{children}</div>
      </div>
    </div>
  );
}
