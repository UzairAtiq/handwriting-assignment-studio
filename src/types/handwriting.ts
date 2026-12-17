export type GlyphCategory =
  | 'lowercase'
  | 'uppercase'
  | 'numbers'
  | 'arithmetic'
  | 'calculus'
  | 'brackets'
  | 'scripts';

export interface StrokePoint {
  // normalized coordinates in the drawing box: x in [0, 1], y in [0, 1]
  x: number;
  y: number;
  // timestamp in ms relative to stroke start for natural velocity-based thickness
  t: number;
  // optional stylus pressure in [0, 1]
  p?: number;
}

export interface Stroke {
  points: StrokePoint[];
  baseWidth?: number;
}

export interface GlyphBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface GlyphVariant {
  version: 1 | 2 | 3 | 4;
  strokes: Stroke[];
  bounds: GlyphBounds | null;
  updatedAt: number;
}

export interface StoredGlyph {
  charKey: string;
  variants: Record<1 | 2 | 3 | 4, GlyphVariant | null>;
}

export interface GuideStrokeHint {
  // polyline coordinates in [0, 1] x [0, 1] drawing-box space
  points: Array<[number, number]>;
}

export interface CharacterDefinition {
  key: string;
  display: string;
  name: string;
  category: GlyphCategory;
  // drawing box guideline behavior
  baselineType: 'xheight' | 'ascender' | 'descender' | 'tall' | 'operator' | 'superscript' | 'subscript';
  // short human-friendly instructions on how to draw this symbol
  howToWrite?: string;
  // optional numbered stroke path guide shown when trace guide is enabled
  guideStrokes?: GuideStrokeHint[];
  // latex aliases that map directly to this symbol
  latexAliases?: string[];
  // typical advance width ratio relative to line height
  defaultWidthRatio?: number;
}

export interface ScriptCalibration {
  // relative scale of superscripts and subscripts compared to normal text (0.45 - 0.85)
  superscriptScale: number;
  subscriptScale: number;
  // vertical shift as fraction of line-height (positive raises superscript, positive lowers subscript)
  superscriptRise: number;
  subscriptDrop: number;
  // slight horizontal tuck or gap before scripts (-0.1 to 0.2 of line height)
  scriptHorizontalGap: number;
}

export interface HandwritingProfileExport {
  version: 1;
  exportedAt: string;
  glyphs: Record<string, StoredGlyph>;
  scriptCalibration: ScriptCalibration;
}
