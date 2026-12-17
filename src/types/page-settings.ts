export type PaperTemplate =
  | 'ruled-standard'
  | 'exam-double-margin'
  | 'ruled-narrow'
  | 'ruled-wide';

export type CamScannerMode = 'off' | 'magic-color' | 'bw-scan';

export type InkPreset =
  | 'blue-ballpoint'
  | 'navy-gel'
  | 'black-ink'
  | 'pencil';

export interface AssignmentHeader {
  enabled: boolean;
  title: string;
  studentName: string;
  subject: string;
  date: string;
}

export interface LineOverride {
  bold?: boolean;
  fontSizeScale?: number;
  align?: 'left' | 'center' | 'right';
  offsetX?: number;
  offsetY?: number;
  useDarkInk?: boolean;
  letterSpacingDelta?: number;
  penThicknessScale?: number;
  inkPreset?: InkPreset;
  letterSpacingVariation?: number;
  baselineWobble?: number;
  characterTiltVariation?: number;
  handwritingSlant?: number;
  lineTilt?: number;
}

export interface RealismSettings {
  // varied spacing between each letter (0 = uniform, 1 = very organic)
  letterSpacingVariation: number;
  // varied horizontal start of each line so consecutive lines don't align identically (0 - 1)
  lineStartVariation: number;
  // vertical up-and-down baseline wobble & per-character bounce (0 - 1)
  baselineWobble: number;
  // subtle character rotation and micro-scale randomness (0 - 1)
  characterTiltVariation: number;
  // smooths out mouse/trackpad jaggedness into fluid pen curves (0 - 1)
  strokeSmoothing: number;
  // consistent natural handwriting slant (-0.25 to 0.35 rad, positive = forward italic lean)
  handwritingSlant: number;
  // vertical spacing multiplier between lines (0.6 - 1.35)
  lineSpacingScale: number;
  // randomizes vertical spacing between consecutive lines (0 - 1)
  lineSpacingVariation: number;
  // independent seed for randomizing vertical line spacing
  lineSpacingSeed: number;
  // tilts an entire line as a whole (-0.06 to 0.06 rad)
  lineTilt: number;
  // randomizes tilt angle from line to line (0 - 1)
  lineTiltVariation: number;
  // independent seed for randomizing per-line tilts
  lineTiltSeed: number;
  // independent seed for randomizing per-letter tilt
  tiltSeed: number;
  // overall handwriting font size multiplier (0.75 - 1.35)
  fontSizeScale: number;
  // base letter spacing adjustment (-0.15 to 0.35)
  baseLetterSpacing: number;
  // stroke thickness multiplier (0.65 - 1.55)
  penThickness: number;
  // randomizes pen thickness/pressure across characters (0 - 1)
  penThicknessVariation: number;
  // independent seed for randomizing pen thickness
  penThicknessSeed: number;
  // deterministic seed for reproducible randomness (button re-rolls it)
  randomSeed: number;
  // ink & paper options
  inkPreset: InkPreset;
  // use black/darker pen for headings while using main ink for body (classic student look)
  useDarkHeadingInk: boolean;
  paperTemplate: PaperTemplate;
  // show margin lines on both sides (default true as explicitly requested)
  showBothMargins: boolean;
  // subtle scanned-paper lighting / natural paper grain
  paperRealismOverlay: boolean;
  // CamScanner-style document scan filter
  camScannerMode: CamScannerMode;
  // CamScanner hazy paper, back-side ink bleed-through, and stray pen marks (0 - 1)
  scanHazeIntensity: number;
  // whether to render fallback handwriting for undrawn characters
  useFallbackForUndrawn: boolean;
}

export const DEFAULT_REALISM_SETTINGS: RealismSettings = {
  letterSpacingVariation: 0.45,
  lineStartVariation: 0.65,
  baselineWobble: 0.35,
  characterTiltVariation: 0.25,
  strokeSmoothing: 0,
  handwritingSlant: 0.04,
  lineSpacingScale: 1.0,
  lineSpacingVariation: 0.15,
  lineSpacingSeed: 505,
  lineTilt: 0,
  lineTiltVariation: 0.25,
  lineTiltSeed: 303,
  tiltSeed: 101,
  fontSizeScale: 0.88,
  baseLetterSpacing: -0.02,
  penThickness: 0.95,
  penThicknessVariation: 0.2,
  penThicknessSeed: 707,
  randomSeed: 4219,
  inkPreset: 'blue-ballpoint',
  useDarkHeadingInk: true,
  paperTemplate: 'exam-double-margin',
  showBothMargins: true,
  paperRealismOverlay: true,
  camScannerMode: 'magic-color',
  scanHazeIntensity: 0.5,
  useFallbackForUndrawn: true,
};

export const DEFAULT_ASSIGNMENT_HEADER: AssignmentHeader = {
  enabled: false,
  title: 'Calculus Assignment — Definite Integrals',
  studentName: '',
  subject: 'Mathematics',
  date: new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }),
};
