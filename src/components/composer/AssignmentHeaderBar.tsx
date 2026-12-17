import { Calendar, FileEdit, User, BookOpen } from 'lucide-react';
import type { AssignmentHeader } from '../../types/page-settings';

interface AssignmentHeaderBarProps {
  header: AssignmentHeader;
  onChange: (patch: Partial<AssignmentHeader>) => void;
}

export function AssignmentHeaderBar({ header, onChange }: AssignmentHeaderBarProps) {
  return (
    <section className="mb-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileEdit className="h-4 w-4 text-[var(--accent-pen)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--ink-primary)]">
            Page 1 Assignment Header
          </span>
          <span className="text-[11px] text-[var(--ink-muted)]">
            (written in handwriting at top of first ruled sheet)
          </span>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={header.enabled}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="h-3.5 w-3.5 rounded accent-[var(--accent-pen)]"
          />
          Include header
        </label>
      </div>

      {header.enabled && (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
              <FileEdit className="h-3 w-3" aria-hidden="true" />
              Assignment Title
            </span>
            <input
              type="text"
              value={header.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="e.g. Calculus Assignment 2"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-pen)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
              <User className="h-3 w-3" aria-hidden="true" />
              Your Name (optional)
            </span>
            <input
              type="text"
              value={header.studentName}
              onChange={(e) => onChange({ studentName: e.target.value })}
              placeholder="Student name / Roll no."
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-pen)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
              <BookOpen className="h-3 w-3" aria-hidden="true" />
              Subject
            </span>
            <input
              type="text"
              value={header.subject}
              onChange={(e) => onChange({ subject: e.target.value })}
              placeholder="e.g. Mathematics"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-pen)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              Date
            </span>
            <input
              type="text"
              value={header.date}
              onChange={(e) => onChange({ date: e.target.value })}
              placeholder="DD MMM YYYY"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-pen)] focus:bg-[var(--bg-surface)] focus:outline-none"
            />
          </label>
        </div>
      )}
    </section>
  );
}
