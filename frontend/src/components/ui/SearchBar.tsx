import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
  ariaLabel = 'Search',
}) => (
  <div className={`relative ${className}`}>
    <Search
      className="w-4 h-4 text-[var(--pn-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
      aria-hidden="true"
    />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className="w-full pl-10 pr-9 py-2.5 text-sm rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] shadow-[var(--pn-shadow-sm)] focus:outline-none focus:border-[#3B82F6]"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Clear search"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);
