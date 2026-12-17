import type { DocumentBlock, InlineSegment, MathNode, ParsedAssignment } from '../types/math-ast';

// map latex command names to our catalog symbol keys
const LATEX_SYMBOL_MAP: Record<string, { charKey: string; display: string }> = {
  pi: { charKey: 'π', display: 'π' },
  theta: { charKey: 'θ', display: 'θ' },
  vartheta: { charKey: 'θ', display: 'θ' },
  alpha: { charKey: 'α', display: 'α' },
  beta: { charKey: 'β', display: 'β' },
  gamma: { charKey: 'γ', display: 'γ' },
  Delta: { charKey: 'Δ', display: 'Δ' },
  delta: { charKey: 'Δ', display: 'δ' },
  lambda: { charKey: 'λ', display: 'λ' },
  mu: { charKey: 'μ', display: 'μ' },
  sigma: { charKey: 'σ', display: 'σ' },
  phi: { charKey: 'φ', display: 'φ' },
  varphi: { charKey: 'φ', display: 'φ' },
  omega: { charKey: 'ω', display: 'ω' },
  infty: { charKey: '∞', display: '∞' },
  partial: { charKey: '∂', display: '∂' },
  nabla: { charKey: '∇', display: '∇' },
  times: { charKey: '×', display: '×' },
  cdot: { charKey: '·', display: '·' },
  div: { charKey: '÷', display: '÷' },
  pm: { charKey: '±', display: '±' },
  mp: { charKey: '±', display: '±' },
  neq: { charKey: '≠', display: '≠' },
  ne: { charKey: '≠', display: '≠' },
  approx: { charKey: '≈', display: '≈' },
  sim: { charKey: '≈', display: '≈' },
  le: { charKey: '≤', display: '≤' },
  leq: { charKey: '≤', display: '≤' },
  leqslant: { charKey: '≤', display: '≤' },
  ge: { charKey: '≥', display: '≥' },
  geq: { charKey: '≥', display: '≥' },
  geqslant: { charKey: '≥', display: '≥' },
  to: { charKey: '→', display: '→' },
  rightarrow: { charKey: '→', display: '→' },
  longrightarrow: { charKey: '→', display: '→' },
  Rightarrow: { charKey: '⇒', display: '⇒' },
  implies: { charKey: '⇒', display: '⇒' },
  iff: { charKey: '⇒', display: '⇒' },
  in: { charKey: '∈', display: '∈' },
  therefore: { charKey: '∴', display: '∴' },
  circ: { charKey: '°', display: '°' },
  degree: { charKey: '°', display: '°' },
  prime: { charKey: "'", display: "'" },
  mid: { charKey: '|', display: '|' },
  vert: { charKey: '|', display: '|' },
  lbrace: { charKey: '{', display: '{' },
  rbrace: { charKey: '}', display: '}' },
  langle: { charKey: '<', display: '<' },
  rangle: { charKey: '>', display: '>' },
};

const NAMED_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'exp', 'det', 'max', 'min', 'gcd', 'mod', 'arg', 'deg',
]);

const UNICODE_SUPER_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  'ⁿ': 'n', 'ˣ': 'x', '⁺': '+', '⁻': '-',
};

const UNICODE_SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  'ᵢ': 'i', 'ₙ': 'n', 'ₓ': 'x',
};

// normalize pasted unicode minus/quotes/Markdown-escaped LaTeX so parser handles raw AI, Notion, and Markdown copies
function normalizeUnicodeInput(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[−–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    // unescape Markdown-escaped LaTeX delimiters & spacing (e.g. \\[ -> \[, \\( -> \(, \\, -> \,)
    .replace(/\\\\([\[\]()_,;:!])/g, '\\$1')
    // unescape Markdown-escaped matrix row breaks (e.g. \\\ -> \\)
    .replace(/\\\\\\(?=\s|$)/gm, '\\\\')
    // unescape Markdown-escaped underscores & dots (\_ -> _, w\.r.t. -> w.r.t.)
    .replace(/\\([_.])/g, '$1');
}

class LatexMathParser {
  private readonly src: string;
  private pos = 0;

  constructor(source: string) {
    this.src = normalizeUnicodeInput(source.trim());
  }

  public parse(): MathNode {
    // support top-level \\ line breaks inside display equations (e.g., $$ a=1 \\ b=2 $$)
    if (this.hasTopLevelLineBreak()) {
      const rawRows = this.splitTopLevelLineBreaks();
      if (rawRows.length > 1) {
        const rows = rawRows.map((row) =>
          row.split('&').map((cell) => new LatexMathParser(cell).parse())
        );
        return { type: 'matrix', kind: 'aligned', rows };
      }
    }
    const items = this.parseSequence();
    return items.length === 1 ? items[0] : { type: 'seq', items };
  }

  private hasTopLevelLineBreak(): boolean {
    let braceDepth = 0;
    let envDepth = 0;
    for (let i = 0; i < this.src.length - 1; i++) {
      const ch = this.src[i];
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '\\') {
        const rest = this.src.slice(i);
        if (/^\\begin\{/.test(rest)) envDepth++;
        else if (/^\\end\{/.test(rest)) envDepth = Math.max(0, envDepth - 1);
        else if (this.src[i + 1] === '\\' && braceDepth === 0 && envDepth === 0) {
          return true;
        }
      }
    }
    return false;
  }

  private splitTopLevelLineBreaks(): string[] {
    const parts: string[] = [];
    let start = 0;
    let braceDepth = 0;
    let envDepth = 0;
    for (let i = 0; i < this.src.length; i++) {
      const ch = this.src[i];
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '\\') {
        const rest = this.src.slice(i);
        if (/^\\begin\{/.test(rest)) envDepth++;
        else if (/^\\end\{/.test(rest)) envDepth = Math.max(0, envDepth - 1);
        else if (this.src[i + 1] === '\\' && braceDepth === 0 && envDepth === 0) {
          const slice = this.src.slice(start, i).trim();
          if (slice) parts.push(slice);
          i++;
          start = i + 1;
        }
      }
    }
    const tail = this.src.slice(start).trim();
    if (tail) parts.push(tail);
    return parts;
  }

  private peek(): string {
    return this.src[this.pos] ?? '';
  }

  private eof(): boolean {
    return this.pos >= this.src.length;
  }

  private skipSpaces(): void {
    while (!this.eof() && /\s/.test(this.src[this.pos])) {
      this.pos++;
    }
  }

  private readCommandName(): string {
    // expects pos at backslash
    this.pos++;
    if (this.eof()) return '';
    const ch = this.src[this.pos];
    if (!/[a-zA-Z]/.test(ch)) {
      this.pos++;
      return ch;
    }
    const start = this.pos;
    while (!this.eof() && /[a-zA-Z*]/.test(this.src[this.pos])) {
      this.pos++;
    }
    return this.src.slice(start, this.pos);
  }

  private parseBracedGroup(): MathNode {
    this.skipSpaces();
    if (this.peek() === '{') {
      this.pos++;
      const items = this.parseSequence((c) => c === '}');
      if (this.peek() === '}') this.pos++;
      return items.length === 1 ? items[0] : { type: 'seq', items };
    }
    // single token argument (e.g. \frac 1 2 or x^2 or x^\pi)
    const atom = this.parseAtom();
    return atom ?? { type: 'seq', items: [] };
  }

  private parseOptionalBracketGroup(): MathNode | undefined {
    this.skipSpaces();
    if (this.peek() !== '[') return undefined;
    this.pos++;
    const items = this.parseSequence((c) => c === ']');
    if (this.peek() === ']') this.pos++;
    return items.length === 1 ? items[0] : { type: 'seq', items };
  }

  private readRawBracedText(): string {
    this.skipSpaces();
    if (this.peek() !== '{') return '';
    this.pos++;
    let depth = 1;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const ch = this.src[this.pos];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      if (depth > 0) this.pos++;
    }
    const content = this.src.slice(start, this.pos);
    if (this.peek() === '}') this.pos++;
    return content;
  }

  private parseSequence(stopPredicate?: (ch: string) => boolean): MathNode[] {
    const items: MathNode[] = [];
    while (!this.eof()) {
      const ch = this.peek();
      if (stopPredicate && stopPredicate(ch)) {
        break;
      }
      if (/\s/.test(ch)) {
        this.pos++;
        continue;
      }
      // stop before \right or \end when inside sub-parsers
      if (ch === '\\') {
        const rest = this.src.slice(this.pos);
        if (/^\\(right|end)\b/.test(rest) && stopPredicate) {
          break;
        }
      }

      const atom = this.parseAtomWithScripts();
      if (atom) {
        items.push(atom);
      } else {
        this.pos++;
      }
    }
    return items;
  }

  private parseAtomWithScripts(): MathNode | null {
    const base = this.parseAtom();
    if (!base) return null;

    let sup: MathNode | undefined;
    let sub: MathNode | undefined;

    // attach any combination of _ and ^ (and unicode superscripts/subscripts)
    while (!this.eof()) {
      const saved = this.pos;
      this.skipSpaces();
      const ch = this.peek();

      if (ch === '^') {
        this.pos++;
        sup = this.parseBracedGroup();
      } else if (ch === '_') {
        this.pos++;
        sub = this.parseBracedGroup();
      } else if (ch === "'") {
        // derivative prime f'(x)
        let primes = '';
        while (this.peek() === "'") {
          primes += "'";
          this.pos++;
        }
        const primeNode: MathNode = { type: 'text', value: primes };
        sup = sup ? { type: 'seq', items: [sup, primeNode] } : primeNode;
      } else if (UNICODE_SUPER_MAP[ch]) {
        let chars = '';
        while (!this.eof() && UNICODE_SUPER_MAP[this.peek()]) {
          chars += UNICODE_SUPER_MAP[this.peek()];
          this.pos++;
        }
        sup = { type: 'text', value: chars };
      } else if (UNICODE_SUB_MAP[ch]) {
        let chars = '';
        while (!this.eof() && UNICODE_SUB_MAP[this.peek()]) {
          chars += UNICODE_SUB_MAP[this.peek()];
          this.pos++;
        }
        sub = { type: 'text', value: chars };
      } else {
        this.pos = saved;
        break;
      }
    }

    if (!sup && !sub) {
      return base;
    }

    // merge limits cleanly into big operators (\int, \sum, \lim)
    if (base.type === 'bigop') {
      return {
        ...base,
        lower: sub ?? base.lower,
        upper: sup ?? base.upper,
      };
    }

    return { type: 'script', base, sup, sub };
  }

  private readDelimiterChar(): string {
    this.skipSpaces();
    const ch = this.peek();
    if (ch === '.') {
      this.pos++;
      return '';
    }
    if (ch === '\\') {
      const cmd = this.readCommandName();
      if (cmd === '{' || cmd === 'lbrace') return '{';
      if (cmd === '}' || cmd === 'rbrace') return '}';
      if (cmd === '|' || cmd === 'vert' || cmd === 'lvert' || cmd === 'rvert') return '|';
      if (cmd === 'langle') return '<';
      if (cmd === 'rangle') return '>';
      return '';
    }
    if ('()[]|{}'.includes(ch)) {
      this.pos++;
      return ch;
    }
    return '';
  }

  private parseEnvironment(envName: string): MathNode {
    const endTag = `\\end{${envName}}`;
    const endIdx = this.src.indexOf(endTag, this.pos);
    const body = endIdx >= 0 ? this.src.slice(this.pos, endIdx) : this.src.slice(this.pos);
    this.pos = endIdx >= 0 ? endIdx + endTag.length : this.src.length;

    const rawRows = body
      .split(/\\\\/)
      .map((r) => r.trim())
      .filter((r) => r.length > 0);

    const rows: MathNode[][] = rawRows.map((row) =>
      row.split('&').map((cell) => new LatexMathParser(cell).parse())
    );

    const normalized = envName.replace(/\*$/, '');
    if (normalized === 'pmatrix') return { type: 'matrix', kind: 'pmatrix', rows };
    if (normalized === 'bmatrix') return { type: 'matrix', kind: 'bmatrix', rows };
    if (normalized === 'vmatrix') return { type: 'matrix', kind: 'vmatrix', rows };
    if (normalized === 'cases') return { type: 'matrix', kind: 'cases', rows };
    return { type: 'matrix', kind: 'aligned', rows };
  }

  private parseAtom(): MathNode | null {
    this.skipSpaces();
    if (this.eof()) return null;

    const ch = this.peek();

    if (ch === '{') {
      return this.parseBracedGroup();
    }

    if (ch === '}') {
      this.pos++;
      return null;
    }

    if (ch === '\\') {
      const cmd = this.readCommandName();
      if (!cmd) return null;

      // spacing commands
      if (cmd === ',') return { type: 'space', widthEm: 0.22 };
      if (cmd === ':' || cmd === ';') return { type: 'space', widthEm: 0.34 };
      if (cmd === ' ') return { type: 'space', widthEm: 0.35 };
      if (cmd === 'quad') return { type: 'space', widthEm: 0.9 };
      if (cmd === 'qquad') return { type: 'space', widthEm: 1.6 };
      if (cmd === '!' || cmd === 'displaystyle' || cmd === 'textstyle' || cmd === 'limits' || cmd === 'nolimits') {
        return { type: 'space', widthEm: 0 };
      }

      // escaped braces & special characters
      if (cmd === '{') return { type: 'symbol', charKey: '{', display: '{' };
      if (cmd === '}') return { type: 'symbol', charKey: '}', display: '}' };
      if (cmd === '%') return { type: 'symbol', charKey: '%', display: '%' };
      if (cmd === '\\') return { type: 'space', widthEm: 0.5 };

      // fractions
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
        const numerator = this.parseBracedGroup();
        const denominator = this.parseBracedGroup();
        return { type: 'frac', numerator, denominator };
      }

      // square/nth roots
      if (cmd === 'sqrt') {
        const index = this.parseOptionalBracketGroup();
        const body = this.parseBracedGroup();
        return { type: 'sqrt', body, index };
      }

      // big operators
      if (cmd === 'int') {
        return { type: 'bigop', opKey: '∫', display: '∫', limitsOverUnder: false };
      }
      if (cmd === 'iint') {
        return { type: 'bigop', opKey: '∬', display: '∬', limitsOverUnder: false };
      }
      if (cmd === 'iiint') {
        return { type: 'bigop', opKey: '∭', display: '∭', limitsOverUnder: false };
      }
      if (cmd === 'oint') {
        return { type: 'bigop', opKey: '∮', display: '∮', limitsOverUnder: false };
      }
      if (cmd === 'sum') {
        return { type: 'bigop', opKey: '∑', display: '∑', limitsOverUnder: true };
      }
      if (cmd === 'lim') {
        return { type: 'bigop', opKey: 'lim', display: 'lim', limitsOverUnder: true };
      }

      // auto-sized delimiters
      if (cmd === 'left') {
        const left = this.readDelimiterChar();
        const innerItems: MathNode[] = [];
        while (!this.eof()) {
          const rest = this.src.slice(this.pos);
          if (/^\\right\b/.test(rest)) {
            this.readCommandName(); // consume \right
            const right = this.readDelimiterChar();
            const body: MathNode =
              innerItems.length === 1 ? innerItems[0] : { type: 'seq', items: innerItems };
            return { type: 'delim', left, right, body };
          }
          const nextAtom = this.parseAtomWithScripts();
          if (nextAtom) innerItems.push(nextAtom);
          else this.pos++;
        }
        return {
          type: 'delim',
          left,
          right: '',
          body: innerItems.length === 1 ? innerItems[0] : { type: 'seq', items: innerItems },
        };
      }

      // ignore size modifiers like \big, \Big, \bigg, \Bigg
      if (/^[bB]igg?[lr]?$/.test(cmd)) {
        const delim = this.readDelimiterChar();
        return delim ? { type: 'symbol', charKey: delim, display: delim } : { type: 'space', widthEm: 0 };
      }

      // environments
      if (cmd === 'begin') {
        const envName = this.readRawBracedText().trim();
        return this.parseEnvironment(envName);
      }

      // boxed answers
      if (cmd === 'boxed') {
        return { type: 'boxed', body: this.parseBracedGroup() };
      }

      // accents & lines
      if (cmd === 'hat' || cmd === 'widehat') return { type: 'accent', kind: 'hat', body: this.parseBracedGroup() };
      if (cmd === 'vec' || cmd === 'overrightarrow') return { type: 'accent', kind: 'vec', body: this.parseBracedGroup() };
      if (cmd === 'bar') return { type: 'accent', kind: 'bar', body: this.parseBracedGroup() };
      if (cmd === 'overline') return { type: 'accent', kind: 'overline', body: this.parseBracedGroup() };
      if (cmd === 'underline') return { type: 'accent', kind: 'underline', body: this.parseBracedGroup() };
      if (cmd === 'tilde' || cmd === 'widetilde') return { type: 'accent', kind: 'tilde', body: this.parseBracedGroup() };
      if (cmd === 'dot') return { type: 'accent', kind: 'dot', body: this.parseBracedGroup() };

      // text wrappers inside math
      if (
        cmd === 'text' ||
        cmd === 'textrm' ||
        cmd === 'mathrm' ||
        cmd === 'operatorname' ||
        cmd === 'mbox'
      ) {
        const text = this.readRawBracedText();
        return { type: 'text', value: text };
      }
      if (cmd === 'mathbf' || cmd === 'textbf' || cmd === 'boldsymbol') {
        const inner = this.parseBracedGroup();
        if (inner.type === 'text') return { ...inner, bold: true };
        return inner;
      }
      if (cmd === 'mathit' || cmd === 'mathcal' || cmd === 'mathbb') {
        return this.parseBracedGroup();
      }

      // ellipses
      if (cmd === 'dots' || cmd === 'ldots' || cmd === 'cdots') {
        return { type: 'text', value: '...' };
      }

      // standard math functions (\sin, \cos, \ln, etc.)
      if (NAMED_FUNCTIONS.has(cmd)) {
        return { type: 'text', value: cmd };
      }

      // known symbol lookup
      const sym = LATEX_SYMBOL_MAP[cmd];
      if (sym) {
        return { type: 'symbol', charKey: sym.charKey, display: sym.display };
      }

      // unknown command fallback: render command name cleanly as text
      return { type: 'text', value: cmd };
    }

    // unicode big operators typed directly without backslash
    if (ch === '∫' || ch === '∬' || ch === '∭' || ch === '∮') {
      this.pos++;
      return { type: 'bigop', opKey: ch, display: ch, limitsOverUnder: false };
    }
    if (ch === '∑') {
      this.pos++;
      return { type: 'bigop', opKey: '∑', display: '∑', limitsOverUnder: true };
    }

    // direct unicode math symbols & brackets
    if ('+-=<>×÷≠≈≤≥±·/!.,:;?()[]|πθαβγΔλμσφω∞∂∇→⇒∈°∴%'.includes(ch)) {
      this.pos++;
      return { type: 'symbol', charKey: ch, display: ch };
    }

    // numbers (read contiguous numeric run or single digit — single digit ensures 2^3 attaches to 2, Wait: 10^2 attaches to 0 or 10; reading single char for variables and runs for plain digits works cleanly)
    if (/[0-9]/.test(ch)) {
      this.pos++;
      return { type: 'text', value: ch };
    }

    // single letter variable or operator letter
    if (/[a-zA-Z]/.test(ch)) {
      this.pos++;
      return { type: 'text', value: ch, italic: true };
    }

    // any other printable char
    this.pos++;
    return { type: 'text', value: ch };
  }
}

export function parseLatexMath(raw: string): MathNode {
  return new LatexMathParser(raw).parse();
}

// parse inline markdown & inline math ($...$ and \(...\)) within a single prose line
function parseInlineSegments(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let i = 0;
  let textBuffer = '';
  let inBold = false;

  const flushText = () => {
    if (!textBuffer) return;
    segments.push({ kind: 'text', text: textBuffer, bold: inBold || undefined });
    textBuffer = '';
  };

  while (i < line.length) {
    // handle **bold** spans cleanly even when they wrap inline math like **Step 1: Find \(\Delta\)**
    if (line[i] === '*' && line[i + 1] === '*') {
      flushText();
      inBold = !inBold;
      i += 2;
      continue;
    }

    // \( ... \) inline math (ChatGPT style)
    if (line[i] === '\\' && line[i + 1] === '(') {
      const end = line.indexOf('\\)', i + 2);
      if (end !== -1) {
        flushText();
        const rawLatex = line.slice(i + 2, end).trim();
        segments.push({ kind: 'inlineMath', rawLatex, ast: parseLatexMath(rawLatex) });
        i = end + 2;
        continue;
      }
    }

    // $ ... $ inline math (Gemini / Claude / Markdown style)
    if (line[i] === '$' && line[i + 1] !== '$' && line[i - 1] !== '\\') {
      const nextChar = line[i + 1] ?? '';
      // standard pandoc rule: opening $ cannot be followed by whitespace
      if (nextChar && !/\s/.test(nextChar)) {
        const end = line.indexOf('$', i + 1);
        if (end !== -1 && end > i + 1 && !/\s/.test(line[end - 1])) {
          const candidate = line.slice(i + 1, end);
          // avoid false positive on two currency values on the same line (e.g., "$50 and $10")
          const looksLikeCurrencyGap = /^\d+(?:\.\d+)?\s+[a-zA-Z]/.test(candidate);
          if (!looksLikeCurrencyGap) {
            flushText();
            const rawLatex = candidate.trim();
            segments.push({ kind: 'inlineMath', rawLatex, ast: parseLatexMath(rawLatex) });
            i = end + 1;
            continue;
          }
        }
      }
    }

    textBuffer += line[i];
    i++;
  }

  flushText();
  return segments;
}

// collect every catalog character key used inside a math AST so we can guide the user on missing glyphs
function collectMathNodeChars(node: MathNode, set: Set<string>): void {
  switch (node.type) {
    case 'seq':
      node.items.forEach((child) => collectMathNodeChars(child, set));
      break;
    case 'text':
      for (const ch of node.value) {
        if (!/\s/.test(ch)) set.add(ch);
      }
      break;
    case 'symbol':
      set.add(node.charKey);
      break;
    case 'frac':
      collectMathNodeChars(node.numerator, set);
      collectMathNodeChars(node.denominator, set);
      break;
    case 'script':
      collectMathNodeChars(node.base, set);
      if (node.sup) collectMathNodeChars(node.sup, set);
      if (node.sub) collectMathNodeChars(node.sub, set);
      break;
    case 'sqrt':
      set.add('√');
      if (node.index) collectMathNodeChars(node.index, set);
      collectMathNodeChars(node.body, set);
      break;
    case 'bigop':
      if (node.opKey === 'lim') {
        set.add('l');
        set.add('i');
        set.add('m');
      } else {
        set.add(node.opKey);
      }
      if (node.lower) collectMathNodeChars(node.lower, set);
      if (node.upper) collectMathNodeChars(node.upper, set);
      break;
    case 'delim':
      if (node.left) set.add(node.left);
      if (node.right) set.add(node.right);
      collectMathNodeChars(node.body, set);
      break;
    case 'boxed':
    case 'accent':
      collectMathNodeChars(node.body, set);
      break;
    case 'matrix':
      if (node.kind === 'pmatrix') {
        set.add('(');
        set.add(')');
      } else if (node.kind === 'bmatrix') {
        set.add('[');
        set.add(']');
      } else if (node.kind === 'vmatrix') {
        set.add('|');
      } else if (node.kind === 'cases') {
        set.add('{');
      }
      for (const row of node.rows) {
        for (const cell of row) collectMathNodeChars(cell, set);
      }
      break;
    case 'space':
      break;
  }
}

function collectSegmentChars(segments: InlineSegment[], set: Set<string>): void {
  for (const seg of segments) {
    if (seg.kind === 'text') {
      for (const ch of seg.text) {
        if (!/\s/.test(ch)) set.add(ch);
      }
    } else {
      collectMathNodeChars(seg.ast, set);
    }
  }
}

// detects lines that look like bare undelimited LaTeX math pasted straight from an equation editor or AI
function looksLikeBareLatexEquation(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.includes('$') || trimmed.includes('\\(') || trimmed.includes('\\[')) return false;
  return /\\(frac|dfrac|int|iint|oint|sum|sqrt|lim|left|right|theta|pi|begin|boxed)\b/.test(trimmed);
}

export function parseAssignmentDocument(rawInput: string): ParsedAssignment {
  const text = normalizeUnicodeInput(rawInput);
  const blocks: DocumentBlock[] = [];
  const warnings: string[] = [];
  const usedChars = new Set<string>();

  // first tokenize out multi-line display math blocks: \[ ... \], $$ ... $$, and standalone \begin{...}...\end{...}
  const blockMathPattern =
    /\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$|(\\begin\{(?:equation|align|aligned|gather)\*?\}[\s\S]*?\\end\{(?:equation|align|aligned|gather)\*?\})/g;

  let cursor = 0;
  let match: RegExpExecArray | null;

  const pushProseChunk = (chunk: string) => {
    const lines = chunk.split('\n');
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        if (blocks.length > 0 && blocks[blocks.length - 1].kind !== 'blankLine') {
          blocks.push({ kind: 'blankLine' });
        }
        continue;
      }

      // skip markdown horizontal dividers and table separator rows (| --- | --- |)
      if (/^[-*_]{3,}$/.test(trimmed) || /^\|(?:\s*:?-+:?\s*\|)+\s*$/.test(trimmed)) {
        continue;
      }

      // format markdown table rows cleanly as readable prose lines
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        const cells = trimmed
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean);
        if (cells.length > 0) {
          const lineText = cells.length === 2 ? `${cells[0]}: ${cells[1]}` : cells.join(' — ');
          const segments = parseInlineSegments(lineText);
          collectSegmentChars(segments, usedChars);
          blocks.push({ kind: 'paragraph', segments, raw: lineText });
        }
        continue;
      }

      // markdown headings (#, ##, ###)
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
        const segments = parseInlineSegments(headingMatch[2].replace(/\*\*/g, ''));
        collectSegmentChars(segments, usedChars);
        blocks.push({ kind: 'heading', level, segments, raw: headingMatch[2] });
        continue;
      }

      // bare undelimited LaTeX equation line
      if (looksLikeBareLatexEquation(trimmed)) {
        const ast = parseLatexMath(trimmed);
        collectMathNodeChars(ast, usedChars);
        blocks.push({ kind: 'displayMath', rawLatex: trimmed, ast });
        continue;
      }

      // bullet or numbered list item
      const bulletMatch = /^([-*•]|\d+\.)\s+(.+)$/.exec(trimmed);
      if (bulletMatch) {
        const prefix = bulletMatch[1] === '-' || bulletMatch[1] === '*' || bulletMatch[1] === '•'
          ? '•'
          : bulletMatch[1];
        const segments = parseInlineSegments(bulletMatch[2]);
        collectSegmentChars(segments, usedChars);
        blocks.push({ kind: 'paragraph', segments, raw: bulletMatch[2], bulletPrefix: prefix });
        continue;
      }

      const segments = parseInlineSegments(trimmed);
      collectSegmentChars(segments, usedChars);
      blocks.push({ kind: 'paragraph', segments, raw: trimmed });
    }
  };

  while ((match = blockMathPattern.exec(text)) !== null) {
    if (match.index > cursor) {
      pushProseChunk(text.slice(cursor, match.index));
    }
    const rawLatex = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (rawLatex) {
      const ast = parseLatexMath(rawLatex);
      collectMathNodeChars(ast, usedChars);
      blocks.push({ kind: 'displayMath', rawLatex, ast });
    }
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) {
    pushProseChunk(text.slice(cursor));
  }

  // trim trailing blank lines
  while (blocks.length > 0 && blocks[blocks.length - 1].kind === 'blankLine') {
    blocks.pop();
  }

  // check for unclosed delimiters to help users spot broken pastes
  const openBracketMath = (text.match(/\\\[/g) ?? []).length;
  const closeBracketMath = (text.match(/\\\]/g) ?? []).length;
  if (openBracketMath !== closeBracketMath) {
    warnings.push('Unmatched \\[ or \\] display math delimiter detected. Check your pasted LaTeX.');
  }

  return {
    blocks,
    usedCharKeys: Array.from(usedChars),
    warnings,
  };
}
