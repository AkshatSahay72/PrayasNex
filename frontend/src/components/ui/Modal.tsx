import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { PrimaryButton, SecondaryButton } from './Buttons';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#182230]/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[85vh] flex flex-col rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] p-6 space-y-5 animate-fade-up`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[var(--pn-border)] shrink-0">
          <div>
            <h3 className="text-lg font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">{title}</h3>
            {subtitle && (
              <p className="text-xs text-[var(--pn-text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto pr-1 space-y-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

interface ConfirmationDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
    <div className="flex items-start gap-3">
      <div className="w-10 h-10 rounded-xl bg-[var(--pn-peach)] text-[#C27803] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
        <HelpCircle className="w-5 h-5" />
      </div>
      <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">{description}</p>
    </div>
    <div className="flex items-center justify-end gap-2.5 pt-2">
      <SecondaryButton size="sm" onClick={onCancel} disabled={loading}>
        {cancelLabel}
      </SecondaryButton>
      <PrimaryButton size="sm" onClick={onConfirm} loading={loading}>
        {confirmLabel}
      </PrimaryButton>
    </div>
  </Modal>
);
