import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3 text-sm rounded-2xl gap-2',
};

export const PrimaryButton: React.FC<ButtonProps> = ({
  children,
  loading = false,
  leftIcon,
  rightIcon,
  size = 'md',
  className = '',
  disabled,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center font-semibold bg-[#3B82F6] hover:bg-[#2563EB] active:scale-[0.985] text-white shadow-[0_2px_10px_rgba(59,130,246,0.24)] hover:shadow-[0_4px_16px_rgba(59,130,246,0.3)] disabled:opacity-50 disabled:pointer-events-none ${sizeClasses[size]} ${className}`}
    {...rest}
  >
    {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
    <span>{children}</span>
    {!loading && rightIcon}
  </button>
);

export const SecondaryButton: React.FC<ButtonProps> = ({
  children,
  loading = false,
  leftIcon,
  rightIcon,
  size = 'md',
  className = '',
  disabled,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center font-medium bg-[var(--pn-surface)] hover:bg-[var(--pn-surface-subtle)] active:scale-[0.985] text-[var(--pn-navy)] dark:text-[var(--pn-text)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-sm)] disabled:opacity-50 disabled:pointer-events-none ${sizeClasses[size]} ${className}`}
    {...rest}
  >
    {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
    <span>{children}</span>
    {!loading && rightIcon}
  </button>
);

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'ghost' | 'surface';
}

export const IconButton: React.FC<IconButtonProps> = ({
  children,
  label,
  variant = 'surface',
  className = '',
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    className={`inline-flex items-center justify-center w-9 h-9 rounded-xl active:scale-95 ${
      variant === 'surface'
        ? 'bg-[var(--pn-surface)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)] shadow-[var(--pn-shadow-sm)]'
        : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);
