import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { CharacterDefinition, StoredGlyph } from '../../types/handwriting';
import { DRAWING_GUIDES } from '../../data/character-catalog';
import { getGuideStrokes } from '../../data/default-strokes';
import { renderNormalizedStrokes } from '../../engine/stroke-utils';

interface GlyphCardProps {
  definition: CharacterDefinition;
  stored?: StoredGlyph;
  isNeededInAssignment?: boolean;
  onOpen: (charKey: string) => void;
}

export function GlyphCard({ definition, stored, isNeededInAssignment, onOpen }: GlyphCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const completedVersions = ([1, 2, 3, 4] as const).map((v) =>
    Boolean(stored?.variants[v] && stored.variants[v]!.strokes.length > 0)
  );
  const completedCount = completedVersions.filter(Boolean).length;
  const firstDrawnVariant = ([1, 2, 3, 4] as const)
    .map((v) => stored?.variants[v])
    .find((v) => v && v.strokes.length > 0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 2;
    const size = 84;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    // subtle ruled baseline inside card preview
    ctx.strokeStyle = 'rgba(116, 152, 198, 0.28)';
    ctx.lineWidth = 1;
    const baseLineY = DRAWING_GUIDES.baselineY * size;
    ctx.beginPath();
    ctx.moveTo(6, baseLineY);
    ctx.lineTo(size - 6, baseLineY);
    ctx.stroke();

    if (firstDrawnVariant && firstDrawnVariant.strokes.length > 0) {
      renderNormalizedStrokes(ctx, firstDrawnVariant.strokes, {
        color: '#193C94',
        baseLineWidth: 2.3,
        originX: 0,
        originY: 0,
        boxWidth: size,
        boxHeight: size,
        alpha: 0.95,
      });
    } else {
      // faint stroke silhouette so the card looks inviting and shows symbol proportions
      const guide = getGuideStrokes(definition.key);
      if (guide.length > 0) {
        renderNormalizedStrokes(ctx, guide, {
          color: '#A8A29E',
          baseLineWidth: 1.8,
          originX: 0,
          originY: 0,
          boxWidth: size,
          boxHeight: size,
          alpha: 0.36,
        });
      }
    }

    ctx.restore();
  }, [definition.key, firstDrawnVariant]);

  const isComplete = completedCount === 4;
  const isPartial = completedCount > 0 && completedCount < 4;

  return (
    <button
      type="button"
      onClick={() => onOpen(definition.key)}
      aria-label={`Draw ${definition.name} (${completedCount} of 4 versions completed)`}
      className={`group relative flex flex-col rounded-xl border bg-[var(--bg-surface)] p-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${
        isComplete
          ? 'border-emerald-300/90 hover:border-emerald-500'
          : isPartial
            ? 'border-amber-300/90 hover:border-amber-500'
            : isNeededInAssignment
              ? 'border-[var(--accent-pen)]/45 hover:border-[var(--accent-pen)]'
              : 'border-[var(--border-hairline)] hover:border-[var(--accent-pen)]'
      }`}
    >
      {/* top label bar */}
      <div className="flex items-start justify-between gap-1">
        <div className="flex items-baseline gap-1.5">
          <span className="font-editorial text-lg leading-none font-semibold text-[var(--ink-primary)]">
            {definition.display}
          </span>
          <span className="max-w-[78px] truncate text-[11px] font-medium text-[var(--ink-muted)]">
            {definition.category === 'lowercase' ||
            definition.category === 'uppercase' ||
            definition.category === 'numbers'
              ? definition.key
              : definition.name}
          </span>
        </div>

        {isComplete ? (
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-done-soft)] text-[var(--accent-done)]"
            title="All 4 versions saved"
          >
            <Check className="h-3 w-3 stroke-[2.6]" aria-hidden="true" />
          </span>
        ) : isNeededInAssignment ? (
          <span
            className="rounded bg-[var(--accent-pen-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-pen)]"
            title="Used in your current pasted assignment"
          >
            Used
          </span>
        ) : null}
      </div>

      {/* live drawn handwriting thumbnail */}
      <div className="my-1.5 flex items-center justify-center rounded-lg bg-[#FCFBF8] py-1 ring-1 ring-inset ring-[var(--border-hairline)]/70">
        <canvas ref={canvasRef} className="h-[84px] w-[84px]" />
      </div>

      {/* 4-version progress dots */}
      <div className="mt-auto flex items-center justify-between pt-0.5">
        <div className="flex items-center gap-1" aria-hidden="true">
          {completedVersions.map((done, idx) => (
            <span
              key={idx}
              className={`h-2 w-2 rounded-full transition-colors ${
                done
                  ? isComplete
                    ? 'bg-[var(--accent-done)]'
                    : 'bg-[var(--accent-pen)]'
                  : 'bg-[var(--border-strong)]'
              }`}
            />
          ))}
        </div>
        <span
          className={`text-[11px] font-semibold ${
            isComplete
              ? 'text-[var(--accent-done)]'
              : isPartial
                ? 'text-[var(--accent-partial)]'
                : 'text-[var(--ink-muted)] group-hover:text-[var(--accent-pen)]'
          }`}
        >
          {completedCount}/4
        </span>
      </div>
    </button>
  );
}
