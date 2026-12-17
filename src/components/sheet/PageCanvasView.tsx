import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { ScriptCalibration, StoredGlyph } from '../../types/handwriting';
import type { AssignmentHeader, LineOverride, RealismSettings } from '../../types/page-settings';
import {
  computePageLineHitboxes,
  downloadSinglePagePng,
  PAGE_LOGICAL_HEIGHT,
  PAGE_LOGICAL_WIDTH,
  renderPageToCanvas,
  type PaginatedPage,
  type PaperGeometry,
} from '../../engine/page-renderer';

interface PageCanvasViewProps {
  page: PaginatedPage;
  reversePage?: PaginatedPage;
  totalPages: number;
  geometry: PaperGeometry;
  header: AssignmentHeader;
  glyphs: Record<string, StoredGlyph>;
  calibration: ScriptCalibration;
  settings: RealismSettings;
  zoomPercent: number;
  selectedLineId: string | null;
  onSelectLine: (lineId: string | null) => void;
  onUpdateLineOverride: (lineId: string, patch: Partial<LineOverride>) => void;
}

export function PageCanvasView({
  page,
  reversePage,
  totalPages,
  geometry,
  header,
  glyphs,
  calibration,
  settings,
  zoomPercent,
  selectedLineId,
  onSelectLine,
  onUpdateLineOverride,
}: PageCanvasViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [hoveredLineId, setHoveredLineId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    lineId: string;
    startClientX: number;
    startClientY: number;
    initialOffsetX: number;
    initialOffsetY: number;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rafId = window.requestAnimationFrame(() => {
      renderPageToCanvas(canvas, page, geometry, header, glyphs, calibration, settings, 1.5, reversePage);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [page, reversePage, geometry, header, glyphs, calibration, settings]);

  const hitboxes = useMemo(
    () => computePageLineHitboxes(page, geometry, settings),
    [page, geometry, settings]
  );

  const lineOverrideMap = useMemo(() => {
    const map = new Map<string, LineOverride | undefined>();
    for (const entry of page.lines) {
      map.set(entry.visualLine.id, entry.visualLine.override);
    }
    return map;
  }, [page.lines]);

  const targetWidthPx = Math.round((PAGE_LOGICAL_WIDTH * zoomPercent) / 100);

  const handleBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>, lineId: string) => {
    e.stopPropagation();
    onSelectLine(lineId);
    e.currentTarget.setPointerCapture(e.pointerId);

    const existing = lineOverrideMap.get(lineId);
    dragStateRef.current = {
      lineId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialOffsetX: existing?.offsetX ?? 0,
      initialOffsetY: existing?.offsetY ?? 0,
    };
  };

  const handleBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const container = overlayRef.current;
    if (!drag || !container) return;

    const rect = container.getBoundingClientRect();
    const scaleX = PAGE_LOGICAL_WIDTH / rect.width;
    const scaleY = PAGE_LOGICAL_HEIGHT / rect.height;

    const dx = (e.clientX - drag.startClientX) * scaleX;
    const dy = (e.clientY - drag.startClientY) * scaleY;

    if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
      onUpdateLineOverride(drag.lineId, {
        offsetX: Math.round(drag.initialOffsetX + dx),
        offsetY: Math.round(drag.initialOffsetY + dy),
      });
    }
  };

  const handleBoxPointerUp = () => {
    dragStateRef.current = null;
  };

  return (
    <article className="flex flex-col items-center">
      <div
        className="mb-2 flex w-full items-center justify-between text-xs"
        style={{ maxWidth: `${targetWidthPx}px` }}
      >
        <span className="font-semibold text-[var(--ink-secondary)]">
          Page {page.pageNumber} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() =>
            downloadSinglePagePng(page, geometry, header, glyphs, calibration, settings, reversePage)
          }
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download PNG
        </button>
      </div>

      <div
        className="relative w-full overflow-hidden rounded-sm border border-stone-300/90 bg-[#FAF8F2] shadow-[0_8px_28px_rgba(28,25,23,0.12)]"
        style={{
          maxWidth: `${targetWidthPx}px`,
          aspectRatio: `${PAGE_LOGICAL_WIDTH} / ${PAGE_LOGICAL_HEIGHT}`,
        }}
        onClick={() => onSelectLine(null)}
      >
        <canvas
          ref={canvasRef}
          aria-label={`Handwritten ruled assignment page ${page.pageNumber}`}
          className="block h-full w-full"
        />

        {/* interactive selection & drag overlay (never included in PNG/PDF exports) */}
        <div ref={overlayRef} className="pointer-events-none absolute inset-0">
          {hitboxes.map((box) => {
            const isSelected = selectedLineId === box.id;
            const isHovered = hoveredLineId === box.id;

            return (
              <div
                key={box.id}
                role="button"
                tabIndex={0}
                aria-label={`Select handwritten line ${box.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectLine(box.id);
                }}
                onMouseEnter={() => setHoveredLineId(box.id)}
                onMouseLeave={() => setHoveredLineId((curr) => (curr === box.id ? null : curr))}
                onPointerDown={(e) => handleBoxPointerDown(e, box.id)}
                onPointerMove={handleBoxPointerMove}
                onPointerUp={handleBoxPointerUp}
                onPointerCancel={handleBoxPointerUp}
                style={{
                  left: `${(box.x / PAGE_LOGICAL_WIDTH) * 100}%`,
                  top: `${(box.y / PAGE_LOGICAL_HEIGHT) * 100}%`,
                  width: `${(box.width / PAGE_LOGICAL_WIDTH) * 100}%`,
                  height: `${(box.height / PAGE_LOGICAL_HEIGHT) * 100}%`,
                  touchAction: 'none',
                }}
                className={`pointer-events-auto absolute rounded transition-colors ${
                  isSelected
                    ? 'cursor-grab border-2 border-[var(--accent-pen)] bg-blue-500/8 active:cursor-grabbing'
                    : isHovered
                      ? 'cursor-pointer border border-dashed border-[var(--accent-pen)]/60 bg-blue-500/4'
                      : 'cursor-pointer border border-transparent'
                }`}
              />
            );
          })}
        </div>
      </div>
    </article>
  );
}
