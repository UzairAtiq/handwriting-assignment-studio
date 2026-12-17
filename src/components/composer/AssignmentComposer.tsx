import { ArrowRight, ClipboardPaste, Eraser, Sparkles } from 'lucide-react';
import type { ParsedAssignment } from '../../types/math-ast';
import type { StoredGlyph } from '../../types/handwriting';
import type { AssignmentHeader } from '../../types/page-settings';
import { SAMPLE_ASSIGNMENTS } from '../../data/sample-assignments';
import { MathUnderstandingView } from './MathUnderstandingView';

interface AssignmentComposerProps {
  assignmentText: string;
  parsed: ParsedAssignment;
  header: AssignmentHeader;
  glyphs: Record<string, StoredGlyph>;
  onChangeText: (text: string) => void;
  onChangeHeader: (patch: Partial<AssignmentHeader>) => void;
  onDrawSymbol: (charKey: string) => void;
  onGoToSheet: () => void;
}

export function AssignmentComposer({
  assignmentText,
  parsed,
  header,
  glyphs,
  onChangeText,
  onChangeHeader,
  onDrawSymbol,
  onGoToSheet,
}: AssignmentComposerProps) {
  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) onChangeText(clip);
    } catch {
      // clipboard permission may be denied; user can paste directly with Cmd/Ctrl+V
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* page heading + main CTA */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[28px]">
            Paste AI Math Solution & Verify Formatting
          </h1>
          <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
            Copy raw math output straight from ChatGPT, Gemini, or Claude on the left — check the formatted
            mathematical understanding live on the right.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToSheet}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-pen)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-pen-hover)]"
        >
          Generate Handwritten Ruled Sheet
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* sample presets strip */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-pen)]" aria-hidden="true" />
          Try a sample AI solution:
        </span>
        {SAMPLE_ASSIGNMENTS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => {
              onChangeText(sample.content);
              onChangeHeader({ title: sample.title, subject: sample.subject });
            }}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-pen)] hover:text-[var(--accent-pen)]"
          >
            {sample.title}
          </button>
        ))}
      </div>

      {/* split pane: Left = Raw AI Math / LaTeX Paste, Right = Live Formatted Understanding */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* LEFT PANE */}
        <section className="flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-4 py-2.5">
            <div>
              <h2 className="text-xs font-bold tracking-wide text-[var(--ink-primary)] uppercase">
                1. Raw AI Output / LaTeX Input
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Supports <span className="font-code">\[...\]</span>,{' '}
                <span className="font-code">\(...\)</span>, <span className="font-code">$$...$$</span>,{' '}
                <span className="font-code">$...$</span>, Markdown & Unicode math
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                Paste
              </button>
              <button
                type="button"
                onClick={() => onChangeText('')}
                disabled={!assignmentText}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:text-red-700 disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          </div>

          <textarea
            value={assignmentText}
            onChange={(e) => onChangeText(e.target.value)}
            spellCheck={false}
            aria-label="Paste AI math solution or LaTeX here"
            placeholder="Paste your copied ChatGPT, Gemini, or Claude math solution here...&#10;&#10;Example:&#10;\[ I = \int_{0}^{\pi} \sin(\theta)\, d\theta = 2 \]"
            className="font-code flex-1 resize-none border-0 bg-transparent p-4 text-[13px] leading-6 text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
        </section>

        {/* RIGHT PANE */}
        <section className="flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-4 py-2.5">
            <div>
              <h2 className="text-xs font-bold tracking-wide text-[var(--ink-primary)] uppercase">
                2. Understood & Formatted Solution
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Exact mathematical structure ScriptSheet will handwrite on ruled paper
              </p>
            </div>
            <span className="rounded-full bg-[var(--accent-done-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-done)]">
              Live Sync
            </span>
          </div>

          <MathUnderstandingView
            parsed={parsed}
            glyphs={glyphs}
            onDrawSymbol={onDrawSymbol}
          />
        </section>
      </div>
    </div>
  );
}
