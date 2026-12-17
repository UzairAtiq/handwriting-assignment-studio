import { jsPDF } from 'jspdf';
import type { ScriptCalibration, StoredGlyph } from '../types/handwriting';
import type { DocumentBlock } from '../types/math-ast';
import type { AssignmentHeader, CamScannerMode, InkPreset, LineOverride, PaperTemplate, RealismSettings } from '../types/page-settings';
import {
  layoutAssignmentLines,
  layoutMathNode,
  type LaidOutVisualLine,
  type LayoutContext,
  type PlacedItem,
} from './math-layout';
import { createSeededRandom, drawHandDrawnLine, renderNormalizedStrokes } from './stroke-utils';

export const PAGE_LOGICAL_WIDTH = 820;
export const PAGE_LOGICAL_HEIGHT = 1160;

export interface PaperGeometry {
  paperBg: string;
  ruleColor: string;
  marginColor: string;
  doubleLeftMargin: boolean;
  topHeaderY: number;
  bottomLimitY: number;
  leftMarginX: number;
  rightMarginX: number;
  baseLineHeight: number;
  lineHeight: number;
  totalRuledRows: number;
}

export function getPaperGeometry(
  template: PaperTemplate,
  camScannerMode?: CamScannerMode,
  lineSpacingScale = 1
): PaperGeometry {
  const configs: Record<PaperTemplate, Omit<PaperGeometry, 'totalRuledRows' | 'baseLineHeight'>> = {
    'exam-double-margin': {
      paperBg: '#FAF8F2',
      ruleColor: 'rgba(108, 146, 196, 0.42)',
      marginColor: 'rgba(196, 68, 76, 0.56)',
      doubleLeftMargin: true,
      topHeaderY: 118,
      bottomLimitY: 1104,
      leftMarginX: 92,
      rightMarginX: 744,
      lineHeight: 36,
    },
    'ruled-standard': {
      paperBg: '#FCFBF7',
      ruleColor: 'rgba(116, 152, 198, 0.38)',
      marginColor: 'rgba(198, 74, 80, 0.5)',
      doubleLeftMargin: false,
      topHeaderY: 112,
      bottomLimitY: 1104,
      leftMarginX: 86,
      rightMarginX: 746,
      lineHeight: 35,
    },
    'ruled-narrow': {
      paperBg: '#FAF9F5',
      ruleColor: 'rgba(112, 148, 194, 0.38)',
      marginColor: 'rgba(192, 70, 76, 0.5)',
      doubleLeftMargin: false,
      topHeaderY: 108,
      bottomLimitY: 1110,
      leftMarginX: 84,
      rightMarginX: 748,
      lineHeight: 30,
    },
    'ruled-wide': {
      paperBg: '#FBF9F3',
      ruleColor: 'rgba(110, 146, 194, 0.4)',
      marginColor: 'rgba(194, 72, 78, 0.52)',
      doubleLeftMargin: true,
      topHeaderY: 120,
      bottomLimitY: 1106,
      leftMarginX: 92,
      rightMarginX: 744,
      lineHeight: 42,
    },
  };

  const base = configs[template];
  const baseLineHeight = base.lineHeight;
  const scaledLineHeight = Math.max(18, Math.round(baseLineHeight * lineSpacingScale));
  const adjusted =
    camScannerMode === 'bw-scan'
      ? {
          ...base,
          topHeaderY: 54,
          leftMarginX: 46,
          rightMarginX: 774,
          baseLineHeight,
          lineHeight: scaledLineHeight,
        }
      : {
          ...base,
          baseLineHeight,
          lineHeight: scaledLineHeight,
        };
  const totalRuledRows = Math.floor((adjusted.bottomLimitY - adjusted.topHeaderY) / adjusted.lineHeight);
  return { ...adjusted, totalRuledRows };
}

export interface InkColors {
  primary: string;
  heading: string;
  alpha: number;
  baseThickness: number;
}

export function getInkColors(preset: InkPreset): InkColors {
  switch (preset) {
    case 'blue-ballpoint':
      return { primary: '#193C94', heading: '#191D29', alpha: 0.86, baseThickness: 1.42 };
    case 'navy-gel':
      return { primary: '#132554', heading: '#0F172A', alpha: 0.91, baseThickness: 1.65 };
    case 'black-ink':
      return { primary: '#1B1C20', heading: '#111216', alpha: 0.89, baseThickness: 1.5 };
    case 'pencil':
      return { primary: '#494C52', heading: '#34373D', alpha: 0.74, baseThickness: 1.35 };
  }
}

export interface PaginatedPage {
  pageNumber: number;
  lines: Array<{
    visualLine: LaidOutVisualLine;
    startRowIndex: number;
  }>;
}

export interface PreparedDocumentLayout {
  geometry: PaperGeometry;
  pages: PaginatedPage[];
}

export function preparePaginatedPages(
  blocks: DocumentBlock[],
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings,
  lineOverrides: Record<string, LineOverride> = {}
): PreparedDocumentLayout {
  const geometry = getPaperGeometry(
    settings.paperTemplate,
    settings.camScannerMode,
    settings.lineSpacingScale ?? 1
  );
  const usableWidth = geometry.rightMarginX - geometry.leftMarginX - 24;
  const visualLines = layoutAssignmentLines(
    blocks,
    glyphs,
    calibration,
    settings,
    usableWidth,
    geometry.lineHeight,
    lineOverrides,
    geometry.baseLineHeight
  );

  const pages: PaginatedPage[] = [];
  let currentLines: PaginatedPage['lines'] = [];
  let rowCursor = 0;

  for (const line of visualLines) {
    // skip blank lines right at the top of a new page
    if (rowCursor === 0 && line.box.items.length === 0) {
      continue;
    }

    if (rowCursor + line.ruledSpan > geometry.totalRuledRows && currentLines.length > 0) {
      pages.push({ pageNumber: pages.length + 1, lines: currentLines });
      currentLines = [];
      rowCursor = 0;
      if (line.box.items.length === 0) continue;
    }

    currentLines.push({ visualLine: line, startRowIndex: rowCursor });
    rowCursor += line.ruledSpan;
  }

  if (currentLines.length > 0 || pages.length === 0) {
    pages.push({ pageNumber: pages.length + 1, lines: currentLines });
  }

  return { geometry, pages };
}

function drawRuledPaperBackground(
  ctx: CanvasRenderingContext2D,
  geometry: PaperGeometry,
  settings: RealismSettings,
  pageNumber: number
): void {
  const w = PAGE_LOGICAL_WIDTH;
  const h = PAGE_LOGICAL_HEIGHT;

  const isBwScan = settings.camScannerMode === 'bw-scan';

  // base paper tone (plain white in B&W scan mode)
  ctx.fillStyle = isBwScan ? '#FFFFFF' : geometry.paperBg;
  ctx.fillRect(0, 0, w, h);

  // subtle warm lighting & fiber grain when realistic paper overlay is enabled
  if (settings.paperRealismOverlay && !isBwScan) {
    const lightGrad = ctx.createLinearGradient(0, 0, w, h);
    lightGrad.addColorStop(0, 'rgba(255, 253, 248, 0.45)');
    lightGrad.addColorStop(0.55, 'rgba(248, 244, 234, 0.05)');
    lightGrad.addColorStop(1, 'rgba(218, 209, 192, 0.24)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, w, h);

    // subtle paper texture flecks
    const grainRand = createSeededRandom(settings.randomSeed + pageNumber * 509);
    ctx.fillStyle = 'rgba(130, 118, 98, 0.032)';
    for (let i = 0; i < 650; i++) {
      const gx = grainRand() * w;
      const gy = grainRand() * h;
      const gw = 1 + grainRand() * 2.2;
      ctx.fillRect(gx, gy, gw, 1);
    }

    // very soft binder-side subtle shadow along far left edge
    const edgeGrad = ctx.createLinearGradient(0, 0, 26, 0);
    edgeGrad.addColorStop(0, 'rgba(120, 108, 90, 0.11)');
    edgeGrad.addColorStop(1, 'rgba(120, 108, 90, 0)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 26, h);
  }

  // B&W scan mode is completely blank paper: no Urdu/ruled lines and no margin lines anywhere
  if (isBwScan) {
    return;
  }

  // top double horizontal header rule (classic assignment / register sheet look)
  ctx.strokeStyle = geometry.marginColor;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, geometry.topHeaderY);
  ctx.lineTo(w, geometry.topHeaderY);
  ctx.stroke();

  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, geometry.topHeaderY - 4);
  ctx.lineTo(w, geometry.topHeaderY - 4);
  ctx.stroke();

  // horizontal ruled notebook lines across the writing body
  ctx.strokeStyle = geometry.ruleColor;
  ctx.lineWidth = 1.0;
  for (let row = 1; row <= geometry.totalRuledRows; row++) {
    const y = geometry.topHeaderY + row * geometry.lineHeight;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // vertical margin lines on BOTH sides (left and right!)
  ctx.strokeStyle = geometry.marginColor;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(geometry.leftMarginX, 0);
  ctx.lineTo(geometry.leftMarginX, h);
  ctx.stroke();

  if (geometry.doubleLeftMargin) {
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(geometry.leftMarginX - 5, 0);
    ctx.lineTo(geometry.leftMarginX - 5, h);
    ctx.stroke();
  }

  if (settings.showBothMargins) {
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(geometry.rightMarginX, 0);
    ctx.lineTo(geometry.rightMarginX, h);
    ctx.stroke();

    if (geometry.doubleLeftMargin) {
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(geometry.rightMarginX + 4.5, 0);
      ctx.lineTo(geometry.rightMarginX + 4.5, h);
      ctx.stroke();
    }
  }
}

function renderPlacedItemsOnLine(
  ctx: CanvasRenderingContext2D,
  items: PlacedItem[],
  startX: number,
  baselineY: number,
  ink: InkColors,
  settings: RealismSettings,
  wave: { phase: number; freq: number; ampPx: number },
  slantOverrideRad?: number
): void {
  const penWidth = ink.baseThickness * settings.penThickness;

  for (const item of items) {
    const color = item.useDarkInk ? ink.heading : ink.primary;

    if (item.kind === 'line') {
      const x1 = startX + item.x1;
      const x2 = startX + item.x2;
      const midX = (item.x1 + item.x2) * 0.5;
      const waveY = Math.sin(midX * wave.freq + wave.phase) * wave.ampPx;
      drawHandDrawnLine(
        ctx,
        x1,
        baselineY + item.y1 + waveY,
        x2,
        baselineY + item.y2 + waveY,
        color,
        Math.max(1.0, penWidth * item.thicknessScale * 0.85),
        item.seed,
        0.75 + settings.baselineWobble * 0.8,
        ink.alpha
      );
      continue;
    }

    // continuous human baseline wave across the horizontal length of the line
    const waveOffsetY = Math.sin(item.x * wave.freq + wave.phase) * wave.ampPx;
    const drawX = startX + item.x;
    const drawY = baselineY + item.y + waveOffsetY + item.verticalJitterPx;

    // rotate & apply true wrist-slant shear anchored on the baseline so stems lean naturally without floating
    const centerX = drawX + ((item.bounds.minX + item.bounds.maxX) * 0.5) * item.boxWidth;
    const centerY = drawY + ((item.bounds.minY + item.bounds.maxY) * 0.5) * item.boxHeight;
    const anchorY = baselineY + waveOffsetY + item.verticalJitterPx;
    const shear = Math.tan(slantOverrideRad ?? settings.handwritingSlant ?? 0.09);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.translate(centerX, anchorY);
    ctx.transform(1, 0, -shear, 1, 0, 0);
    ctx.translate(-centerX, -anchorY);
    ctx.translate(centerX, centerY);
    ctx.rotate(item.rotationRad);
    ctx.translate(-centerX, -centerY);

    renderNormalizedStrokes(ctx, item.strokes, {
      color,
      baseLineWidth: penWidth * item.strokeWidthScale,
      originX: drawX,
      originY: drawY,
      boxWidth: item.boxWidth,
      boxHeight: item.boxHeight,
      alpha: ink.alpha,
      microJitter: 0,
      smoothing: 0,
      taperEnds: true,
      seed: item.seed,
    });

    ctx.restore();
  }
}

function drawHandwrittenHeader(
  ctx: CanvasRenderingContext2D,
  geometry: PaperGeometry,
  header: AssignmentHeader,
  pageNumber: number,
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings,
  ink: InkColors
): void {
  const layoutCtx: LayoutContext = {
    glyphs,
    calibration,
    settings,
    rand: createSeededRandom(settings.randomSeed + pageNumber * 911),
    tiltRand: createSeededRandom((settings.tiltSeed ?? 101) + pageNumber * 911),
    thicknessRand: createSeededRandom((settings.penThicknessSeed ?? 707) + pageNumber * 911),
    lastVersionByChar: new Map(),
    itemCounter: 5000 + pageNumber * 200,
  };

  const zeroWave = { phase: 0, freq: 0.01, ampPx: settings.baselineWobble * 0.6 };

  // write assignment title, subject, and student name on page 1 header region
  if (pageNumber === 1 && header.enabled) {
    const startX = geometry.leftMarginX + 14;
    if (header.title.trim()) {
      const titleBox = layoutMathNode(
        layoutCtx,
        { type: 'text', value: header.title.trim(), bold: true },
        24,
        false,
        settings.useDarkHeadingInk
      );
      const maxTitleW = geometry.rightMarginX - startX - 16;
      const scale = titleBox.width > maxTitleW ? maxTitleW / titleBox.width : 1;
      ctx.save();
      ctx.translate(startX, 62);
      ctx.scale(scale, scale);
      renderPlacedItemsOnLine(ctx, titleBox.items, 0, 0, ink, settings, zeroWave);
      ctx.restore();
    }

    const subtitleParts = [
      header.studentName.trim() ? `Name: ${header.studentName.trim()}` : '',
      header.subject.trim() ? `Subject: ${header.subject.trim()}` : '',
    ].filter(Boolean);

    if (subtitleParts.length > 0) {
      const subText = subtitleParts.join('   |   ');
      const subBox = layoutMathNode(layoutCtx, { type: 'text', value: subText }, 16.5, false, false);
      const maxSubW = geometry.rightMarginX - startX - 16;
      const scale = subBox.width > maxSubW ? maxSubW / subBox.width : 1;
      ctx.save();
      ctx.translate(startX + 4, 96);
      ctx.scale(scale, scale);
      renderPlacedItemsOnLine(ctx, subBox.items, 0, 0, ink, settings, zeroWave);
      ctx.restore();
    }
  }
}

export interface LineHitbox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isCentered: boolean;
}

function computeLineOrigin(
  visualLine: LaidOutVisualLine,
  startRowIndex: number,
  geometry: PaperGeometry,
  settings: RealismSettings
): { startX: number; baselineY: number } {
  const usableWidth = geometry.rightMarginX - geometry.leftMarginX - 24;
  const maxDrift = settings.lineStartVariation * 24;
  const baselineRow = startRowIndex + visualLine.baselineRowOffset + 1;
  const baseLineY = geometry.topHeaderY + baselineRow * geometry.lineHeight - 2.5;

  const align = visualLine.override?.align ?? (visualLine.centered ? 'center' : 'left');
  let startX: number;
  if (align === 'center') {
    const subtleDrift = visualLine.override?.align ? 0 : (visualLine.lineStartOffsetPx - maxDrift * 0.5) * 0.4;
    startX =
      geometry.leftMarginX +
      12 +
      Math.max(0, (usableWidth - visualLine.box.width) * 0.5) +
      subtleDrift;
  } else if (align === 'right') {
    startX = geometry.rightMarginX - 14 - visualLine.box.width;
  } else {
    startX = geometry.leftMarginX + 12 + visualLine.lineStartOffsetPx;
  }

  return {
    startX: startX + (visualLine.override?.offsetX ?? 0),
    baselineY: baseLineY + (visualLine.randomVerticalOffsetPx ?? 0) + (visualLine.override?.offsetY ?? 0),
  };
}

export function computePageLineHitboxes(
  page: PaginatedPage,
  geometry: PaperGeometry,
  settings: RealismSettings
): LineHitbox[] {
  const hitboxes: LineHitbox[] = [];
  for (const entry of page.lines) {
    const { visualLine, startRowIndex } = entry;
    if (visualLine.box.items.length === 0) continue;

    const { startX, baselineY } = computeLineOrigin(visualLine, startRowIndex, geometry, settings);
    const padX = 8;
    const padY = 4;
    hitboxes.push({
      id: visualLine.id,
      x: startX - padX,
      y: baselineY - visualLine.box.ascent - padY,
      width: Math.max(36, visualLine.box.width + padX * 2),
      height: Math.max(24, visualLine.box.ascent + visualLine.box.descent + padY * 2),
      isCentered: (visualLine.override?.align ?? (visualLine.centered ? 'center' : 'left')) === 'center',
    });
  }
  return hitboxes;
}

// cached 128x128 scanner grain pattern so we never loop over millions of pixels on the main thread
let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getScannerGrainCanvas(): HTMLCanvasElement {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const gctx = c.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(128, 128);
    let h = 0x9e3779b9;
    for (let i = 0; i < img.data.length; i += 4) {
      h ^= h << 13;
      h ^= h >>> 17;
      h ^= h << 5;
      const v = (h >>> 0) % 256;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 9; // ultra-subtle sensor grain
    }
    gctx.putImageData(img, 0, 0);
  }
  cachedGrainCanvas = c;
  return c;
}

// helper to get the paired reverse-side page on a 2-sided sheet (1<->2, 3<->4, etc.)
export function getReverseSidePage(pages: PaginatedPage[], pageNumber: number): PaginatedPage | undefined {
  if (pageNumber % 2 === 1) {
    return pages[pageNumber]; // page 1 -> index 1 (page 2), page 3 -> index 3 (page 4)
  }
  return pages[pageNumber - 2]; // page 2 -> index 0 (page 1), page 4 -> index 2 (page 3)
}

function renderReverseSideGhost(
  targetCtx: CanvasRenderingContext2D,
  reversePage: PaginatedPage,
  geometry: PaperGeometry,
  ink: InkColors,
  settings: RealismSettings,
  hazeIntensity: number,
  dpr: number
): void {
  const ghostCanvas = document.createElement('canvas');
  ghostCanvas.width = PAGE_LOGICAL_WIDTH * dpr;
  ghostCanvas.height = PAGE_LOGICAL_HEIGHT * dpr;
  const gctx = ghostCanvas.getContext('2d');
  if (!gctx) return;

  gctx.save();
  gctx.scale(dpr, dpr);

  const ghostInk: InkColors = {
    primary: '#111216',
    heading: '#111216',
    alpha: 0.95,
    baseThickness: Math.max(1.5, ink.baseThickness * 1.1),
  };

  for (const entry of reversePage.lines) {
    const { visualLine, startRowIndex } = entry;
    if (visualLine.box.items.length === 0) continue;

    const { startX, baselineY } = computeLineOrigin(visualLine, startRowIndex, geometry, settings);
    const wholeLineTilt =
      visualLine.override?.lineTilt !== undefined
        ? visualLine.override.lineTilt
        : (settings.lineTilt ?? 0) + visualLine.randomLineTiltRad;

    gctx.save();
    if (Math.abs(wholeLineTilt) > 0.0005) {
      gctx.translate(startX, baselineY);
      gctx.rotate(wholeLineTilt);
      gctx.translate(-startX, -baselineY);
    }

    renderPlacedItemsOnLine(
      gctx,
      visualLine.box.items,
      startX,
      baselineY,
      ghostInk,
      settings,
      {
        phase: visualLine.wavePhase,
        freq: visualLine.waveFreq,
        ampPx: visualLine.waveAmpPx,
      },
      visualLine.override?.handwritingSlant
    );
    gctx.restore();
  }

  gctx.restore();

  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalCompositeOperation = 'multiply';
  targetCtx.filter = `blur(${(1.2 + hazeIntensity * 1.1).toFixed(1)}px)`;
  targetCtx.globalAlpha = 0.1 + hazeIntensity * 0.18;
  targetCtx.translate(ghostCanvas.width, 6 * dpr);
  targetCtx.scale(-1, 1);
  targetCtx.drawImage(ghostCanvas, 0, 0);
  targetCtx.restore();
}

// GPU-accelerated CamScanner post-processing + hazy paper & stray marks
function applyCamScannerEffect(
  canvas: HTMLCanvasElement,
  mode: CamScannerMode,
  hazeIntensity: number,
  seed: number
): void {
  if (mode === 'off' && hazeIntensity <= 0.01) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // snapshot current page onto a lightweight scratch canvas to apply GPU filter cleanly
  const snapshot = document.createElement('canvas');
  snapshot.width = w;
  snapshot.height = h;
  const sctx = snapshot.getContext('2d');
  if (!sctx) return;
  sctx.drawImage(canvas, 0, 0);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // 1. Base scan contrast & slight camera focus softness when haze is enabled
  const softBlur = hazeIntensity > 0.1 ? (hazeIntensity * 0.45).toFixed(2) : '0';
  if (mode === 'bw-scan') {
    ctx.filter = `grayscale(1) contrast(1.24) brightness(1.02) blur(${softBlur}px)`;
  } else if (mode === 'magic-color') {
    ctx.filter = `contrast(1.16) brightness(1.03) saturate(1.15) blur(${softBlur}px)`;
  } else {
    ctx.filter = softBlur !== '0' ? `blur(${softBlur}px)` : 'none';
  }
  ctx.drawImage(snapshot, 0, 0);
  ctx.filter = 'none';

  // 2. Uneven hazy paper clouds & stray pen specks
  if (hazeIntensity > 0.02) {
    const hazeRand = createSeededRandom(seed + 991);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 6; i++) {
      const cx = w * (0.12 + hazeRand() * 0.76);
      const cy = h * (0.1 + hazeRand() * 0.8);
      const rad = Math.max(w, h) * (0.18 + hazeRand() * 0.22);
      const cloud = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      cloud.addColorStop(0, `rgba(195, 198, 206, ${(0.06 + hazeIntensity * 0.09).toFixed(3)})`);
      cloud.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, w, h);
    }

    // sparse stray pen specks & faint micro-marks across the page
    const speckCount = Math.round(14 + hazeIntensity * 28);
    ctx.fillStyle = mode === 'bw-scan' ? 'rgba(40, 42, 48, 0.35)' : 'rgba(25, 42, 92, 0.28)';
    for (let i = 0; i < speckCount; i++) {
      const sx = hazeRand() * w;
      const sy = hazeRand() * h;
      const sr = 0.6 + hazeRand() * 1.1;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Phone-camera edge shadow & corner vignette
  const edgeStrength = 0.12 + hazeIntensity * 0.16;
  const vignette = ctx.createRadialGradient(
    w * 0.46,
    h * 0.42,
    w * 0.24,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.76
  );
  vignette.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vignette.addColorStop(0.7, `rgba(215, 218, 226, ${(0.04 + hazeIntensity * 0.06).toFixed(3)})`);
  vignette.addColorStop(1, `rgba(120, 126, 138, ${edgeStrength.toFixed(3)})`);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // 4. Subtle scanner sensor grain
  const pattern = ctx.createPattern(getScannerGrainCanvas(), 'repeat');
  if (pattern) {
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

export function renderPageToCanvas(
  canvas: HTMLCanvasElement,
  page: PaginatedPage,
  geometry: PaperGeometry,
  header: AssignmentHeader,
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings,
  dpr = 2,
  reversePage?: PaginatedPage
): void {
  canvas.width = PAGE_LOGICAL_WIDTH * dpr;
  canvas.height = PAGE_LOGICAL_HEIGHT * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  drawRuledPaperBackground(ctx, geometry, settings, page.pageNumber);

  const ink = getInkColors(settings.inkPreset);
  const haze = settings.scanHazeIntensity ?? 0;

  // draw paired reverse-side page ink behind current page (page 1 <-> page 2, 3 <-> 4, etc.)
  if (haze > 0.02 && reversePage) {
    renderReverseSideGhost(ctx, reversePage, geometry, ink, settings, haze, dpr);
  }

  for (const entry of page.lines) {
    const { visualLine, startRowIndex } = entry;
    if (visualLine.box.items.length === 0) continue;

    const { startX, baselineY } = computeLineOrigin(visualLine, startRowIndex, geometry, settings);
    const lineInk = visualLine.override?.inkPreset
      ? getInkColors(visualLine.override.inkPreset)
      : ink;
    const wholeLineTilt =
      visualLine.override?.lineTilt !== undefined
        ? visualLine.override.lineTilt
        : (settings.lineTilt ?? 0) + visualLine.randomLineTiltRad;

    ctx.save();
    if (Math.abs(wholeLineTilt) > 0.0005) {
      ctx.translate(startX, baselineY);
      ctx.rotate(wholeLineTilt);
      ctx.translate(-startX, -baselineY);
    }

    renderPlacedItemsOnLine(
      ctx,
      visualLine.box.items,
      startX,
      baselineY,
      lineInk,
      settings,
      {
        phase: visualLine.wavePhase,
        freq: visualLine.waveFreq,
        ampPx: visualLine.waveAmpPx,
      },
      visualLine.override?.handwritingSlant
    );
    ctx.restore();
  }

  ctx.restore();

  const scanMode = settings.camScannerMode ?? 'off';
  if (scanMode !== 'off' || haze > 0.01) {
    applyCamScannerEffect(canvas, scanMode, haze, settings.randomSeed + page.pageNumber * 409);
  }
}

export function downloadSinglePagePng(
  page: PaginatedPage,
  geometry: PaperGeometry,
  header: AssignmentHeader,
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings,
  reversePage?: PaginatedPage
): void {
  const offscreen = document.createElement('canvas');
  renderPageToCanvas(offscreen, page, geometry, header, glyphs, calibration, settings, 2.5, reversePage);
  const url = offscreen.toDataURL('image/png');
  const link = document.createElement('a');
  const slug = (header.title || 'assignment').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  link.download = `${slug}-page-${page.pageNumber}.png`;
  link.href = url;
  link.click();
}

export function exportAllPagesToPdf(
  prepared: PreparedDocumentLayout,
  header: AssignmentHeader,
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings
): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const offscreen = document.createElement('canvas');

  prepared.pages.forEach((page, idx) => {
    if (idx > 0) pdf.addPage();
    const reversePage = getReverseSidePage(prepared.pages, page.pageNumber);
    renderPageToCanvas(offscreen, page, prepared.geometry, header, glyphs, calibration, settings, 2.5, reversePage);
    const imgData = offscreen.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  });

  const slug = (header.title || 'handwritten-assignment')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  pdf.save(`${slug}.pdf`);
}
