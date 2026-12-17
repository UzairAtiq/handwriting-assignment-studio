import { useMemo } from 'react';
import katex from 'katex';
import { AlertTriangle, CheckCircle2, PenTool } from 'lucide-react';
import type { ParsedAssignment, InlineSegment } from '../../types/math-ast';
import type { StoredGlyph } from '../../types/handwriting';
import { CHARACTER_BY_KEY } from '../../data/character-catalog';
import { countCompletedVariants } from '../../hooks/use-handwriting-store';

interface MathUnderstandingViewProps {
  parsed: ParsedAssignment;
  glyphs: Record<string, StoredGlyph>;
  onDrawSymbol: (charKey: string) => void;
}

function renderKatexHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${latex.replace(/</g, '&lt;')}</code>`;
  }
}

function InlineSegmentsView({ segments }: { segments: InlineSegment[] }) {
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          if (seg.bold) {
            return (
              <strong key={idx} className="font-semibold text-[var(--ink-primary)]">
                {seg.text}
              </strong>
            );
          }
          return <span key={idx}>{seg.text}</span>;
        }
        return (
          <span
            key={idx}
            className="mx-0.5 inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: renderKatexHtml(seg.rawLatex, false) }}
          />
        );
      })}
    </>
  );
}

export function MathUnderstandingView({
  parsed,
  glyphs,
  onDrawSymbol,
}: MathUnderstandingViewProps) {
  const symbolCoverage = useMemo(() => {
    const knownKeys = parsed.usedCharKeys.filter((k) => Boolean(CHARACTER_BY_KEY[k]));
    const drawn = knownKeys.filter((k) => countCompletedVariants(glyphs[k]) > 0);
    const missing = knownKeys.filter((k) => countCompletedVariants(glyphs[k]) === 0);
    return { total: knownKeys.length, drawn, missing };
  }, [parsed.usedCharKeys, glyphs]);

  if (parsed.blocks.length === 0) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-medium text-[var(--ink-secondary)]">
          Formatted math preview will appear here
        </p>
        <p className="mt-1 max-w-xs text-xs text-[var(--ink-muted)]">
          Paste any AI math solution (ChatGPT, Gemini, Claude, or raw LaTeX) on the left to see how
          ScriptSheet understands every formula.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* warnings if any */}
      {parsed.warnings.length > 0 && (
        <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-[var(--accent-partial-soft)] px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div>{parsed.warnings.join(' ')}</div>
        </div>
      )}

      {/* formatted mathematical understanding output */}
      <div className="math-understanding flex-1 overflow-y-auto px-5 py-4 text-[15px] leading-relaxed text-[var(--ink-primary)]">
        {parsed.blocks.map((block, idx) => {
          if (block.kind === 'blankLine') {
            return <div key={idx} className="h-2.5" />;
          }

          if (block.kind === 'heading') {
            const headingClasses =
              block.level === 1
                ? 'font-editorial mt-2 mb-2 text-xl font-semibold text-[var(--ink-primary)]'
                : block.level === 2
                  ? 'font-editorial mt-2 mb-1.5 text-lg font-semibold text-[var(--ink-primary)]'
                  : 'mt-2 mb-1.5 text-base font-semibold text-[var(--ink-primary)]';
            return (
              <div key={idx} className={headingClasses}>
                <InlineSegmentsView segments={block.segments} />
              </div>
            );
          }

          if (block.kind === 'displayMath') {
            return (
              <div
                key={idx}
                className="my-2.5 rounded-lg border border-[var(--border-hairline)] bg-[#FCFBF7] px-3 py-2"
                dangerouslySetInnerHTML={{ __html: renderKatexHtml(block.rawLatex, true) }}
              />
            );
          }

          return (
            <p key={idx} className="my-1.5 text-sm leading-7 text-[var(--ink-primary)]">
              {block.bulletPrefix && (
                <span className="mr-2 font-semibold text-[var(--accent-pen)]">{block.bulletPrefix}</span>
              )}
              <InlineSegmentsView segments={block.segments} />
            </p>
          );
        })}
      </div>

      {/* handwriting coverage strip for symbols detected in this pasted solution */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-desk)]/70 px-4 py-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-done)]" aria-hidden="true" />
            Your Handwriting Match: {symbolCoverage.drawn.length} / {symbolCoverage.total} symbols drawn
          </span>
          {symbolCoverage.missing.length > 0 && (
            <span className="text-[11px] text-[var(--ink-muted)]">
              Click any symbol below to draw it now (others use handwritten fallback)
            </span>
          )}
        </div>

        {symbolCoverage.missing.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {symbolCoverage.missing.slice(0, 26).map((charKey) => {
              const def = CHARACTER_BY_KEY[charKey];
              return (
                <button
                  key={charKey}
                  type="button"
                  onClick={() => onDrawSymbol(charKey)}
                  title={`Draw "${def?.name ?? charKey}" in your handwriting`}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-pen)]/30 bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-pen)] transition-colors hover:border-[var(--accent-pen)] hover:bg-[var(--accent-pen-soft)]"
                >
                  <PenTool className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>{def?.display ?? charKey}</span>
                </button>
              );
            })}
            {symbolCoverage.missing.length > 26 && (
              <span className="self-center px-1 text-[11px] text-[var(--ink-muted)]">
                +{symbolCoverage.missing.length - 26} more
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
