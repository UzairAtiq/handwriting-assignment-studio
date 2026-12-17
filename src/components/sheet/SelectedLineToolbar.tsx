import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  Move,
  RotateCcw,
  X,
} from 'lucide-react';
import type { LineOverride } from '../../types/page-settings';

interface SelectedLineToolbarProps {
  lineId: string;
  override: LineOverride;
  defaultCentered: boolean;
  defaultBold: boolean;
  defaultDarkInk: boolean;
  onUpdate: (patch: Partial<LineOverride>) => void;
  onResetLine: () => void;
  onDeselect: () => void;
}

export function SelectedLineToolbar({
  lineId,
  override,
  defaultCentered,
  defaultBold,
  defaultDarkInk,
  onUpdate,
  onResetLine,
  onDeselect,
}: SelectedLineToolbarProps) {
  const isBold = override.bold ?? defaultBold;
  const isDarkInk = override.useDarkInk ?? defaultDarkInk;
  const sizeScale = override.fontSizeScale ?? 1;
  const spacingDelta = override.letterSpacingDelta ?? 0;
  const align = override.align ?? (defaultCentered ? 'center' : 'left');
  const offsetX = Math.round(override.offsetX ?? 0);
  const offsetY = Math.round(override.offsetY ?? 0);

  return (
    <div
      role="region"
      aria-label="Selected line formatting controls"
      className="mb-4 rounded-2xl border border-[var(--accent-pen)]/45 bg-[var(--bg-surface)] px-4 py-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-pen-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-pen)]">
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            Selected Line ({lineId})
          </span>
          <span className="hidden text-[11px] text-[var(--ink-muted)] sm:inline">
            Drag on the sheet or use arrow keys to move
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onResetLine}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset Line
          </button>
          <button
            type="button"
            onClick={onDeselect}
            aria-label="Deselect line"
            className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/* Bold toggle */}
        <button
          type="button"
          onClick={() => onUpdate({ bold: !isBold })}
          aria-pressed={isBold}
          title="Toggle bold ink"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            isBold
              ? 'border-[var(--accent-pen)] bg-[var(--accent-pen)] text-white'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
          Bold
        </button>

        {/* Dark Heading Ink toggle */}
        <button
          type="button"
          onClick={() => onUpdate({ useDarkInk: !isDarkInk })}
          aria-pressed={isDarkInk}
          title="Switch between body ink and dark pen"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            isDarkInk
              ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          Dark Pen
        </button>

        {/* Alignment: Left / Center / Right */}
        <div
          role="group"
          aria-label="Line alignment"
          className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-desk)] p-0.5"
        >
          <button
            type="button"
            onClick={() => onUpdate({ align: 'left', offsetX: 0 })}
            aria-pressed={align === 'left'}
            title="Align Left"
            className={`rounded-md p-1.5 transition-colors ${
              align === 'left'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-pen)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'center', offsetX: 0 })}
            aria-pressed={align === 'center'}
            title="Center Line"
            className={`rounded-md p-1.5 transition-colors ${
              align === 'center'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-pen)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'right', offsetX: 0 })}
            aria-pressed={align === 'right'}
            title="Align Right"
            className={`rounded-md p-1.5 transition-colors ${
              align === 'right'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-pen)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Size slider */}
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs">
          <span className="font-medium text-[var(--ink-secondary)]">Size</span>
          <input
            type="range"
            min={0.65}
            max={1.7}
            step={0.05}
            value={sizeScale}
            onChange={(e) => onUpdate({ fontSizeScale: parseFloat(e.target.value) })}
            className="h-1.5 w-24 cursor-pointer accent-[var(--accent-pen)]"
          />
          <span className="font-code w-9 text-right text-[11px] font-semibold text-[var(--ink-primary)]">
            {Math.round(sizeScale * 100)}%
          </span>
        </label>

        {/* Letter Spacing slider */}
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2.5 py-1.5 text-xs">
          <span className="font-medium text-[var(--ink-secondary)]">Spacing</span>
          <input
            type="range"
            min={-0.12}
            max={0.3}
            step={0.02}
            value={spacingDelta}
            onChange={(e) => onUpdate({ letterSpacingDelta: parseFloat(e.target.value) })}
            className="h-1.5 w-20 cursor-pointer accent-[var(--accent-pen)]"
          />
        </label>

        {/* Nudge position buttons */}
        <div className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-2 py-1 text-xs">
          <span className="mr-1 text-[11px] font-medium text-[var(--ink-muted)]">Move</span>
          <button
            type="button"
            onClick={() => onUpdate({ offsetX: offsetX - 6 })}
            title="Move left"
            aria-label="Move line left"
            className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ offsetX: offsetX + 6 })}
            title="Move right"
            aria-label="Move line right"
            className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ offsetY: offsetY - 6 })}
            title="Move up"
            aria-label="Move line up"
            className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ offsetY: offsetY + 6 })}
            title="Move down"
            aria-label="Move line down"
            className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="font-code ml-1 text-[10px] text-[var(--ink-muted)]">
            {offsetX},{offsetY}
          </span>
        </div>
      </div>
    </div>
  );
}
