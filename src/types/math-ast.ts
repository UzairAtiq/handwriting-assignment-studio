export type MathNode =
  | { type: 'seq'; items: MathNode[] }
  | { type: 'text'; value: string; italic?: boolean; bold?: boolean }
  | { type: 'symbol'; charKey: string; display: string }
  | { type: 'space'; widthEm: number }
  | { type: 'frac'; numerator: MathNode; denominator: MathNode }
  | { type: 'script'; base: MathNode; sup?: MathNode; sub?: MathNode }
  | { type: 'sqrt'; body: MathNode; index?: MathNode }
  | { type: 'bigop'; opKey: string; display: string; lower?: MathNode; upper?: MathNode; limitsOverUnder?: boolean }
  | { type: 'delim'; left: string; right: string; body: MathNode }
  | { type: 'boxed'; body: MathNode }
  | { type: 'accent'; kind: 'hat' | 'vec' | 'bar' | 'tilde' | 'dot' | 'overline' | 'underline'; body: MathNode }
  | { type: 'matrix'; kind: 'pmatrix' | 'bmatrix' | 'vmatrix' | 'cases' | 'aligned'; rows: MathNode[][] };

export type InlineSegment =
  | { kind: 'text'; text: string; bold?: boolean; italic?: boolean }
  | { kind: 'inlineMath'; rawLatex: string; ast: MathNode };

export type DocumentBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; segments: InlineSegment[]; raw: string }
  | { kind: 'paragraph'; segments: InlineSegment[]; raw: string; bulletPrefix?: string }
  | { kind: 'displayMath'; rawLatex: string; ast: MathNode }
  | { kind: 'blankLine' };

export interface ParsedAssignment {
  blocks: DocumentBlock[];
  usedCharKeys: string[];
  warnings: string[];
}
