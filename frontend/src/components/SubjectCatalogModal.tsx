import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Loader2, Search, X } from 'lucide-react';
import { apiClient } from '../api/client';
import type { CatalogSubjectItem } from '../types';

interface SubjectCatalogModalProps {
  open: boolean;
  onClose: () => void;
  onEnrolled: (subjectId: string) => void;
}

export const SubjectCatalogModal: React.FC<SubjectCatalogModalProps> = ({
  open,
  onClose,
  onEnrolled,
}) => {
  const [items, setItems] = useState<CatalogSubjectItem[]>([]);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getCatalogSubjects(search || undefined, level || undefined);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadCatalog();
    }
  }, [open, level]);

  if (!open) return null;

  const handleEnroll = async (subjectId: string) => {
    setEnrollingId(subjectId);
    setError(null);
    try {
      await apiClient.enrollInSubject(subjectId);
      setItems((prev) =>
        prev.map((it) => (it.id === subjectId ? { ...it, already_enrolled: true } : it))
      );
      onEnrolled(subjectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enroll.');
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[#E7ECF2] bg-white p-6 shadow-xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3FF] text-[#3B82F6]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#182230]">Subject Catalog</h2>
              <p className="text-xs text-[#64748B]">Browse public courses and enroll to add them to your workspace</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100"
            aria-label="Close catalog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5 mb-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadCatalog()}
              placeholder="Search subjects..."
              className="w-full rounded-xl border border-[#E7ECF2] pl-9 pr-3 py-2 text-sm text-[#182230] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-xl border border-[#E7ECF2] px-3 py-2 text-sm text-[#182230]"
          >
            <option value="">All Levels</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <button
            onClick={loadCatalog}
            className="rounded-xl bg-[#243B53] px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Search
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-[#64748B] gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading catalog...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E7ECF2] py-12 text-center text-sm text-[#64748B]">
              No matching subjects found in the catalog. Try generating your own with AI!
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-[#E7ECF2] bg-[#F7F9FC] p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-[#182230]">{item.name}</h3>
                    <span className="rounded-full bg-white border border-[#E7ECF2] px-2 py-0.5 text-[11px] font-medium text-[#64748B] capitalize">
                      {item.level}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {item.description || 'Structured curriculum with study guides and adaptive practice.'}
                  </p>
                  <p className="text-xs font-medium text-[#243B53]">
                    {item.topic_count} topics · {item.concept_count} concepts
                  </p>
                </div>
                <button
                  onClick={() => handleEnroll(item.id)}
                  disabled={item.already_enrolled || enrollingId === item.id}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    item.already_enrolled
                      ? 'bg-[#E9F8F0] text-[#16A36A] cursor-default'
                      : 'bg-[#3B82F6] text-white hover:bg-blue-600'
                  }`}
                >
                  {enrollingId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : item.already_enrolled ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : null}
                  {item.already_enrolled ? 'Enrolled' : 'Enroll'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
