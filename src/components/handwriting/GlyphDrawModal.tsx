import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type { CharacterDefinition, StoredGlyph, Stroke, StrokePoint } from '../../types/handwriting';
import { DRAWING_GUIDES } from '../../data/character-catalog';
import { getGuideStrokes } from '../../data/default-strokes';
import { renderNormalizedStrokes } from '../../engine/stroke-utils';

interface GlyphDrawModalProps {
  definition: CharacterDefinition;
  stored?: StoredGlyph;
  onSaveVariant: (charKey: string, version: 1 | 2 | 3 | 4, strokes: Stroke[]) => void;
  onClose: () => void;
  onNavigate: (direction: 'prev' | 'next' | 'next-unfinished') => void;
}

const CANVAS_SIZE = 340;
const VERSIONS: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

function VersionMiniPreview({ strokes }: { strokes: Stroke[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 2;
    const size = 56;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(116, 152, 198, 0.35)';
    ctx.lineWidth = 1;
    const baseY = DRAWING_GUIDES.baselineY * size;
    ctx.beginPath();
    ctx.moveTo(4, baseY);
    ctx.lineTo(size - 4, baseY);
    ctx.stroke();

    if (strokes.length > 0) {
      renderNormalizedStrokes(ctx, strokes, {
        color: '#193C94',
        baseLineWidth: 2.0,
        originX: 0,
        originY: 0,
        boxWidth: size,
        boxHeight: size,
        alpha: 0.96,
      });
    }
    ctx.restore();
  }, [strokes]);

  return <canvas ref={ref} className="h-14 w-14" />;
}

// draws faint "how to write" guide paths with numbered stroke starts and tiny direction arrows
function drawStrokeGuideOverlay(ctx: CanvasRenderingContext2D, guideStrokes: Stroke[], size: number) {
  if (guideStrokes.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // faint dashed guide curves
  ctx.strokeStyle = 'rgba(120, 113, 108, 0.24)';
  ctx.lineWidth = 5;
  ctx.setLineDash([6, 6]);

  for (const stroke of guideStrokes) {
    const pts = stroke.points;
    if (pts.length === 0) continue;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x * size, pts[0].y * size, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120, 113, 108, 0.28)';
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x * size, pts[0].y * size);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i].x + pts[i + 1].x) * 0.5) * size;
      const my = ((pts[i].y + pts[i + 1].y) * 0.5) * size;
      ctx.quadraticCurveTo(pts[i].x * size, pts[i].y * size, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * size, last.y * size);
    ctx.stroke();
  }

  ctx.setLineDash([]);

  // numbered starting badge for each stroke so stroke order is immediately clear
  guideStrokes.forEach((stroke, idx) => {
    const start = stroke.points[0];
    if (!start) return;
    const sx = start.x * size;
    const sy = start.y * size;

    // directional tick along initial segment
    if (stroke.points.length >= 2) {
      const next = stroke.points[1];
      const angle = Math.atan2(next.y - start.y, next.x - start.x);
      const ax = sx + Math.cos(angle) * 16;
      const ay = sy + Math.sin(angle) * 16;
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ax, ay);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(29, 78, 216, 0.78)';
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), sx, sy + 0.5);
  });

  ctx.restore();
}

export function GlyphDrawModal({
  definition,
  stored,
  onSaveVariant,
  onClose,
  onNavigate,
}: GlyphDrawModalProps) {
  const [activeVersion, setActiveVersion] = useState<1 | 2 | 3 | 4>(1);
  const [showGuide, setShowGuide] = useState(true);
  const [penSize, setPenSize] = useState(5.2);
  const [savePulse, setSavePulse] = useState(false);

  // current active stroke while pointer is down
  const [liveStroke, setLiveStroke] = useState<Stroke | null>(null);
  const isDrawingRef = useRef(false);
  const strokeStartTimeRef = useRef(0);
  const liveStrokeRef = useRef<Stroke | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // pick first empty version when opening a new character so user can continue seamlessly
  useEffect(() => {
    const firstEmpty = VERSIONS.find(
      (v) => !stored?.variants[v] || stored.variants[v]!.strokes.length === 0
    );
    setActiveVersion(firstEmpty ?? 1);
    setLiveStroke(null);
    liveStrokeRef.current = null;
    isDrawingRef.current = false;
  }, [definition.key]);

  // focus management on open
  useEffect(() => {
    closeBtnRef.current?.focus();
  }, [definition.key]);

  const currentStrokes = stored?.variants[activeVersion]?.strokes ?? [];
  const guideStrokes = getGuideStrokes(definition.key);

  const commitStrokes = useCallback(
    (nextStrokes: Stroke[]) => {
      onSaveVariant(definition.key, activeVersion, nextStrokes);
      setSavePulse(true);
      window.setTimeout(() => setSavePulse(false), 900);
    },
    [definition.key, activeVersion, onSaveVariant]
  );

  const handleUndo = useCallback(() => {
    if (currentStrokes.length === 0) return;
    commitStrokes(currentStrokes.slice(0, -1));
  }, [currentStrokes, commitStrokes]);

  const handleClear = useCallback(() => {
    if (currentStrokes.length === 0) return;
    commitStrokes([]);
  }, [currentStrokes, commitStrokes]);

  // keyboard shortcuts inside drawing modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '1') setActiveVersion(1);
        else if (e.key === '2') setActiveVersion(2);
        else if (e.key === '3') setActiveVersion(3);
        else if (e.key === '4') setActiveVersion(4);
        else if (e.key === 'ArrowLeft') onNavigate('prev');
        else if (e.key === 'ArrowRight') onNavigate('next');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, handleUndo, onNavigate]);

  // render drawing canvas whenever strokes, liveStroke, guide toggle, or version changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 2;
    canvas.width = CANVAS_SIZE * dpr;
    canvas.height = CANVAS_SIZE * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // warm ruled paper card inside drawing box
    ctx.fillStyle = '#FCFBF7';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // faint vertical center reference
    ctx.strokeStyle = 'rgba(180, 172, 160, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(CANVAS_SIZE * 0.5, 14);
    ctx.lineTo(CANVAS_SIZE * 0.5, CANVAS_SIZE - 14);
    ctx.stroke();
    ctx.setLineDash([]);

    // typographic ruled guidelines: Ascender, x-height, Baseline, Descender
    const lines: Array<{ y: number; label: string; color: string; dashed?: boolean; width?: number }> = [
      { y: DRAWING_GUIDES.ascenderY, label: 'Ascender', color: 'rgba(148, 163, 184, 0.42)', dashed: true },
      { y: DRAWING_GUIDES.xHeightY, label: 'x-height', color: 'rgba(148, 163, 184, 0.42)', dashed: true },
      { y: DRAWING_GUIDES.baselineY, label: 'Baseline', color: 'rgba(29, 78, 216, 0.48)', width: 1.5 },
      { y: DRAWING_GUIDES.descenderY, label: 'Descender', color: 'rgba(196, 68, 76, 0.34)', dashed: true },
    ];

    for (const line of lines) {
      const py = line.y * CANVAS_SIZE;
      ctx.save();
      ctx.strokeStyle = line.color;
      ctx.lineWidth = line.width ?? 1;
      if (line.dashed) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(CANVAS_SIZE, py);
      ctx.stroke();

      ctx.fillStyle = line.label === 'Baseline' ? 'rgba(29, 78, 216, 0.7)' : 'rgba(120, 113, 108, 0.65)';
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(line.label, CANVAS_SIZE - 8, py - 4);
      ctx.restore();
    }

    // optional faint trace guide
    if (showGuide) {
      drawStrokeGuideOverlay(ctx, guideStrokes, CANVAS_SIZE);
    }

    // render saved strokes for this version
    const allStrokes = liveStroke ? [...currentStrokes, liveStroke] : currentStrokes;
    renderNormalizedStrokes(ctx, allStrokes, {
      color: '#193C94',
      baseLineWidth: penSize,
      originX: 0,
      originY: 0,
      boxWidth: CANVAS_SIZE,
      boxHeight: CANVAS_SIZE,
      alpha: 0.96,
    });

    ctx.restore();
  }, [currentStrokes, liveStroke, showGuide, guideStrokes, penSize]);

  const toNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    return {
      x,
      y,
      t: Math.max(0, performance.now() - strokeStartTimeRef.current),
      p: e.pointerType === 'pen' ? e.pressure : undefined,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    strokeStartTimeRef.current = performance.now();

    const firstPt = toNormalizedPoint(e);
    const stroke: Stroke = { points: [firstPt], baseWidth: penSize / 5.2 };
    liveStrokeRef.current = stroke;
    setLiveStroke(stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !liveStrokeRef.current) return;
    const pt = toNormalizedPoint(e);
    const prevPts = liveStrokeRef.current.points;
    const last = prevPts[prevPts.length - 1];
    // skip micro-jitter duplicate points smaller than ~1px
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.003) {
      return;
    }
    const updated: Stroke = {
      ...liveStrokeRef.current,
      points: [...prevPts, pt],
    };
    liveStrokeRef.current = updated;
    setLiveStroke(updated);
  };

  const finishStroke = () => {
    if (!isDrawingRef.current || !liveStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = liveStrokeRef.current;
    liveStrokeRef.current = null;
    setLiveStroke(null);
    commitStrokes([...currentStrokes, finished]);
  };

  const completedCount = VERSIONS.filter(
    (v) => stored?.variants[v] && stored.variants[v]!.strokes.length > 0
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="draw-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[95vh] w-full max-w-[600px] flex-col overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
        {/* header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-desk)] font-editorial text-2xl font-semibold text-[var(--ink-primary)]">
              {definition.display}
            </div>
            <div>
              <h2 id="draw-modal-title" className="text-base font-semibold text-[var(--ink-primary)]">
                {definition.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                <span>
                  {completedCount} of 4 versions saved
                </span>
                {savePulse && (
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-done-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-done)]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Saved
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNavigate('prev')}
              title="Previous character (Left Arrow)"
              aria-label="Previous character"
              className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('next')}
              title="Next character (Right Arrow)"
              aria-label="Next character"
              className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close drawing dialog"
              className="ml-1 rounded-lg p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* body */}
        <div className="px-5 py-4">
          {/* optional "how to write" instruction strip */}
          {definition.howToWrite && (
            <div className="mb-3.5 flex items-start gap-2 rounded-lg border border-blue-200/80 bg-[var(--accent-pen-soft)] px-3 py-2 text-xs text-blue-950">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-pen)]" aria-hidden="true" />
              <div>
                <span className="font-semibold">How to write: </span>
                {definition.howToWrite}
              </div>
            </div>
          )}

          {/* drawing box + side/top compact tools */}
          <div className="flex flex-col items-center">
            <div className="mb-2.5 flex w-full max-w-[340px] items-center justify-between text-xs">
              <span className="font-semibold text-[var(--accent-pen)]">
                Drawing Version {activeVersion} of 4
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    showGuide
                      ? 'border-[var(--accent-pen)]/30 bg-[var(--accent-pen-soft)] text-[var(--accent-pen)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {showGuide ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Guide
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={currentStrokes.length === 0}
                  title="Undo last stroke (Ctrl/Cmd+Z)"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={currentStrokes.length === 0}
                  title="Clear this version"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
              </div>
            </div>

            {/* interactive mouse/pen drawing box */}
            <div className="relative overflow-hidden rounded-xl border-2 border-[var(--border-strong)] bg-[#FCFBF7] shadow-inner">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={finishStroke}
                style={{ touchAction: 'none' }}
                className="block h-[300px] w-[300px] cursor-crosshair select-none sm:h-[340px] sm:w-[340px]"
              />
              {currentStrokes.length === 0 && !liveStroke && (
                <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11px] font-medium text-[var(--ink-muted)]">
                  Draw with mouse, trackpad, or stylus
                </div>
              )}
            </div>

            {/* compact pen thickness control */}
            <div className="mt-2.5 flex w-full max-w-[340px] items-center justify-between gap-3 text-[11px] text-[var(--ink-muted)]">
              <span>Pen tip width</span>
              <input
                type="range"
                min={3}
                max={9}
                step={0.4}
                value={penSize}
                onChange={(e) => setPenSize(parseFloat(e.target.value))}
                aria-label="Pen tip width"
                className="h-1.5 w-32 cursor-pointer accent-[var(--accent-pen)]"
              />
            </div>
          </div>

          {/* REQUIRED: 1, 2, 3, 4 version prompt & switcher directly BELOW the drawing box */}
          <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-desk)] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Select version to draw or switch (1 · 2 · 3 · 4)
              </p>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Keys 1–4 switch fast
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {VERSIONS.map((v) => {
                const variantStrokes = stored?.variants[v]?.strokes ?? [];
                const isDone = variantStrokes.length > 0;
                const isSelected = activeVersion === v;

                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setActiveVersion(v)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-center rounded-lg border p-2 transition-all ${
                      isSelected
                        ? 'border-[var(--accent-pen)] bg-[var(--bg-surface)] ring-2 ring-[var(--accent-pen)]/25'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="mb-1 flex w-full items-center justify-between">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? 'text-[var(--accent-pen)]' : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        V{v}
                      </span>
                      {isDone ? (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-done-soft)] text-[var(--accent-done)]">
                          <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" />
                      )}
                    </div>

                    <div className="flex h-14 w-14 items-center justify-center rounded bg-[#FCFBF8] ring-1 ring-[var(--border-hairline)]/60">
                      {isDone ? (
                        <VersionMiniPreview strokes={variantStrokes} />
                      ) : (
                        <span className="text-[10px] font-medium text-[var(--ink-muted)]">
                          Empty
                        </span>
                      )}
                    </div>

                    <span className="mt-1 text-[10px] font-medium text-[var(--ink-muted)]">
                      Version {v}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* footer quick flow */}
        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-desk)]/60 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Done
          </button>

          <div className="flex items-center gap-2">
            {activeVersion < 4 && currentStrokes.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveVersion((activeVersion + 1) as 1 | 2 | 3 | 4)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-pen)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-pen-hover)]"
              >
                Draw Version {activeVersion + 1}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('next-unfinished')}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--ink-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
            >
              Next Unfinished
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
