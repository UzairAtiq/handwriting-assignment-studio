import type { ScriptCalibration, StoredGlyph, Stroke, GlyphBounds } from '../types/handwriting';
import type { DocumentBlock, InlineSegment, MathNode } from '../types/math-ast';
import type { AssignmentHeader, LineOverride, RealismSettings } from '../types/page-settings';
import { CHARACTER_BY_KEY, DRAWING_GUIDES } from '../data/character-catalog';
import { getFallbackGlyphVariant } from '../data/default-strokes';
import { createSeededRandom, randomGaussian } from './stroke-utils';

export interface PlacedGlyphItem {
  kind: 'glyph';
  charKey: string;
  strokes: Stroke[];
  bounds: GlyphBounds;
  // left edge of glyph's drawn strokes in box space
  x: number;
  // baseline offset relative to the box's y=0 baseline
  y: number;
  // target glyph box size in px
  boxWidth: number;
  boxHeight: number;
  // natural handwriting variation per character
  rotationRad: number;
  verticalJitterPx: number;
  strokeWidthScale: number;
  useDarkInk?: boolean;
  isFallback: boolean;
  seed: number;
}

export interface PlacedLineItem {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessScale: number;
  useDarkInk?: boolean;
  seed: number;
}

export type PlacedItem = PlacedGlyphItem | PlacedLineItem;

export interface LayoutBox {
  width: number;
  ascent: number;
  descent: number;
  items: PlacedItem[];
}

export interface LaidOutVisualLine {
  // deterministic line id (e.g. b0-l0) for selection, styling, and dragging on the sheet
  id: string;
  // number of ruled notebook lines this visual row occupies (1 for text, 2-3 for tall fractions/integrals)
  ruledSpan: number;
  // which ruled row index within the span holds the main baseline (0-based from top of span)
  baselineRowOffset: number;
  // horizontal offset from left margin (guaranteed distinct from previous line!)
  lineStartOffsetPx: number;
  // whether centered (e.g. standalone display equation)
  centered: boolean;
  // heading lines can optionally use darker ink
  isHeading: boolean;
  // continuous baseline wave phase & amplitude so human writing gently rises and falls
  wavePhase: number;
  waveFreq: number;
  waveAmpPx: number;
  // subtle randomized tilt angle for this entire line
  randomLineTiltRad: number;
  // subtle randomized vertical spacing offset for this line
  randomVerticalOffsetPx: number;
  // optional user overrides for this specific line (bold, size, align, drag position, etc.)
  override?: LineOverride;
  // the laid out box contents
  box: LayoutBox;
}

export interface LayoutContext {
  glyphs: Record<string, StoredGlyph>;
  calibration: ScriptCalibration;
  settings: RealismSettings;
  rand: () => number;
  tiltRand: () => number;
  thicknessRand: () => number;
  // anti-repeat memory so the exact same version (1..4) is never picked twice consecutively for a character
  lastVersionByChar: Map<string, number>;
  itemCounter: number;
}

function pickGlyphStrokes(
  ctx: LayoutContext,
  charKey: string
): { strokes: Stroke[]; bounds: GlyphBounds; isFallback: boolean } | null {
  const stored = ctx.glyphs[charKey];
  const userVersions: Array<{ version: 1 | 2 | 3 | 4; strokes: Stroke[]; bounds: GlyphBounds }> = [];

  if (stored) {
    for (const v of [1, 2, 3, 4] as const) {
      const variant = stored.variants[v];
      if (variant && variant.strokes.length > 0 && variant.bounds) {
        userVersions.push({ version: v, strokes: variant.strokes, bounds: variant.bounds });
      }
    }
  }

  if (userVersions.length > 0) {
    const last = ctx.lastVersionByChar.get(charKey);
    const candidates =
      userVersions.length > 1 && last !== undefined
        ? userVersions.filter((item) => item.version !== last)
        : userVersions;
    const chosen = candidates[Math.floor(ctx.rand() * candidates.length)];
    ctx.lastVersionByChar.set(charKey, chosen.version);
    return { strokes: chosen.strokes, bounds: chosen.bounds, isFallback: false };
  }

  if (!ctx.settings.useFallbackForUndrawn) {
    return null;
  }

  // pick from 4 procedurally varied fallback handwriting versions, avoiding immediate repeats
  const last = ctx.lastVersionByChar.get(charKey);
  const allVersions: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
  const pool = last !== undefined ? allVersions.filter((v) => v !== last) : allVersions;
  const chosenVersion = pool[Math.floor(ctx.rand() * pool.length)];
  ctx.lastVersionByChar.set(charKey, chosenVersion);

  const fallback = getFallbackGlyphVariant(charKey, chosenVersion);
  if (!fallback || !fallback.bounds) return null;
  return { strokes: fallback.strokes, bounds: fallback.bounds, isFallback: true };
}

function shiftBoxItems(items: PlacedItem[], dx: number, dy: number): PlacedItem[] {
  return items.map((item) => {
    if (item.kind === 'glyph') {
      return { ...item, x: item.x + dx, y: item.y + dy };
    }
    return { ...item, x1: item.x1 + dx, y1: item.y1 + dy, x2: item.x2 + dx, y2: item.y2 + dy };
  });
}

// build a single character box aligned cleanly to y=0 baseline
function layoutSingleGlyph(
  ctx: LayoutContext,
  charKey: string,
  fontSize: number,
  options?: {
    bold?: boolean;
    stretchHeightPx?: number;
    useDarkInk?: boolean;
    verticalCenterY?: number;
  }
): LayoutBox {
  const picked = pickGlyphStrokes(ctx, charKey);
  const def = CHARACTER_BY_KEY[charKey];

  if (!picked) {
    // if user disabled fallbacks and hasn't drawn this glyph, leave a light placeholder gap
    const fallbackWidth = fontSize * (def?.defaultWidthRatio ?? 0.42);
    return {
      width: fallbackWidth,
      ascent: fontSize * 0.65,
      descent: fontSize * 0.22,
      items: [],
    };
  }

  const { strokes, bounds, isFallback } = picked;
  const tiltFactor = ctx.settings.characterTiltVariation;
  const wobbleFactor = ctx.settings.baselineWobble;

  // subtle natural size micro-variation per character (steady, not erratic)
  const sizeMicroJitter = 1 + randomGaussian(ctx.rand) * 0.02 * tiltFactor;
  const boxHeight = (options?.stretchHeightPx ?? fontSize * 1.36) * sizeMicroJitter;
  // slightly condense horizontal width of mouse-drawn boxes so letters have natural penmanship proportions
  const widthCondense = options?.stretchHeightPx ? 1.0 : 0.86;
  const boxWidth = fontSize * 1.36 * widthCondense * sizeMicroJitter;

  // measure horizontal span of actual ink inside the [0,1] square
  const rawSpanX = Math.max(0.08, bounds.maxX - bounds.minX);
  const drawnWidthPx = rawSpanX * boxWidth;
  // tight natural penmanship side-bearings so letters in a word flow together instead of looking stamped
  const minPad = charKey === '.' || charKey === ',' || charKey === "'" ? fontSize * 0.045 : fontSize * 0.025;
  const advanceWidth = drawnWidthPx + minPad * 2;

  // align the drawing box's baseline (y=0.74) directly to layout y=0
  let yOffset = -DRAWING_GUIDES.baselineY * boxHeight;
  if (options?.verticalCenterY !== undefined) {
    const midY = (bounds.minY + bounds.maxY) * 0.5;
    yOffset = options.verticalCenterY - midY * boxHeight;
  }

  // gentle vertical variation per letter (steady human hand, not jagged)
  const verticalJitterPx = randomGaussian(ctx.rand) * fontSize * 0.028 * wobbleFactor;
  // per-character random tilt using independent tiltRand
  const rotationRad = randomGaussian(ctx.tiltRand) * 0.075 * tiltFactor;
  const thicknessJitter =
    1 + randomGaussian(ctx.thicknessRand) * 0.26 * (ctx.settings.penThicknessVariation ?? 0);

  const glyphOriginX = minPad - bounds.minX * boxWidth;
  const ascent = Math.max(fontSize * 0.35, -(yOffset + bounds.minY * boxHeight));
  const descent = Math.max(fontSize * 0.08, yOffset + bounds.maxY * boxHeight);

  const item: PlacedGlyphItem = {
    kind: 'glyph',
    charKey,
    strokes,
    bounds,
    x: glyphOriginX,
    y: yOffset,
    boxWidth,
    boxHeight,
    rotationRad,
    verticalJitterPx,
    strokeWidthScale: (options?.bold ? 1.24 : 1.0) * Math.max(0.62, thicknessJitter),
    useDarkInk: options?.useDarkInk,
    isFallback,
    seed: ++ctx.itemCounter * 1013 + ctx.settings.randomSeed,
  };

  return {
    width: advanceWidth,
    ascent,
    descent,
    items: [item],
  };
}

// compute organically varied inter-character gap so no two letter gaps look mechanically equal
function nextLetterGap(ctx: LayoutContext, fontSize: number, extraOperatorPad = 0): number {
  const baseGap = fontSize * ctx.settings.baseLetterSpacing + extraOperatorPad;
  const variation = ctx.settings.letterSpacingVariation;
  // asymmetric organic spacing jitter (some pairs slightly tucked, others slightly wider)
  const jitter = randomGaussian(ctx.rand) * fontSize * 0.072 * variation;
  return Math.max(-fontSize * 0.055, baseGap + jitter);
}

function nextWordSpace(ctx: LayoutContext, fontSize: number): number {
  const variation = ctx.settings.letterSpacingVariation;
  const jitter = randomGaussian(ctx.rand) * fontSize * 0.13 * variation;
  return Math.max(fontSize * 0.28, fontSize * 0.44 + jitter);
}

// inspect whether a simple script node matches one of our user-drawn dedicated script glyphs (^2, ^3, ^n, _1, etc.)
function detectDedicatedScriptKey(kind: 'sup' | 'sub', node: MathNode): string | null {
  const prefix = kind === 'sup' ? '^' : '_';
  if (node.type === 'text') {
    const key = `${prefix}${node.value}`;
    return CHARACTER_BY_KEY[key] ? key : null;
  }
  if (node.type === 'seq' && node.items.length === 2) {
    const [a, b] = node.items;
    if (a.type === 'symbol' && a.charKey === '-' && b.type === 'text' && b.value === '1' && kind === 'sup') {
      return '^-1';
    }
  }
  return null;
}

function hasUserDrawnVariant(ctx: LayoutContext, charKey: string): boolean {
  const stored = ctx.glyphs[charKey];
  if (!stored) return false;
  return ([1, 2, 3, 4] as const).some((v) => {
    const entry = stored.variants[v];
    return Boolean(entry && entry.strokes.length > 0);
  });
}

// combine boxes horizontally with varied organic spacing
function hstackBoxes(
  ctx: LayoutContext,
  boxes: LayoutBox[],
  fontSize: number,
  extraGap = 0
): LayoutBox {
  let cursorX = 0;
  let maxAscent = fontSize * 0.4;
  let maxDescent = fontSize * 0.12;
  const items: PlacedItem[] = [];

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (i > 0) {
      cursorX += nextLetterGap(ctx, fontSize, extraGap);
    }
    items.push(...shiftBoxItems(b.items, cursorX, 0));
    cursorX += b.width;
    if (b.ascent > maxAscent) maxAscent = b.ascent;
    if (b.descent > maxDescent) maxDescent = b.descent;
  }

  return { width: cursorX, ascent: maxAscent, descent: maxDescent, items };
}

export function layoutMathNode(
  ctx: LayoutContext,
  node: MathNode,
  fontSize: number,
  displayStyle: boolean,
  useDarkInk = false
): LayoutBox {
  switch (node.type) {
    case 'space':
      return {
        width: fontSize * node.widthEm,
        ascent: fontSize * 0.3,
        descent: fontSize * 0.1,
        items: [],
      };

    case 'text': {
      const boxes: LayoutBox[] = [];
      for (const ch of node.value) {
        if (ch === ' ') {
          boxes.push({
            width: nextWordSpace(ctx, fontSize),
            ascent: fontSize * 0.3,
            descent: fontSize * 0.1,
            items: [],
          });
        } else {
          boxes.push(layoutSingleGlyph(ctx, ch, fontSize, { bold: node.bold, useDarkInk }));
        }
      }
      return hstackBoxes(ctx, boxes, fontSize);
    }

    case 'symbol': {
      const binaryOps = '+-=<>×÷≠≈≤≥±→⇒∈';
      const isBinary = binaryOps.includes(node.charKey);
      const pad = isBinary ? fontSize * 0.14 : 0;
      const g = layoutSingleGlyph(ctx, node.charKey, fontSize, { useDarkInk });
      if (pad === 0) return g;
      return {
        width: g.width + pad * 2,
        ascent: g.ascent,
        descent: g.descent,
        items: shiftBoxItems(g.items, pad, 0),
      };
    }

    case 'seq': {
      const childBoxes = node.items.map((child) =>
        layoutMathNode(ctx, child, fontSize, displayStyle, useDarkInk)
      );
      return hstackBoxes(ctx, childBoxes, fontSize);
    }

    case 'frac': {
      const subSize = fontSize * (displayStyle ? 0.84 : 0.72);
      const numBox = layoutMathNode(ctx, node.numerator, subSize, false, useDarkInk);
      const denBox = layoutMathNode(ctx, node.denominator, subSize, false, useDarkInk);

      const barPadX = fontSize * 0.16;
      const innerWidth = Math.max(numBox.width, denBox.width);
      const totalWidth = innerWidth + barPadX * 2;
      // center fraction bar at optical math axis (~32% above baseline)
      const axisY = -fontSize * 0.3;
      const gapAboveBar = fontSize * 0.14;
      const gapBelowBar = fontSize * 0.16;

      const numX = (totalWidth - numBox.width) / 2;
      const numY = axisY - gapAboveBar - numBox.descent;
      const denX = (totalWidth - denBox.width) / 2;
      const denY = axisY + gapBelowBar + denBox.ascent;

      const barItem: PlacedLineItem = {
        kind: 'line',
        x1: fontSize * 0.04,
        y1: axisY,
        x2: totalWidth - fontSize * 0.04,
        y2: axisY,
        thicknessScale: 0.95,
        useDarkInk,
        seed: ++ctx.itemCounter * 2029 + ctx.settings.randomSeed,
      };

      const ascent = Math.max(fontSize * 0.65, -(numY - numBox.ascent));
      const descent = Math.max(fontSize * 0.3, denY + denBox.descent);

      return {
        width: totalWidth + fontSize * 0.12,
        ascent,
        descent,
        items: [
          ...shiftBoxItems(numBox.items, numX + fontSize * 0.06, numY),
          { ...barItem, x1: barItem.x1 + fontSize * 0.06, x2: barItem.x2 + fontSize * 0.06 },
          ...shiftBoxItems(denBox.items, denX + fontSize * 0.06, denY),
        ],
      };
    }

    case 'script': {
      const baseBox = layoutMathNode(ctx, node.base, fontSize, displayStyle, useDarkInk);
      const { calibration } = ctx;
      const horizGap = fontSize * calibration.scriptHorizontalGap;

      let supBox: LayoutBox | null = null;
      let subBox: LayoutBox | null = null;

      if (node.sup) {
        const dedicated = detectDedicatedScriptKey('sup', node.sup);
        if (dedicated && hasUserDrawnVariant(ctx, dedicated)) {
          // user explicitly drew this superscript glyph (e.g., ², ³, ⁿ) in their own height/style
          supBox = layoutSingleGlyph(ctx, dedicated, fontSize, { useDarkInk });
        } else {
          const supSize = fontSize * calibration.superscriptScale;
          supBox = layoutMathNode(ctx, node.sup, supSize, false, useDarkInk);
        }
      }

      if (node.sub) {
        const dedicated = detectDedicatedScriptKey('sub', node.sub);
        if (dedicated && hasUserDrawnVariant(ctx, dedicated)) {
          subBox = layoutSingleGlyph(ctx, dedicated, fontSize, { useDarkInk });
        } else {
          const subSize = fontSize * calibration.subscriptScale;
          subBox = layoutMathNode(ctx, node.sub, subSize, false, useDarkInk);
        }
      }

      const items: PlacedItem[] = [...baseBox.items];
      let scriptWidth = 0;
      let ascent = baseBox.ascent;
      let descent = baseBox.descent;
      const scriptX = baseBox.width + horizGap;

      if (supBox) {
        const dedicated = node.sup ? detectDedicatedScriptKey('sup', node.sup) : null;
        const usesDedicated = Boolean(dedicated && hasUserDrawnVariant(ctx, dedicated));
        // if using dedicated glyph, its own strokes are already positioned high in the drawing box;
        // otherwise shift upward using the user's calibrated rise + adapt to tall bases (like \left[...\right]_0^\pi)
        const tallBaseBoost = Math.max(0, baseBox.ascent - fontSize * 0.72);
        const supY = usesDedicated ? -tallBaseBoost : -(fontSize * calibration.superscriptRise + tallBaseBoost);
        items.push(...shiftBoxItems(supBox.items, scriptX, supY));
        scriptWidth = Math.max(scriptWidth, supBox.width);
        ascent = Math.max(ascent, -supY + supBox.ascent);
      }

      if (subBox) {
        const dedicated = node.sub ? detectDedicatedScriptKey('sub', node.sub) : null;
        const usesDedicated = Boolean(dedicated && hasUserDrawnVariant(ctx, dedicated));
        const tallBaseDrop = Math.max(0, baseBox.descent - fontSize * 0.25);
        const subY = usesDedicated ? tallBaseDrop : fontSize * calibration.subscriptDrop + tallBaseDrop;
        items.push(...shiftBoxItems(subBox.items, scriptX, subY));
        scriptWidth = Math.max(scriptWidth, subBox.width);
        descent = Math.max(descent, subY + subBox.descent);
      }

      return {
        width: scriptX + scriptWidth + fontSize * 0.04,
        ascent,
        descent,
        items,
      };
    }

    case 'sqrt': {
      const bodyBox = layoutMathNode(ctx, node.body, fontSize, displayStyle, useDarkInk);
      const topBarPad = fontSize * 0.14;
      const roofY = -(bodyBox.ascent + topBarPad);
      const radicalHeight = Math.max(fontSize * 1.15, bodyBox.ascent + bodyBox.descent + topBarPad * 1.8);

      let indexBox: LayoutBox | null = null;
      let indexWidth = 0;
      if (node.index) {
        indexBox = layoutMathNode(ctx, node.index, fontSize * 0.52, false, useDarkInk);
        indexWidth = indexBox.width * 0.75;
      }

      const items: PlacedItem[] = [];
      let checkWidth = fontSize * 0.52;
      const padRight = fontSize * 0.14;
      const bodyStartX = indexWidth + checkWidth + fontSize * 0.04;
      const totalWidth = bodyStartX + bodyBox.width + padRight;

      // if user drew √, stretch their own drawn roof over the expression so the body sits INSIDE their root
      const pickedRoot = hasUserDrawnVariant(ctx, '√') ? pickGlyphStrokes(ctx, '√') : null;
      if (pickedRoot && pickedRoot.bounds) {
        const { strokes, bounds } = pickedRoot;
        const spanX = Math.max(0.12, bounds.maxX - bounds.minX);
        const spanY = Math.max(0.15, bounds.maxY - bounds.minY);

        // locate where the upward diagonal meets the horizontal roof (highest point in left/mid region)
        let peakX = bounds.minX + spanX * 0.42;
        let bestY = Infinity;
        for (const s of strokes) {
          for (const pt of s.points) {
            if (pt.x <= bounds.minX + spanX * 0.65 && pt.y < bestY) {
              bestY = pt.y;
              peakX = pt.x;
            }
          }
        }
        const splitX = Math.max(bounds.minX + spanX * 0.22, Math.min(bounds.minX + spanX * 0.55, peakX));
        const roofSpan = bounds.maxX - splitX;

        const targetCheckW = fontSize * 0.5;
        const targetRoofW = bodyBox.width + padRight + fontSize * 0.06;
        const targetTotalW = targetCheckW + targetRoofW;

        const targetTopY = roofY - fontSize * 0.04;
        const targetBottomY = Math.max(fontSize * 0.14, bodyBox.descent + fontSize * 0.06);
        const targetHeight = Math.max(radicalHeight, targetBottomY - targetTopY);

        // remap user's drawn √ strokes so V-check stays crisp and their drawn roof stretches over bodyBox
        const remappedStrokes: Stroke[] = strokes.map((s) => ({
          ...s,
          points: s.points.map((pt) => {
            let nx: number;
            if (pt.x <= splitX) {
              nx = ((pt.x - bounds.minX) / Math.max(0.05, splitX - bounds.minX)) * (targetCheckW / targetTotalW);
            } else {
              nx =
                targetCheckW / targetTotalW +
                ((pt.x - splitX) / Math.max(0.05, roofSpan)) * (targetRoofW / targetTotalW);
            }
            const ny = (pt.y - bounds.minY) / spanY;
            return { ...pt, x: nx, y: ny };
          }),
        }));

        checkWidth = targetCheckW;
        const remappedBounds = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
        items.push({
          kind: 'glyph',
          charKey: '√',
          strokes: remappedStrokes,
          bounds: remappedBounds,
          x: indexWidth,
          y: targetTopY,
          boxWidth: targetTotalW,
          boxHeight: targetHeight,
          rotationRad: 0,
          verticalJitterPx: 0,
          strokeWidthScale: 1.0,
          useDarkInk,
          isFallback: false,
          seed: ++ctx.itemCounter * 1013 + ctx.settings.randomSeed,
        });

        // only add a top bar if user's drawn √ had virtually no horizontal roof at all
        if (roofSpan < spanX * 0.12) {
          items.push({
            kind: 'line',
            x1: indexWidth + checkWidth - fontSize * 0.04,
            y1: roofY,
            x2: indexWidth + targetTotalW,
            y2: roofY,
            thicknessScale: 0.92,
            useDarkInk,
            seed: ++ctx.itemCounter * 1301 + ctx.settings.randomSeed,
          });
        }
      } else {
        // fallback natural 3-segment radical check + extending top bar
        const bottomY = Math.max(fontSize * 0.1, bodyBox.descent * 0.85);
        const midY = (roofY + bottomY) * 0.52;
        const bodyStart = indexWidth + checkWidth;
        items.push(
          {
            kind: 'line',
            x1: indexWidth + checkWidth * 0.05,
            y1: midY + fontSize * 0.08,
            x2: indexWidth + checkWidth * 0.25,
            y2: midY,
            thicknessScale: 0.95,
            useDarkInk,
            seed: ++ctx.itemCounter * 977 + ctx.settings.randomSeed,
          },
          {
            kind: 'line',
            x1: indexWidth + checkWidth * 0.25,
            y1: midY,
            x2: indexWidth + checkWidth * 0.48,
            y2: bottomY,
            thicknessScale: 1.05,
            useDarkInk,
            seed: ++ctx.itemCounter * 977 + ctx.settings.randomSeed,
          },
          {
            kind: 'line',
            x1: indexWidth + checkWidth * 0.48,
            y1: bottomY,
            x2: bodyStart - fontSize * 0.02,
            y2: roofY,
            thicknessScale: 1.0,
            useDarkInk,
            seed: ++ctx.itemCounter * 977 + ctx.settings.randomSeed,
          },
          {
            kind: 'line',
            x1: bodyStart - fontSize * 0.03,
            y1: roofY,
            x2: totalWidth - fontSize * 0.04,
            y2: roofY,
            thicknessScale: 0.92,
            useDarkInk,
            seed: ++ctx.itemCounter * 1301 + ctx.settings.randomSeed,
          }
        );
      }

      if (indexBox) {
        items.push(...shiftBoxItems(indexBox.items, 0, roofY + fontSize * 0.34));
      }

      items.push(...shiftBoxItems(bodyBox.items, indexWidth + checkWidth + fontSize * 0.04, 0));

      return {
        width: indexWidth + checkWidth + fontSize * 0.04 + bodyBox.width + padRight,
        ascent: Math.max(bodyBox.ascent + topBarPad + fontSize * 0.08, fontSize * 0.75),
        descent: Math.max(bodyBox.descent, fontSize * 0.16),
        items,
      };
    }

    case 'bigop': {
      const limitSize = fontSize * 0.6;
      const lowerBox = node.lower ? layoutMathNode(ctx, node.lower, limitSize, false, useDarkInk) : null;
      const upperBox = node.upper ? layoutMathNode(ctx, node.upper, limitSize, false, useDarkInk) : null;

      if (node.opKey === 'lim') {
        const limBox = layoutMathNode(ctx, { type: 'text', value: 'lim' }, fontSize, false, useDarkInk);
        if (!lowerBox) return limBox;

        if (displayStyle) {
          const totalWidth = Math.max(limBox.width, lowerBox.width) + fontSize * 0.16;
          const limX = (totalWidth - limBox.width) / 2;
          const lowX = (totalWidth - lowerBox.width) / 2;
          const lowY = limBox.descent + lowerBox.ascent + fontSize * 0.08;
          return {
            width: totalWidth,
            ascent: limBox.ascent,
            descent: lowY + lowerBox.descent,
            items: [
              ...shiftBoxItems(limBox.items, limX, 0),
              ...shiftBoxItems(lowerBox.items, lowX, lowY),
            ],
          };
        }

        // inline limit places lower subscript neatly to bottom-right
        const lowX = limBox.width + fontSize * 0.04;
        const lowY = fontSize * 0.22;
        return {
          width: lowX + lowerBox.width + fontSize * 0.1,
          ascent: limBox.ascent,
          descent: Math.max(limBox.descent, lowY + lowerBox.descent),
          items: [...limBox.items, ...shiftBoxItems(lowerBox.items, lowX, lowY)],
        };
      }

      // integral or summation symbol
      const opScale = displayStyle ? 1.55 : 1.18;
      const opBox = layoutSingleGlyph(ctx, node.opKey, fontSize, {
        stretchHeightPx: fontSize * 1.42 * opScale,
        verticalCenterY: -fontSize * 0.28,
        useDarkInk,
      });

      const overUnder = Boolean(node.limitsOverUnder && displayStyle);
      if (overUnder) {
        const totalWidth =
          Math.max(opBox.width, lowerBox?.width ?? 0, upperBox?.width ?? 0) + fontSize * 0.16;
        const items: PlacedItem[] = [
          ...shiftBoxItems(opBox.items, (totalWidth - opBox.width) / 2, 0),
        ];
        let ascent = opBox.ascent;
        let descent = opBox.descent;

        if (upperBox) {
          const upY = -(opBox.ascent + upperBox.descent + fontSize * 0.06);
          items.push(...shiftBoxItems(upperBox.items, (totalWidth - upperBox.width) / 2, upY));
          ascent = -upY + upperBox.ascent;
        }
        if (lowerBox) {
          const lowY = opBox.descent + lowerBox.ascent + fontSize * 0.08;
          items.push(...shiftBoxItems(lowerBox.items, (totalWidth - lowerBox.width) / 2, lowY));
          descent = lowY + lowerBox.descent;
        }
        return { width: totalWidth, ascent, descent, items };
      }

      // side limits (classic handwritten integral limits tucked top-right and bottom-right)
      const items: PlacedItem[] = [...opBox.items];
      const limitX = opBox.width + fontSize * 0.02;
      let limitsWidth = 0;
      let ascent = opBox.ascent;
      let descent = opBox.descent;

      if (upperBox) {
        const upY = -(opBox.ascent * 0.72);
        items.push(...shiftBoxItems(upperBox.items, limitX + fontSize * 0.05, upY));
        limitsWidth = Math.max(limitsWidth, upperBox.width + fontSize * 0.05);
        ascent = Math.max(ascent, -upY + upperBox.ascent);
      }
      if (lowerBox) {
        const lowY = opBox.descent * 0.78 + fontSize * 0.12;
        items.push(...shiftBoxItems(lowerBox.items, limitX - fontSize * 0.04, lowY));
        limitsWidth = Math.max(limitsWidth, lowerBox.width);
        descent = Math.max(descent, lowY + lowerBox.descent);
      }

      return {
        width: limitX + limitsWidth + fontSize * 0.14,
        ascent,
        descent,
        items,
      };
    }

    case 'delim': {
      const bodyBox = layoutMathNode(ctx, node.body, fontSize, displayStyle, useDarkInk);
      const totalHeight = bodyBox.ascent + bodyBox.descent;
      const targetHeight = Math.max(fontSize * 1.38, totalHeight * 1.18);
      const centerY = (bodyBox.descent - bodyBox.ascent) * 0.5;

      const leftBox = node.left
        ? layoutSingleGlyph(ctx, node.left, fontSize, {
            stretchHeightPx: targetHeight,
            verticalCenterY: centerY,
            useDarkInk,
          })
        : null;
      const rightBox = node.right
        ? layoutSingleGlyph(ctx, node.right, fontSize, {
            stretchHeightPx: targetHeight,
            verticalCenterY: centerY,
            useDarkInk,
          })
        : null;

      let cursorX = 0;
      const items: PlacedItem[] = [];
      let ascent = bodyBox.ascent;
      let descent = bodyBox.descent;

      if (leftBox) {
        items.push(...leftBox.items);
        cursorX += leftBox.width + fontSize * 0.04;
        ascent = Math.max(ascent, leftBox.ascent);
        descent = Math.max(descent, leftBox.descent);
      }

      items.push(...shiftBoxItems(bodyBox.items, cursorX, 0));
      cursorX += bodyBox.width;

      if (rightBox) {
        cursorX += fontSize * 0.04;
        items.push(...shiftBoxItems(rightBox.items, cursorX, 0));
        cursorX += rightBox.width;
        ascent = Math.max(ascent, rightBox.ascent);
        descent = Math.max(descent, rightBox.descent);
      }

      return { width: cursorX, ascent, descent, items };
    }

    case 'boxed': {
      const inner = layoutMathNode(ctx, node.body, fontSize, displayStyle, useDarkInk);
      const padX = fontSize * 0.24;
      const padY = fontSize * 0.16;
      const left = 0;
      const right = inner.width + padX * 2;
      const top = -(inner.ascent + padY);
      const bottom = inner.descent + padY;

      const borderLines: PlacedLineItem[] = [
        { kind: 'line', x1: left, y1: top, x2: right, y2: top, thicknessScale: 0.9, useDarkInk, seed: ++ctx.itemCounter * 31 },
        { kind: 'line', x1: right, y1: top, x2: right, y2: bottom, thicknessScale: 0.9, useDarkInk, seed: ++ctx.itemCounter * 37 },
        { kind: 'line', x1: right, y1: bottom, x2: left, y2: bottom, thicknessScale: 0.9, useDarkInk, seed: ++ctx.itemCounter * 41 },
        { kind: 'line', x1: left, y1: bottom, x2: left, y2: top, thicknessScale: 0.9, useDarkInk, seed: ++ctx.itemCounter * 43 },
      ];

      return {
        width: right + fontSize * 0.08,
        ascent: inner.ascent + padY + fontSize * 0.06,
        descent: inner.descent + padY + fontSize * 0.06,
        items: [...shiftBoxItems(inner.items, padX, 0), ...borderLines],
      };
    }

    case 'accent': {
      const inner = layoutMathNode(ctx, node.body, fontSize, false, useDarkInk);
      const items = [...inner.items];
      const topY = -(inner.ascent + fontSize * 0.08);

      if (node.kind === 'underline') {
        const y = inner.descent + fontSize * 0.08;
        items.push({
          kind: 'line',
          x1: 0,
          y1: y,
          x2: inner.width,
          y2: y,
          thicknessScale: 0.9,
          useDarkInk,
          seed: ++ctx.itemCounter * 61,
        });
        return { width: inner.width, ascent: inner.ascent, descent: y + fontSize * 0.08, items };
      }

      if (node.kind === 'bar' || node.kind === 'overline' || node.kind === 'tilde') {
        items.push({
          kind: 'line',
          x1: 0,
          y1: topY,
          x2: inner.width,
          y2: topY,
          thicknessScale: 0.85,
          useDarkInk,
          seed: ++ctx.itemCounter * 67,
        });
      } else if (node.kind === 'vec') {
        items.push(
          { kind: 'line', x1: 0, y1: topY, x2: inner.width, y2: topY, thicknessScale: 0.85, useDarkInk, seed: ++ctx.itemCounter * 71 },
          { kind: 'line', x1: inner.width - fontSize * 0.12, y1: topY - fontSize * 0.08, x2: inner.width, y2: topY, thicknessScale: 0.85, useDarkInk, seed: ++ctx.itemCounter * 73 }
        );
      } else if (node.kind === 'hat') {
        const midX = inner.width * 0.5;
        items.push(
          { kind: 'line', x1: midX - fontSize * 0.14, y1: topY + fontSize * 0.04, x2: midX, y2: topY - fontSize * 0.08, thicknessScale: 0.85, useDarkInk, seed: ++ctx.itemCounter * 79 },
          { kind: 'line', x1: midX, y1: topY - fontSize * 0.08, x2: midX + fontSize * 0.14, y2: topY + fontSize * 0.04, thicknessScale: 0.85, useDarkInk, seed: ++ctx.itemCounter * 83 }
        );
      } else if (node.kind === 'dot') {
        const midX = inner.width * 0.5;
        items.push({
          kind: 'line',
          x1: midX - 1,
          y1: topY,
          x2: midX + 1,
          y2: topY,
          thicknessScale: 1.4,
          useDarkInk,
          seed: ++ctx.itemCounter * 89,
        });
      }

      return { width: inner.width, ascent: inner.ascent + fontSize * 0.22, descent: inner.descent, items };
    }

    case 'matrix': {
      const cellBoxes: LayoutBox[][] = node.rows.map((row) =>
        row.map((cell) => layoutMathNode(ctx, cell, fontSize * 0.92, false, useDarkInk))
      );
      const colCount = Math.max(1, ...cellBoxes.map((r) => r.length));
      const colWidths = new Array<number>(colCount).fill(0);
      const colGap = node.kind === 'aligned' ? fontSize * 0.25 : fontSize * 0.55;
      const rowGap = fontSize * 0.35;

      for (const row of cellBoxes) {
        row.forEach((box, colIdx) => {
          if (box.width > colWidths[colIdx]) colWidths[colIdx] = box.width;
        });
      }

      const rowHeights = cellBoxes.map((row) => ({
        ascent: Math.max(fontSize * 0.55, ...row.map((b) => b.ascent)),
        descent: Math.max(fontSize * 0.2, ...row.map((b) => b.descent)),
      }));

      const totalHeight =
        rowHeights.reduce((acc, r) => acc + r.ascent + r.descent, 0) +
        Math.max(0, rowHeights.length - 1) * rowGap;
      const totalInnerWidth =
        colWidths.reduce((a, b) => a + b, 0) + Math.max(0, colCount - 1) * colGap;

      const items: PlacedItem[] = [];
      let yCursor = -totalHeight * 0.5 - fontSize * 0.22;

      cellBoxes.forEach((row, rIdx) => {
        const rh = rowHeights[rIdx];
        const baselineY = yCursor + rh.ascent;
        let xCursor = 0;

        row.forEach((cell, cIdx) => {
          const alignOffset =
            node.kind === 'aligned' && cIdx === 0
              ? colWidths[cIdx] - cell.width
              : node.kind === 'cases'
                ? 0
                : (colWidths[cIdx] - cell.width) / 2;
          items.push(...shiftBoxItems(cell.items, xCursor + alignOffset, baselineY));
          xCursor += colWidths[cIdx] + colGap;
        });

        yCursor += rh.ascent + rh.descent + rowGap;
      });

      const bodyBox: LayoutBox = {
        width: totalInnerWidth,
        ascent: totalHeight * 0.5 + fontSize * 0.28,
        descent: Math.max(fontSize * 0.2, totalHeight * 0.5 - fontSize * 0.16),
        items,
      };

      const leftDelim =
        node.kind === 'pmatrix' ? '(' : node.kind === 'bmatrix' ? '[' : node.kind === 'vmatrix' ? '|' : node.kind === 'cases' ? '{' : '';
      const rightDelim =
        node.kind === 'pmatrix' ? ')' : node.kind === 'bmatrix' ? ']' : node.kind === 'vmatrix' ? '|' : '';

      if (!leftDelim && !rightDelim) return bodyBox;

      const centerY = (bodyBox.descent - bodyBox.ascent) * 0.5;
      const delimHeight = totalHeight * 1.15;
      const leftBox = leftDelim
        ? layoutSingleGlyph(ctx, leftDelim, fontSize, { stretchHeightPx: delimHeight, verticalCenterY: centerY, useDarkInk })
        : null;
      const rightBox = rightDelim
        ? layoutSingleGlyph(ctx, rightDelim, fontSize, { stretchHeightPx: delimHeight, verticalCenterY: centerY, useDarkInk })
        : null;

      let x = 0;
      const wrappedItems: PlacedItem[] = [];
      if (leftBox) {
        wrappedItems.push(...leftBox.items);
        x += leftBox.width + fontSize * 0.1;
      }
      wrappedItems.push(...shiftBoxItems(bodyBox.items, x, 0));
      x += bodyBox.width;
      if (rightBox) {
        x += fontSize * 0.1;
        wrappedItems.push(...shiftBoxItems(rightBox.items, x, 0));
        x += rightBox.width;
      }

      return {
        width: x,
        ascent: bodyBox.ascent,
        descent: bodyBox.descent,
        items: wrappedItems,
      };
    }
  }
}

interface InlineToken {
  isSpace: boolean;
  box: LayoutBox;
}

function tokenizeInlineSegments(
  ctx: LayoutContext,
  segments: InlineSegment[],
  fontSize: number,
  useDarkInk: boolean,
  forceBold = false
): InlineToken[] {
  const tokens: InlineToken[] = [];

  for (const seg of segments) {
    if (seg.kind === 'text') {
      const parts = seg.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          tokens.push({
            isSpace: true,
            box: {
              width: nextWordSpace(ctx, fontSize),
              ascent: fontSize * 0.35,
              descent: fontSize * 0.1,
              items: [],
            },
          });
        } else {
          const charBoxes: LayoutBox[] = [];
          for (const ch of part) {
            charBoxes.push(
              layoutSingleGlyph(ctx, ch, fontSize, {
                bold: forceBold || seg.bold,
                useDarkInk,
              })
            );
          }
          tokens.push({
            isSpace: false,
            box: hstackBoxes(ctx, charBoxes, fontSize),
          });
        }
      }
    } else {
      tokens.push({
        isSpace: false,
        box: layoutMathNode(ctx, seg.ast, fontSize, false, useDarkInk),
      });
    }
  }

  return tokens;
}

// generate a distinct left-margin starting offset for every line so consecutive lines never start identically
function nextDistinctLineStartOffset(
  rand: () => number,
  previousOffset: number | null,
  maxOffsetPx: number
): number {
  if (maxOffsetPx <= 0.5) return 0;
  const minDifference = Math.max(3.5, maxOffsetPx * 0.28);

  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = rand() * maxOffsetPx;
    if (previousOffset === null || Math.abs(candidate - previousOffset) >= minDifference) {
      return candidate;
    }
  }

  // guaranteed fallback strictly away from previous offset
  const prev = previousOffset ?? 0;
  return prev > maxOffsetPx * 0.5 ? prev - minDifference : prev + minDifference;
}

function applyLineOverrideToBox(
  box: LayoutBox,
  override: LineOverride | undefined,
  globalSettings: RealismSettings
): LayoutBox {
  if (!override) return box;
  const scale = override.fontSizeScale ?? 1;
  const boldBoost = (override.bold ? 1.35 : 1) * (override.penThicknessScale ?? 1);
  const extraSpacing = override.letterSpacingDelta ?? 0;
  const wobbleRatio =
    override.baselineWobble !== undefined
      ? override.baselineWobble / Math.max(0.1, globalSettings.baselineWobble)
      : 1;
  const tiltRatio =
    override.characterTiltVariation !== undefined
      ? override.characterTiltVariation / Math.max(0.1, globalSettings.characterTiltVariation)
      : 1;

  let items = box.items;
  let totalWidth = box.width;

  if (Math.abs(extraSpacing) > 0.001 && items.length > 1) {
    let shiftAccum = 0;
    items = items.map((item, idx) => {
      if (idx > 0) shiftAccum += extraSpacing * 18;
      if (item.kind === 'glyph') return { ...item, x: item.x + shiftAccum };
      return { ...item, x1: item.x1 + shiftAccum, x2: item.x2 + shiftAccum };
    });
    totalWidth = Math.max(20, totalWidth + shiftAccum);
  }

  items = items.map((item) => {
    if (item.kind === 'glyph') {
      return {
        ...item,
        x: item.x * scale,
        y: item.y * scale,
        boxWidth: item.boxWidth * scale,
        boxHeight: item.boxHeight * scale,
        verticalJitterPx: item.verticalJitterPx * scale * wobbleRatio,
        rotationRad: item.rotationRad * tiltRatio,
        strokeWidthScale: item.strokeWidthScale * boldBoost,
        useDarkInk: override.useDarkInk !== undefined ? override.useDarkInk : item.useDarkInk,
      };
    }
    return {
      ...item,
      x1: item.x1 * scale,
      y1: item.y1 * scale,
      x2: item.x2 * scale,
      y2: item.y2 * scale,
      thicknessScale: item.thicknessScale * boldBoost,
      useDarkInk: override.useDarkInk !== undefined ? override.useDarkInk : item.useDarkInk,
    };
  });

  return {
    width: totalWidth * scale,
    ascent: box.ascent * scale,
    descent: box.descent * scale,
    items,
  };
}

// convert parsed assignment blocks into wrapped visual lines ready for ruled-paper pagination
export function layoutAssignmentLines(
  blocks: DocumentBlock[],
  glyphs: Record<string, StoredGlyph>,
  calibration: ScriptCalibration,
  settings: RealismSettings,
  usableWidthPx: number,
  ruledLineHeightPx: number,
  lineOverrides: Record<string, LineOverride> = {},
  baseFontRowHeightPx?: number
): LaidOutVisualLine[] {
  const ctx: LayoutContext = {
    glyphs,
    calibration,
    settings,
    rand: createSeededRandom(settings.randomSeed),
    tiltRand: createSeededRandom(settings.tiltSeed ?? settings.randomSeed + 77),
    thicknessRand: createSeededRandom(settings.penThicknessSeed ?? settings.randomSeed + 707),
    lastVersionByChar: new Map<string, number>(),
    itemCounter: 0,
  };
  const lineTiltRand = createSeededRandom(settings.lineTiltSeed ?? settings.randomSeed + 303);
  const lineSpacingRand = createSeededRandom(settings.lineSpacingSeed ?? settings.randomSeed + 505);

  const baseFontSize = (baseFontRowHeightPx ?? ruledLineHeightPx) * 0.78 * settings.fontSizeScale;
  const maxStartDriftPx = settings.lineStartVariation * 24;
  const visualLines: LaidOutVisualLine[] = [];
  let prevLineOffset: number | null = null;

  const pushVisualLine = (
    id: string,
    rawBox: LayoutBox,
    options: { centered: boolean; isHeading: boolean; extraIndentPx?: number }
  ) => {
    const override = lineOverrides[id];
    const box = applyLineOverrideToBox(rawBox, override, settings);
    const extraIndent = options.extraIndentPx ?? 0;
    const rawOffset =
      rawBox.items.length > 0
        ? nextDistinctLineStartOffset(ctx.rand, prevLineOffset, maxStartDriftPx)
        : 0;
    if (rawBox.items.length > 0) {
      prevLineOffset = rawOffset;
    }

    // determine how many ruled rows this visual line needs so tall fractions/integrals don't collide
    const aboveRows = Math.max(1, Math.ceil((box.ascent + 2) / ruledLineHeightPx));
    const belowRows = box.descent > ruledLineHeightPx * 0.42
      ? Math.ceil((box.descent - ruledLineHeightPx * 0.22) / ruledLineHeightPx)
      : 0;
    const ruledSpan = Math.max(1, aboveRows + belowRows);
    const baselineRowOffset = aboveRows - 1;
    const effectiveWobble = override?.baselineWobble ?? settings.baselineWobble;
    const randomLineTiltRad =
      rawBox.items.length > 0
        ? randomGaussian(lineTiltRand) * 0.032 * (settings.lineTiltVariation ?? 0)
        : 0;
    const randomVerticalOffsetPx =
      rawBox.items.length > 0
        ? randomGaussian(lineSpacingRand) * ruledLineHeightPx * 0.34 * (settings.lineSpacingVariation ?? 0)
        : 0;

    visualLines.push({
      id,
      ruledSpan,
      baselineRowOffset,
      lineStartOffsetPx: rawOffset + extraIndent,
      centered: options.centered,
      isHeading: options.isHeading,
      wavePhase: ctx.rand() * Math.PI * 2,
      waveFreq: 0.006 + ctx.rand() * 0.005,
      waveAmpPx: effectiveWobble * (0.9 + ctx.rand() * 1.1),
      randomLineTiltRad,
      randomVerticalOffsetPx,
      override,
      box,
    });
  };

  for (let blockIdx = 0; blockIdx < blocks.length; blockIdx++) {
    const block = blocks[blockIdx];
    if (block.kind === 'blankLine') {
      pushVisualLine(
        `b${blockIdx}-blank`,
        { width: 0, ascent: baseFontSize * 0.4, descent: 0, items: [] },
        { centered: false, isHeading: false }
      );
      continue;
    }

    if (block.kind === 'displayMath') {
      const mathFont = baseFontSize * 1.06;
      const box = layoutMathNode(ctx, block.ast, mathFont, true, false);
      // scale down gracefully only if a very long equation exceeds the page width between margins
      const maxAllowedWidth = usableWidthPx - 14;
      if (box.width > maxAllowedWidth && box.width > 0) {
        const shrink = maxAllowedWidth / box.width;
        const scaledBox = layoutMathNode(ctx, block.ast, mathFont * shrink, true, false);
        pushVisualLine(`b${blockIdx}-l0`, scaledBox, { centered: false, isHeading: false });
      } else {
        pushVisualLine(`b${blockIdx}-l0`, box, { centered: false, isHeading: false });
      }
      continue;
    }

    const isHeading = block.kind === 'heading';
    const fontSize = isHeading
      ? baseFontSize * (block.level === 1 ? 1.16 : block.level === 2 ? 1.1 : 1.04)
      : baseFontSize;
    const useDarkInk = isHeading && settings.useDarkHeadingInk;
    const bulletIndent = block.kind === 'paragraph' && block.bulletPrefix ? baseFontSize * 0.75 : 0;

    const tokens: InlineToken[] = [];
    if (block.kind === 'paragraph' && block.bulletPrefix) {
      const prefixChar = block.bulletPrefix === '•' ? '·' : block.bulletPrefix;
      const prefixBoxes = prefixChar
        .split('')
        .map((c) => layoutSingleGlyph(ctx, c, fontSize, { bold: true, useDarkInk }));
      tokens.push({ isSpace: false, box: hstackBoxes(ctx, prefixBoxes, fontSize) });
      tokens.push({
        isSpace: true,
        box: { width: fontSize * 0.28, ascent: fontSize * 0.3, descent: 0, items: [] },
      });
    }

    tokens.push(...tokenizeInlineSegments(ctx, block.segments, fontSize, useDarkInk, isHeading));

    // greedy word-wrapping within the ruled margin box
    let currentLineTokens: InlineToken[] = [];
    let currentWidth = 0;
    let wrapIdx = 0;
    const wrapLimit = Math.max(120, usableWidthPx - maxStartDriftPx - bulletIndent - 10);

    const flushLine = (isFirstWrappedLine: boolean) => {
      // trim trailing spaces
      while (currentLineTokens.length > 0 && currentLineTokens[currentLineTokens.length - 1].isSpace) {
        currentLineTokens.pop();
      }
      if (currentLineTokens.length === 0) return;

      let cursorX = 0;
      let ascent = fontSize * 0.65;
      let descent = fontSize * 0.16;
      const items: PlacedItem[] = [];

      for (const tok of currentLineTokens) {
        items.push(...shiftBoxItems(tok.box.items, cursorX, 0));
        cursorX += tok.box.width;
        if (tok.box.ascent > ascent) ascent = tok.box.ascent;
        if (tok.box.descent > descent) descent = tok.box.descent;
      }

      pushVisualLine(
        `b${blockIdx}-l${wrapIdx++}`,
        { width: cursorX, ascent, descent, items },
        {
          centered: false,
          isHeading,
          extraIndentPx: isFirstWrappedLine ? 0 : bulletIndent,
        }
      );
      currentLineTokens = [];
      currentWidth = 0;
    };

    let firstLine = true;
    for (const token of tokens) {
      if (currentLineTokens.length === 0 && token.isSpace) continue;

      if (currentLineTokens.length > 0 && currentWidth + token.box.width > wrapLimit) {
        flushLine(firstLine);
        firstLine = false;
        if (token.isSpace) continue;
      }

      currentLineTokens.push(token);
      currentWidth += token.box.width;
    }

    flushLine(firstLine);
  }

  return visualLines;
}
