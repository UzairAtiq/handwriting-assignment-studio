import type { GlyphBounds, Stroke, StrokePoint } from '../types/handwriting';

// deterministic PRNG (mulberry32) so re-renders stay crisp until the user changes the seed
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// approximate Gaussian in [-1, 1] via average of three uniforms
export function randomGaussian(rand: () => number): number {
  return (rand() + rand() + rand()) / 1.5 - 1;
}

export function computeGlyphBounds(strokes: Stroke[]): GlyphBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let hasPoints = false;

  for (const stroke of strokes) {
    for (const pt of stroke.points) {
      hasPoints = true;
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!hasPoints) {
    return null;
  }

  return { minX, maxX, minY, maxY };
}

// build a quick, subtle procedural variation of a stroke array for fallback variants 1..4
export function perturbStrokesForVariant(strokes: Stroke[], seed: number): Stroke[] {
  const rand = createSeededRandom(seed);
  const slant = (rand() - 0.5) * 0.06;
  const scaleX = 1 + (rand() - 0.5) * 0.07;
  const scaleY = 1 + (rand() - 0.5) * 0.06;
  const shiftX = (rand() - 0.5) * 0.025;
  const shiftY = (rand() - 0.5) * 0.02;

  return strokes.map((stroke) => {
    const strokeDriftX = (rand() - 0.5) * 0.015;
    const strokeDriftY = (rand() - 0.5) * 0.015;
    return {
      ...stroke,
      points: stroke.points.map((pt, idx) => {
        const cx = pt.x - 0.5;
        const cy = pt.y - 0.6;
        const wave = Math.sin(idx * 0.8 + seed) * 0.005;
        return {
          ...pt,
          x: 0.5 + cx * scaleX + cy * slant + shiftX + strokeDriftX + wave,
          y: 0.6 + cy * scaleY + shiftY + strokeDriftY + (rand() - 0.5) * 0.006,
        };
      }),
    };
  });
}

export interface StrokeRenderOptions {
  color: string;
  baseLineWidth: number;
  // transform from normalized [0,1] glyph box into target canvas space
  originX: number;
  originY: number;
  boxWidth: number;
  boxHeight: number;
  // optional slight ink opacity variation for ballpoint/pencil feel
  alpha?: number;
  // smooth low-frequency organic shape variation (0 for exact draw preview)
  microJitter?: number;
  // 0..1 mouse/trackpad stroke smoothing (Laplacian curve smoothing)
  smoothing?: number;
  // enable tapered pen touch-down and lift-off at stroke ends
  taperEnds?: boolean;
  seed?: number;
}

// smooth jagged mouse/trackpad points while preserving start and end anchors
function smoothStrokePoints(
  pts: Array<{ x: number; y: number; t: number; p?: number }>,
  smoothing: number
): Array<{ x: number; y: number; t: number; p?: number }> {
  if (smoothing <= 0.02 || pts.length < 4) return pts;
  const passes = smoothing > 0.7 ? 3 : smoothing > 0.35 ? 2 : 1;
  const weight = Math.min(0.46, smoothing * 0.44);
  let current = pts;

  for (let pass = 0; pass < passes; pass++) {
    const next = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      const prev = current[i - 1];
      const curr = current[i];
      const nxt = current[i + 1];
      next.push({
        x: curr.x * (1 - weight) + (prev.x + nxt.x) * 0.5 * weight,
        y: curr.y * (1 - weight) + (prev.y + nxt.y) * 0.5 * weight,
        t: curr.t,
        p: curr.p,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }

  return current;
}

// draw normalized strokes smoothly onto a 2D canvas with velocity-sensitive pen width and natural ink taper
export function renderNormalizedStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  options: StrokeRenderOptions
): void {
  const {
    color,
    baseLineWidth,
    originX,
    originY,
    boxWidth,
    boxHeight,
    alpha = 0.94,
    microJitter = 0,
    smoothing = 0.55,
    taperEnds = true,
    seed = 1,
  } = options;

  if (strokes.length === 0) return;

  const rand = microJitter > 0 ? createSeededRandom(seed) : null;
  const wavePhaseX = rand ? rand() * Math.PI * 2 : 0;
  const wavePhaseY = rand ? rand() * Math.PI * 2 : 0;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;

  const mapPoint = (pt: StrokePoint, idx: number, total: number): { x: number; y: number; t: number; p?: number } => {
    // smooth low-frequency organic curve warp so each character instance looks subtly unique without shakiness
    const progress = total > 1 ? idx / (total - 1) : 0;
    const jx = microJitter > 0 ? Math.sin(progress * Math.PI * 1.5 + wavePhaseX) * microJitter * 0.75 : 0;
    const jy = microJitter > 0 ? Math.cos(progress * Math.PI * 1.5 + wavePhaseY) * microJitter * 0.75 : 0;
    return {
      x: originX + pt.x * boxWidth + jx,
      y: originY + pt.y * boxHeight + jy,
      t: pt.t,
      p: pt.p,
    };
  };

  for (const stroke of strokes) {
    const rawPts = stroke.points;
    if (rawPts.length === 0) continue;

    const strokeScale = stroke.baseWidth ? stroke.baseWidth : 1;
    const widthBase = Math.max(0.75, baseLineWidth * strokeScale);

    // single tap / dot (e.g., dot of i, period, colon, division dots)
    if (rawPts.length === 1) {
      const p = mapPoint(rawPts[0], 0, 1);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.1, widthBase * 0.68), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    const mapped = rawPts.map((pt, idx) => mapPoint(pt, idx, rawPts.length));
    const pts = smoothStrokePoints(mapped, smoothing);

    // if only 2 points, draw clean line segment
    if (pts.length === 2) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = widthBase;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      continue;
    }

    // quadratic midpoint smoothing with velocity-based width, downstroke pressure, ink pooling, and paper-fiber bleed
    let prevMidX = pts[0].x;
    let prevMidY = pts[0].y;
    let prevWidth = widthBase * (taperEnds ? 0.78 : 0.92);

    // subtle ink-bleed halo pass on paper (only when taperEnds is enabled on the sheet)
    if (taperEnds) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.18;
      ctx.lineWidth = widthBase * 1.58;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();

      // subtle pen touch-down and lift-off ink pools at stroke ends
      ctx.globalAlpha = alpha * 0.42;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, Math.max(0.75, widthBase * 0.48), 0, Math.PI * 2);
      ctx.fill();

      const endPt = pts[pts.length - 1];
      ctx.globalAlpha = alpha * 0.28;
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, Math.max(0.65, widthBase * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const next = i + 1 < pts.length ? pts[i + 1] : curr;

      const midX = i === pts.length - 1 ? curr.x : (curr.x + next.x) * 0.5;
      const midY = i === pts.length - 1 ? curr.y : (curr.y + next.y) * 0.5;

      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy);
      const dt = Math.max(1, curr.t - prev.t);
      const velocity = dist / dt;

      // faster pen movement produces thinner strokes & lighter ballpoint ink
      const velocityFactor = Math.max(0.68, Math.min(1.22, 1.15 - velocity * 0.16));
      // natural wrist physics: downstrokes (dy > 0) carry noticeably firmer pressure than upstrokes
      const verticalDir = dist > 0.01 ? dy / dist : 0;
      const downstrokeFactor = 1 + verticalDir * 0.17;
      const pressureFactor = curr.p !== undefined && curr.p > 0 ? 0.72 + curr.p * 0.55 : 1;

      // subtle ballpoint paper-tooth texture ripple along the stroke
      const paperTooth = taperEnds ? 1 + Math.sin(i * 2.7 + seed * 0.13) * 0.07 : 1;

      let endTaper = 1;
      if (taperEnds && pts.length >= 6) {
        const u = i / (pts.length - 1);
        if (u < 0.14) endTaper = 0.7 + (u / 0.14) * 0.3;
        else if (u > 0.84) endTaper = 0.66 + ((1 - u) / 0.16) * 0.34;
      }

      const targetWidth = widthBase * velocityFactor * downstrokeFactor * pressureFactor * endTaper * paperTooth;
      const smoothWidth = prevWidth * 0.58 + targetWidth * 0.42;

      const toothAlpha = taperEnds ? 1 - Math.max(0, Math.sin(i * 3.1 + seed * 0.07)) * 0.12 : 1;
      const inkDensity = Math.max(0.72, Math.min(1.05, 1.0 - velocity * 0.07 + verticalDir * 0.06)) * toothAlpha;
      ctx.globalAlpha = alpha * inkDensity * (0.88 + 0.12 * endTaper);
      ctx.lineWidth = smoothWidth;
      ctx.beginPath();
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
      ctx.stroke();

      prevMidX = midX;
      prevMidY = midY;
      prevWidth = smoothWidth;
    }
  }

  ctx.restore();
}

// helper to render a wobbly hand-drawn straight line (for fraction bars, sqrt vinculum, underlines, boxes)
export function drawHandDrawnLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth: number,
  seed: number,
  wobblePx = 1.1,
  alpha = 0.92
): void {
  const rand = createSeededRandom(seed);
  const length = Math.hypot(x2 - x1, y2 - y1);
  const segments = Math.max(3, Math.min(16, Math.ceil(length / 18)));

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const pts: Array<{ x: number; y: number }> = [];
  const perpX = length > 0 ? -(y2 - y1) / length : 0;
  const perpY = length > 0 ? (x2 - x1) / length : 1;
  // subtle natural arc across the stroke
  const arch = (rand() - 0.5) * wobblePx * 1.4;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const archOffset = Math.sin(t * Math.PI) * arch;
    const jitter = (rand() - 0.5) * wobblePx;
    const offset = archOffset + jitter;
    pts.push({
      x: x1 + (x2 - x1) * t + perpX * offset,
      y: y1 + (y2 - y1) * t + perpY * offset,
    });
  }

  // soft paper-fiber bleed halo
  ctx.globalAlpha = alpha * 0.16;
  ctx.lineWidth = lineWidth * 1.52;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.stroke();

  // core pen stroke
  ctx.globalAlpha = alpha * 0.92;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  // subtle pen touch-down dot
  ctx.globalAlpha = alpha * 0.35;
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y, Math.max(0.65, lineWidth * 0.44), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
