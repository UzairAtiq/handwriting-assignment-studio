import { RotateCcw, Shuffle } from 'lucide-react';
import type { CamScannerMode, InkPreset, LineOverride, PaperTemplate, RealismSettings } from '../../types/page-settings';
import { DEFAULT_REALISM_SETTINGS } from '../../types/page-settings';

interface RealismControlsProps {
  settings: RealismSettings;
  selectedLineId: string | null;
  selectedLineOverride?: LineOverride;
  onChange: (patch: Partial<RealismSettings>) => void;
  onUpdateSelectedLine: (patch: Partial<LineOverride>) => void;
  onResetSelectedLine: () => void;
  onRerollSeed: () => void;
}

const INK_OPTIONS: Array<{ id: InkPreset; label: string; swatch: string }> = [
  { id: 'blue-ballpoint', label: 'Blue Ballpoint', swatch: '#193C94' },
  { id: 'navy-gel', label: 'Navy Gel', swatch: '#132554' },
  { id: 'black-ink', label: 'Black Ink', swatch: '#1B1C20' },
  { id: 'pencil', label: 'Pencil', swatch: '#52565E' },
];

const PAPER_OPTIONS: Array<{ id: PaperTemplate; label: string; hint: string }> = [
  { id: 'exam-double-margin', label: 'Ruled Exam Sheet', hint: 'Double margins both sides' },
  { id: 'ruled-standard', label: 'Standard Ruled', hint: 'Balanced lines, both margins' },
  { id: 'ruled-wide', label: 'Wide Ruled', hint: 'Extra space for tall integrals' },
  { id: 'ruled-narrow', label: 'Narrow Ruled', hint: 'Fits more steps per sheet' },
];

export function RealismControls({
  settings,
  selectedLineId,
  selectedLineOverride,
  onChange,
  onUpdateSelectedLine,
  onResetSelectedLine,
  onRerollSeed,
}: RealismControlsProps) {
  const isLineMode = Boolean(selectedLineId);

  const effectiveWobble = isLineMode
    ? (selectedLineOverride?.baselineWobble ?? settings.baselineWobble)
    : settings.baselineWobble;
  const effectiveTilt = isLineMode
    ? (selectedLineOverride?.characterTiltVariation ?? settings.characterTiltVariation)
    : settings.characterTiltVariation;
  const effectiveSlant = isLineMode
    ? (selectedLineOverride?.handwritingSlant ?? settings.handwritingSlant ?? 0.04)
    : (settings.handwritingSlant ?? 0.04);
  const effectiveLineTilt = isLineMode
    ? (selectedLineOverride?.lineTilt ?? settings.lineTilt ?? 0)
    : (settings.lineTilt ?? 0);

  const effectiveFontSize = isLineMode
    ? (selectedLineOverride?.fontSizeScale ?? 1)
    : settings.fontSizeScale;
  const effectiveSpacing = isLineMode
    ? (selectedLineOverride?.letterSpacingDelta ?? 0)
    : settings.baseLetterSpacing;
  const effectiveThickness = isLineMode
    ? (selectedLineOverride?.penThicknessScale ?? 1)
    : settings.penThickness;
  const effectiveInk = isLineMode
    ? (selectedLineOverride?.inkPreset ?? settings.inkPreset)
    : settings.inkPreset;
  const effectiveDarkHeading = isLineMode
    ? (selectedLineOverride?.useDarkInk ?? false)
    : settings.useDarkHeadingInk;

  return (
    <aside className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            {isLineMode ? 'Line Settings' : 'Human Realism & Paper'}
          </h2>
          <span
            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              isLineMode
                ? 'bg-[var(--accent-pen-soft)] text-[var(--accent-pen)]'
                : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
            }`}
          >
            {isLineMode ? `Selected: ${selectedLineId}` : 'Applying to: All Pages'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => (isLineMode ? onResetSelectedLine() : onChange(DEFAULT_REALISM_SETTINGS))}
          title={isLineMode ? 'Reset this line to page defaults' : 'Reset realism controls to defaults'}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* re-roll randomness seed */}
      <button
        type="button"
        onClick={onRerollSeed}
        className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent-pen)]/35 bg-[var(--accent-pen-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent-pen)] transition-colors hover:border-[var(--accent-pen)] hover:bg-blue-100/70"
      >
        <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
        Re-randomize Writing & Versions
      </button>

      {/* realism sliders */}
      <div className="space-y-3.5 border-b border-[var(--border-hairline)] pb-4">
        {!isLineMode && (
          <>
            <label className="block">
              <div className="mb-0.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">Varied Letter Spacing</span>
                <span className="font-code text-[11px] text-[var(--ink-secondary)]">
                  {Math.round(settings.letterSpacingVariation * 100)}%
                </span>
              </div>
              <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
                Makes spacing between each letter organically different
              </p>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.letterSpacingVariation}
                onChange={(e) => onChange({ letterSpacingVariation: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
            </label>

            <label className="block">
              <div className="mb-0.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">Line Start Variation</span>
                <span className="font-code text-[11px] text-[var(--ink-secondary)]">
                  {Math.round(settings.lineStartVariation * 100)}%
                </span>
              </div>
              <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
                Ensures each line begins at a different horizontal point
              </p>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.lineStartVariation}
                onChange={(e) => onChange({ lineStartVariation: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
            </label>
          </>
        )}

        <label className="block">
          <div className="mb-0.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--ink-primary)]">Up & Down Line Wobble</span>
            <span className="font-code text-[11px] text-[var(--ink-secondary)]">
              {Math.round(effectiveWobble * 100)}%
            </span>
          </div>
          <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
            Gentle baseline wave and vertical variation
          </p>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={effectiveWobble}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ baselineWobble: val });
              else onChange({ baselineWobble: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--ink-primary)]">Per-Letter Random Tilt</span>
            <span className="font-code text-[11px] text-[var(--ink-secondary)]">
              {Math.round(effectiveTilt * 100)}%
            </span>
          </div>
          <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
            Applies a different tilt angle to each individual letter
          </p>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={effectiveTilt}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ characterTiltVariation: val });
              else onChange({ characterTiltVariation: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
          <button
            type="button"
            onClick={() =>
              onChange({
                tiltSeed: Math.floor(Math.random() * 899999) + 100000,
                characterTiltVariation: Math.max(0.35, effectiveTilt),
              })
            }
            className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Shuffle className="h-3 w-3 text-[var(--accent-pen)]" aria-hidden="true" />
            Randomize Letter Tilts
          </button>
        </label>

        <label className="block">
          <div className="mb-0.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--ink-primary)]">
              {isLineMode ? 'Selected Line Tilt' : 'Entire Line Tilt'}
            </span>
            <span className="font-code text-[11px] text-[var(--ink-secondary)]">
              {((effectiveLineTilt * 180) / Math.PI).toFixed(1)}°
            </span>
          </div>
          <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
            Tilts the entire line up or down across the page
          </p>
          <input
            type="range"
            min={-0.06}
            max={0.06}
            step={0.004}
            value={effectiveLineTilt}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ lineTilt: val });
              else onChange({ lineTilt: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
          {!isLineMode && (
            <div className="mt-2">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--ink-secondary)]">Randomize Per-Line Tilt</span>
                <span className="font-code text-[11px] text-[var(--ink-primary)]">
                  {Math.round((settings.lineTiltVariation ?? 0.25) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.lineTiltVariation ?? 0.25}
                onChange={(e) => onChange({ lineTiltVariation: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    lineTiltSeed: Math.floor(Math.random() * 899999) + 100000,
                    lineTiltVariation: Math.max(0.35, settings.lineTiltVariation ?? 0.25),
                  })
                }
                className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Shuffle className="h-3 w-3 text-[var(--accent-pen)]" aria-hidden="true" />
                Randomize Line Tilts
              </button>
            </div>
          )}
        </label>

        <label className="block">
          <div className="mb-0.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--ink-primary)]">Natural Slant Angle</span>
            <span className="font-code text-[11px] text-[var(--ink-secondary)]">
              {Math.round((effectiveSlant * 180) / Math.PI)}°
            </span>
          </div>
          <p className="mb-1.5 text-[11px] text-[var(--ink-muted)]">
            Gives letters a cohesive forward or upright lean
          </p>
          <input
            type="range"
            min={-0.18}
            max={0.25}
            step={0.01}
            value={effectiveSlant}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ handwritingSlant: val });
              else onChange({ handwritingSlant: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
        </label>
      </div>

      {/* handwriting size, spacing & pen thickness */}
      <div className="space-y-3 border-b border-[var(--border-hairline)] py-4">
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              {isLineMode ? 'Selected Line Size' : 'Handwriting Size'}
            </span>
            <span className="font-code text-[11px] text-[var(--ink-primary)]">
              {Math.round(effectiveFontSize * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={isLineMode ? 0.65 : 0.72}
            max={isLineMode ? 1.7 : 1.28}
            step={0.04}
            value={effectiveFontSize}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ fontSizeScale: val });
              else onChange({ fontSizeScale: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
        </label>

        {!isLineMode && (
          <div className="block">
            <label className="block">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--ink-secondary)]">Line Spacing (Vertical)</span>
                <span className="font-code text-[11px] text-[var(--ink-primary)]">
                  {Math.round((settings.lineSpacingScale ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.58}
                max={1.35}
                step={0.04}
                value={settings.lineSpacingScale ?? 1}
                onChange={(e) => onChange({ lineSpacingScale: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
            </label>

            <div className="mt-2">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--ink-secondary)]">Randomize Line Spacing</span>
                <span className="font-code text-[11px] text-[var(--ink-primary)]">
                  {Math.round((settings.lineSpacingVariation ?? 0.15) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.lineSpacingVariation ?? 0.15}
                onChange={(e) => onChange({ lineSpacingVariation: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    lineSpacingSeed: Math.floor(Math.random() * 899999) + 100000,
                    lineSpacingVariation: Math.max(0.35, settings.lineSpacingVariation ?? 0.15),
                  })
                }
                className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Shuffle className="h-3 w-3 text-[var(--accent-pen)]" aria-hidden="true" />
                Randomize Line Spacing
              </button>
            </div>
          </div>
        )}

        <label className="block">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink-secondary)]">
              {isLineMode ? 'Selected Line Spacing' : 'Base Letter Spacing'}
            </span>
            <span className="font-code text-[11px] text-[var(--ink-primary)]">
              {effectiveSpacing >= 0 ? '+' : ''}
              {Math.round(effectiveSpacing * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={-0.12}
            max={0.28}
            step={0.02}
            value={effectiveSpacing}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (isLineMode) onUpdateSelectedLine({ letterSpacingDelta: val });
              else onChange({ baseLetterSpacing: val });
            }}
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
          />
        </label>

        <div className="block">
          <label className="block">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--ink-secondary)]">
                {isLineMode ? 'Selected Line Ink Weight' : 'Pen Ink Thickness'}
              </span>
              <span className="font-code text-[11px] text-[var(--ink-primary)]">
                {Math.round(effectiveThickness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.65}
              step={0.05}
              value={effectiveThickness}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (isLineMode) onUpdateSelectedLine({ penThicknessScale: val });
                else onChange({ penThickness: val });
              }}
              className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
            />
          </label>

          {!isLineMode && (
            <div className="mt-2">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--ink-secondary)]">Randomize Pen Thickness</span>
                <span className="font-code text-[11px] text-[var(--ink-primary)]">
                  {Math.round((settings.penThicknessVariation ?? 0.2) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.penThicknessVariation ?? 0.2}
                onChange={(e) => onChange({ penThicknessVariation: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    penThicknessSeed: Math.floor(Math.random() * 899999) + 100000,
                    penThicknessVariation: Math.max(0.35, settings.penThicknessVariation ?? 0.2),
                  })
                }
                className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-desk)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Shuffle className="h-3 w-3 text-[var(--accent-pen)]" aria-hidden="true" />
                Randomize Pen Thickness
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ink preset selector */}
      <div className="border-b border-[var(--border-hairline)] py-4">
        <div className="mb-2 text-xs font-semibold text-[var(--ink-primary)]">
          {isLineMode ? 'Selected Line Ink' : 'Pen Ink'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {INK_OPTIONS.map((ink) => {
            const active = effectiveInk === ink.id;
            return (
              <button
                key={ink.id}
                type="button"
                onClick={() => {
                  if (isLineMode) onUpdateSelectedLine({ inkPreset: ink.id });
                  else onChange({ inkPreset: ink.id });
                }}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent-pen)] bg-[var(--accent-pen-soft)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: ink.swatch }}
                />
                <span className="truncate">{ink.label}</span>
              </button>
            );
          })}
        </div>

        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={effectiveDarkHeading}
            onChange={(e) => {
              if (isLineMode) onUpdateSelectedLine({ useDarkInk: e.target.checked });
              else onChange({ useDarkHeadingInk: e.target.checked });
            }}
            className="h-3.5 w-3.5 rounded accent-[var(--accent-pen)]"
          />
          {isLineMode ? 'Use dark pen for this line' : 'Use dark pen for headings & titles'}
        </label>
      </div>

      {/* ruled page template selector (always applies to pages globally) */}
      <div className="pt-4">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[var(--ink-primary)]">
          <span>Ruled Paper Style</span>
          {isLineMode && <span className="text-[10px] font-normal text-[var(--ink-muted)]">All pages</span>}
        </div>
        <div className="space-y-1.5">
          {PAPER_OPTIONS.map((paper) => {
            const active = settings.paperTemplate === paper.id;
            return (
              <button
                key={paper.id}
                type="button"
                onClick={() => onChange({ paperTemplate: paper.id })}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent-pen)] bg-[var(--accent-pen-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">{paper.label}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">{paper.hint}</div>
                </div>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    active ? 'bg-[var(--accent-pen)]' : 'bg-[var(--border-strong)]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-3 space-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={settings.showBothMargins}
              onChange={(e) => onChange({ showBothMargins: e.target.checked })}
              className="h-3.5 w-3.5 rounded accent-[var(--accent-pen)]"
            />
            Margin lines on both sides
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={settings.paperRealismOverlay}
              onChange={(e) => onChange({ paperRealismOverlay: e.target.checked })}
              className="h-3.5 w-3.5 rounded accent-[var(--accent-pen)]"
            />
            Paper texture & realistic lighting
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={settings.useFallbackForUndrawn}
              onChange={(e) => onChange({ useFallbackForUndrawn: e.target.checked })}
              className="h-3.5 w-3.5 rounded accent-[var(--accent-pen)]"
            />
            Fill undrawn glyphs with fallback handwriting
          </label>
        </div>

        <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
          <div className="mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            CamScanner Scan Effect
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'off', label: 'Clean' },
                { id: 'magic-color', label: 'Magic Color' },
                { id: 'bw-scan', label: 'B&W Scan' },
              ] as Array<{ id: CamScannerMode; label: string }>
            ).map((opt) => {
              const active = (settings.camScannerMode ?? 'magic-color') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ camScannerMode: opt.id })}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--accent-pen)] bg-[var(--accent-pen)] text-white'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="mt-3 block">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--ink-secondary)]">
                Scan Haze & Back-Side Marks
              </span>
              <span className="font-code text-[11px] text-[var(--ink-primary)]">
                {Math.round((settings.scanHazeIntensity ?? 0.5) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.scanHazeIntensity ?? 0.5}
              onChange={(e) => onChange({ scanHazeIntensity: parseFloat(e.target.value) })}
              className="h-1.5 w-full cursor-pointer accent-[var(--accent-pen)]"
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
