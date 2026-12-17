import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FileDown, MousePointerClick, PenTool, ZoomIn, ZoomOut } from 'lucide-react';
import type { ScriptCalibration, StoredGlyph } from '../../types/handwriting';
import type { AssignmentHeader, LineOverride, RealismSettings } from '../../types/page-settings';
import { exportAllPagesToPdf, getReverseSidePage, type PreparedDocumentLayout } from '../../engine/page-renderer';
import { PageCanvasView } from './PageCanvasView';
import { RealismControls } from './RealismControls';
import { SelectedLineToolbar } from './SelectedLineToolbar';

interface HandwrittenSheetStudioProps {
  prepared: PreparedDocumentLayout;
  header: AssignmentHeader;
  glyphs: Record<string, StoredGlyph>;
  calibration: ScriptCalibration;
  settings: RealismSettings;
  lineOverrides: Record<string, LineOverride>;
  userDrawnCount: number;
  onUpdateSettings: (patch: Partial<RealismSettings>) => void;
  onRerollSeed: () => void;
  onUpdateLineOverride: (lineId: string, patch: Partial<LineOverride>) => void;
  onResetLineOverride: (lineId: string) => void;
  onGoToComposer: () => void;
  onGoToHandwriting: () => void;
}

export function HandwrittenSheetStudio({
  prepared,
  header,
  glyphs,
  calibration,
  settings,
  lineOverrides,
  userDrawnCount,
  onUpdateSettings,
  onRerollSeed,
  onUpdateLineOverride,
  onResetLineOverride,
  onGoToComposer,
  onGoToHandwriting,
}: HandwrittenSheetStudioProps) {
  const [zoomPercent, setZoomPercent] = useState(96);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);

  const selectedLineMeta = useMemo(() => {
    if (!selectedLineId) return null;
    for (const page of prepared.pages) {
      const found = page.lines.find((l) => l.visualLine.id === selectedLineId);
      if (found) return found.visualLine;
    }
    return null;
  }, [prepared.pages, selectedLineId]);

  // keyboard arrow nudge + Escape to deselect when a line is selected
  useEffect(() => {
    if (!selectedLineId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setSelectedLineId(null);
        return;
      }
      const step = e.shiftKey ? 8 : 2;
      const curr = lineOverrides[selectedLineId] ?? {};
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onUpdateLineOverride(selectedLineId, { offsetX: (curr.offsetX ?? 0) - step });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onUpdateLineOverride(selectedLineId, { offsetX: (curr.offsetX ?? 0) + step });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onUpdateLineOverride(selectedLineId, { offsetY: (curr.offsetY ?? 0) - step });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        onUpdateLineOverride(selectedLineId, { offsetY: (curr.offsetY ?? 0) + step });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLineId, lineOverrides, onUpdateLineOverride]);

  const handleDownloadPdf = () => {
    setExportingPdf(true);
    window.setTimeout(() => {
      try {
        exportAllPagesToPdf(prepared, header, glyphs, calibration, settings);
      } finally {
        setExportingPdf(false);
      }
    }, 30);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* top toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onGoToComposer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Math
          </button>

          <button
            type="button"
            onClick={onGoToHandwriting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            {userDrawnCount === 0
              ? 'Draw Your Own Handwriting'
              : `Your Handwriting (${userDrawnCount} drawn)`}
          </button>

          <span className="hidden items-center gap-1.5 text-xs text-[var(--ink-muted)] xl:inline-flex">
            <MousePointerClick className="h-3.5 w-3.5 text-[var(--accent-pen)]" aria-hidden="true" />
            Click any line on the sheet to bold, resize, center, or drag it
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* zoom controls */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-desk)] px-1.5 py-1 text-xs">
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.max(60, z - 12))}
              aria-label="Zoom out"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="font-code w-11 text-center text-[11px] font-medium text-[var(--ink-primary)]">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.min(132, z + 12))}
              aria-label="Zoom in"
              className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-pen)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-pen-hover)] disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            {exportingPdf
              ? 'Generating PDF...'
              : `Export ${prepared.pages.length}-Page PDF`}
          </button>
        </div>
      </div>

      {/* contextual selected-line formatting & movement toolbar */}
      {selectedLineMeta && selectedLineId && (
        <div className="sticky top-[62px] z-20">
          <SelectedLineToolbar
            lineId={selectedLineId}
            override={lineOverrides[selectedLineId] ?? {}}
            defaultCentered={selectedLineMeta.centered}
            defaultBold={selectedLineMeta.isHeading}
            defaultDarkInk={selectedLineMeta.isHeading && settings.useDarkHeadingInk}
            onUpdate={(patch) => onUpdateLineOverride(selectedLineId, patch)}
            onResetLine={() => onResetLineOverride(selectedLineId)}
            onDeselect={() => setSelectedLineId(null)}
          />
        </div>
      )}

      {/* studio workspace: left controls panel + right multi-page ruled paper stack */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[310px_1fr]">
        <div className="lg:sticky lg:top-[74px] lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto lg:pr-1">
          <RealismControls
            settings={settings}
            selectedLineId={selectedLineId}
            selectedLineOverride={selectedLineId ? lineOverrides[selectedLineId] : undefined}
            onChange={onUpdateSettings}
            onUpdateSelectedLine={(patch) => {
              if (selectedLineId) onUpdateLineOverride(selectedLineId, patch);
            }}
            onResetSelectedLine={() => {
              if (selectedLineId) onResetLineOverride(selectedLineId);
            }}
            onRerollSeed={onRerollSeed}
          />
        </div>

        <section
          aria-label="Handwritten ruled assignment sheets"
          className="space-y-8 rounded-2xl border border-[var(--border-hairline)] bg-[#EAE6DD] p-4 sm:p-7"
          onClick={() => setSelectedLineId(null)}
        >
          {prepared.pages.map((page) => (
            <PageCanvasView
              key={page.pageNumber}
              page={page}
              reversePage={getReverseSidePage(prepared.pages, page.pageNumber)}
              totalPages={prepared.pages.length}
              geometry={prepared.geometry}
              header={header}
              glyphs={glyphs}
              calibration={calibration}
              settings={settings}
              zoomPercent={zoomPercent}
              selectedLineId={selectedLineId}
              onSelectLine={setSelectedLineId}
              onUpdateLineOverride={onUpdateLineOverride}
            />
          ))}
        </section>
      </div>
    </div>
  );
}
