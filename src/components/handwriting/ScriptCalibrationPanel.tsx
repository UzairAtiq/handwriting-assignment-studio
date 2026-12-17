import { useEffect, useRef } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import type { ScriptCalibration, StoredGlyph } from '../../types/handwriting';
import { DEFAULT_SCRIPT_CALIBRATION } from '../../data/character-catalog';
import { DEFAULT_REALISM_SETTINGS } from '../../types/page-settings';
import { parseLatexMath } from '../../engine/latex-parser';
import { layoutMathNode, type LayoutContext } from '../../engine/math-layout';
import { createSeededRandom, renderNormalizedStrokes } from '../../engine/stroke-utils';

interface ScriptCalibrationPanelProps {
  calibration: ScriptCalibration;
  glyphs: Record<string, StoredGlyph>;
  onChange: (patch: Partial<ScriptCalibration>) => void;
}

const PREVIEW_LATEX = 'x^2 + a_n = e^{2x} + \\theta_1^3';

export function ScriptCalibrationPanel({
  calibration,
  glyphs,
  onChange,
}: ScriptCalibrationPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 2;
    const width = 560;
    const height = 112;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // ruled notebook strip background
    ctx.fillStyle = '#FAF8F2';
    ctx.fillRect(0, 0, width, height);

    const baselineY = 74;
    ctx.strokeStyle = 'rgba(108, 146, 196, 0.42)';
    ctx.lineWidth = 1;
    for (const y of [30, baselineY, 110]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const ast = parseLatexMath(PREVIEW_LATEX);
    const layoutCtx: LayoutContext = {
      glyphs,
      calibration,
      settings: { ...DEFAULT_REALISM_SETTINGS, baselineWobble: 0.25, characterTiltVariation: 0.2 },
      rand: createSeededRandom(2026),
      tiltRand: createSeededRandom(2026),
      thicknessRand: createSeededRandom(2026),
      lastVersionByChar: new Map(),
      itemCounter: 0,
    };

    const box = layoutMathNode(layoutCtx, ast, 34, true, false);
    const startX = Math.max(20, (width - box.width) / 2);

    for (const item of box.items) {
      if (item.kind !== 'glyph') continue;
      renderNormalizedStrokes(ctx, item.strokes, {
        color: '#193C94',
        baseLineWidth: 2.2,
        originX: startX + item.x,
        originY: baselineY + item.y,
        boxWidth: item.boxWidth,
        boxHeight: item.boxHeight,
        alpha: 0.94,
      });
    }

    ctx.restore();
  }, [calibration, glyphs]);

  const sliders: Array<{
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    display: string;
    onInput: (val: number) => void;
  }> = [
    {
      label: 'Superscript Height (Rise)',
      value: calibration.superscriptRise,
      min: 0.15,
      max: 0.65,
      step: 0.02,
      display: `${Math.round(calibration.superscriptRise * 100)}%`,
      onInput: (v) => onChange({ superscriptRise: v }),
    },
    {
      label: 'Superscript Size',
      value: calibration.superscriptScale,
      min: 0.42,
      max: 0.85,
      step: 0.02,
      display: `${Math.round(calibration.superscriptScale * 100)}%`,
      onInput: (v) => onChange({ superscriptScale: v }),
    },
    {
      label: 'Subscript Depth (Drop)',
      value: calibration.subscriptDrop,
      min: 0.04,
      max: 0.45,
      step: 0.02,
      display: `${Math.round(calibration.subscriptDrop * 100)}%`,
      onInput: (v) => onChange({ subscriptDrop: v }),
    },
    {
      label: 'Subscript Size',
      value: calibration.subscriptScale,
      min: 0.42,
      max: 0.85,
      step: 0.02,
      display: `${Math.round(calibration.subscriptScale * 100)}%`,
      onInput: (v) => onChange({ subscriptScale: v }),
    },
  ];

  return (
    <section className="mb-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--accent-pen)]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            How You Place Superscripts & Subscripts
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_SCRIPT_CALIBRATION)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Default
        </button>
      </div>

      <p className="mb-4 text-xs text-[var(--ink-secondary)]">
        Draw common dedicated superscripts/subscripts below (like ², ³, ⁿ, ₀, ₁), and tune how any complex power or
        index (like e<sup>2x</sup> or θ<sub>1</sub><sup>3</sup>) sits relative to your baseline.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[#FAF8F2]">
          <canvas ref={canvasRef} className="h-[112px] w-full object-contain" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {sliders.map((slider) => (
            <label key={slider.label} className="block">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--ink-secondary)]">{slider.label}</span>
                <span className="font-code text-[11px] font-medium text-[var(--ink-primary)]">
                  {slider.display}
                </span>
              </div>
              <input
                type="range"
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={slider.value}
                onChange={(e) => slider.onInput(parseFloat(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[var(--bg-hover)] accent-[var(--accent-pen)]"
              />
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
