import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Filter, Search, Trash2 } from 'lucide-react';
import type { GlyphCategory, ScriptCalibration, StoredGlyph, Stroke } from '../../types/handwriting';
import {
  CHARACTER_BY_KEY,
  CHARACTER_CATALOG,
  GLYPH_CATEGORIES,
  getCharactersByCategory,
} from '../../data/character-catalog';
import { countCompletedVariants } from '../../hooks/use-handwriting-store';
import { GlyphCard } from './GlyphCard';
import { GlyphDrawModal } from './GlyphDrawModal';
import { ScriptCalibrationPanel } from './ScriptCalibrationPanel';

interface HandwritingStudioProps {
  glyphs: Record<string, StoredGlyph>;
  calibration: ScriptCalibration;
  usedInAssignment: string[];
  stats: {
    totalChars: number;
    totalVariantsPossible: number;
    totalDrawnVariants: number;
    startedChars: number;
    completedChars: number;
  };
  externalOpenCharKey?: string | null;
  onClearExternalOpen?: () => void;
  onSaveVariant: (charKey: string, version: 1 | 2 | 3 | 4, strokes: Stroke[]) => void;
  onUpdateCalibration: (patch: Partial<ScriptCalibration>) => void;
  onClearAll: () => void;
  onGoToComposer: () => void;
}

export function HandwritingStudio({
  glyphs,
  calibration,
  usedInAssignment,
  stats,
  externalOpenCharKey,
  onClearExternalOpen,
  onSaveVariant,
  onUpdateCalibration,
  onClearAll,
  onGoToComposer,
}: HandwritingStudioProps) {
  const [activeCategory, setActiveCategory] = useState<GlyphCategory>('lowercase');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAssignmentNeeded, setOnlyAssignmentNeeded] = useState(false);
  const [openCharKey, setOpenCharKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const effectiveOpenKey = externalOpenCharKey ?? openCharKey;
  const usedSet = useMemo(() => new Set(usedInAssignment), [usedInAssignment]);

  useEffect(() => {
    if (!externalOpenCharKey) return;
    const targetDef = CHARACTER_BY_KEY[externalOpenCharKey];
    if (targetDef) {
      setActiveCategory(targetDef.category);
      setOnlyAssignmentNeeded(false);
      setSearchQuery('');
    }
  }, [externalOpenCharKey]);

  const missingInAssignmentCount = useMemo(
    () =>
      usedInAssignment.filter((k) => CHARACTER_BY_KEY[k] && countCompletedVariants(glyphs[k]) < 4).length,
    [usedInAssignment, glyphs]
  );

  const displayedCharacters = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    let pool = query || onlyAssignmentNeeded ? CHARACTER_CATALOG : getCharactersByCategory(activeCategory);

    if (onlyAssignmentNeeded) {
      pool = pool.filter((item) => usedSet.has(item.key));
    }

    if (query) {
      pool = pool.filter(
        (item) =>
          item.key.toLowerCase().includes(query) ||
          item.display.toLowerCase().includes(query) ||
          item.name.toLowerCase().includes(query) ||
          (item.latexAliases?.some((a) => a.toLowerCase().includes(query)) ?? false)
      );
    }

    return pool;
  }, [activeCategory, searchQuery, onlyAssignmentNeeded, usedSet]);

  const handleCloseModal = () => {
    setOpenCharKey(null);
    onClearExternalOpen?.();
  };

  const handleNavigate = (direction: 'prev' | 'next' | 'next-unfinished') => {
    if (!effectiveOpenKey) return;
    const list = displayedCharacters.length > 0 ? displayedCharacters : CHARACTER_CATALOG;
    const idx = list.findIndex((c) => c.key === effectiveOpenKey);

    if (direction === 'prev') {
      const nextIdx = idx <= 0 ? list.length - 1 : idx - 1;
      onClearExternalOpen?.();
      setOpenCharKey(list[nextIdx].key);
      return;
    }

    if (direction === 'next') {
      const nextIdx = idx < 0 || idx >= list.length - 1 ? 0 : idx + 1;
      onClearExternalOpen?.();
      setOpenCharKey(list[nextIdx].key);
      return;
    }

    // next-unfinished: scan forward in current list, then across full catalog
    for (let step = 1; step <= list.length; step++) {
      const candidate = list[(Math.max(0, idx) + step) % list.length];
      if (countCompletedVariants(glyphs[candidate.key]) < 4) {
        onClearExternalOpen?.();
        setOpenCharKey(candidate.key);
        return;
      }
    }
    const anyUnfinished = CHARACTER_CATALOG.find((c) => countCompletedVariants(glyphs[c.key]) < 4);
    if (anyUnfinished) {
      onClearExternalOpen?.();
      setActiveCategory(anyUnfinished.category);
      setOpenCharKey(anyUnfinished.key);
    }
  };

  const activeCategoryMeta = GLYPH_CATEGORIES.find((c) => c.id === activeCategory)!;
  const openDefinition = effectiveOpenKey ? CHARACTER_BY_KEY[effectiveOpenKey] : undefined;
  const progressPct = Math.round((stats.totalDrawnVariants / stats.totalVariantsPossible) * 100);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* compact progress & workflow hero bar */}
      <section className="mb-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[28px]">
              Teach ScriptSheet Your Handwriting
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Click any letter, digit, bracket, or calculus symbol (<span className="font-code">∫</span>,{' '}
              <span className="font-code">π</span>, <span className="font-code">θ</span>) to draw{' '}
              <strong className="font-semibold text-[var(--ink-primary)]">4 natural versions</strong>. Each time
              a character appears in your assignment, a different version is chosen automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setOnlyAssignmentNeeded((prev) => !prev);
                setSearchQuery('');
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                onlyAssignmentNeeded
                  ? 'border-[var(--accent-pen)] bg-[var(--accent-pen)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Only Symbols in Current Math ({missingInAssignmentCount} left)
            </button>

            <button
              type="button"
              onClick={onGoToComposer}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800"
            >
              Paste Math Solution
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* progress bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex flex-1 items-center gap-3">
            <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent-pen)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-[var(--ink-primary)] whitespace-nowrap">
              {stats.totalDrawnVariants} / {stats.totalVariantsPossible} versions drawn
            </span>
            <span className="hidden text-xs text-[var(--ink-muted)] sm:inline">
              ({stats.completedChars} full 4/4 · {stats.startedChars} started · undrawn symbols use matching
              handwritten fallback)
            </span>
          </div>

          {stats.totalDrawnVariants > 0 && (
            <div>
              {confirmClear ? (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-medium text-red-700">Erase all drawn glyphs?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="rounded bg-red-600 px-2 py-1 font-semibold text-white hover:bg-red-700"
                  >
                    Yes, Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded border border-[var(--border-strong)] px-2 py-1 font-medium text-[var(--ink-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-muted)] hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset All
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* category tabs & search bar */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="tablist" aria-label="Character categories" className="flex flex-wrap items-center gap-1.5">
          {GLYPH_CATEGORIES.map((cat) => {
            const catChars = getCharactersByCategory(cat.id);
            const catStarted = catChars.filter((c) => countCompletedVariants(glyphs[c.key]) > 0).length;
            const isSelected = !onlyAssignmentNeeded && !searchQuery.trim() && activeCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveCategory(cat.id);
                  setOnlyAssignmentNeeded(false);
                  setSearchQuery('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{cat.shortLabel}</span>
                <span className="hidden xl:inline font-normal opacity-80">
                  {cat.id === 'arithmetic'
                    ? 'Arithmetic'
                    : cat.id === 'calculus'
                      ? 'Calculus'
                      : cat.id === 'brackets'
                        ? 'Brackets'
                        : cat.id === 'scripts'
                          ? 'Scripts'
                          : ''}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  {catStarted}/{catChars.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* search symbol */}
        <div className="relative w-full md:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find symbol (e.g. pi, theta, int)..."
            aria-label="Search symbols"
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-9 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pen)] focus:outline-none"
          />
        </div>
      </div>

      {/* category description banner */}
      {!onlyAssignmentNeeded && !searchQuery.trim() && (
        <div className="mb-4 flex items-center justify-between text-xs text-[var(--ink-secondary)]">
          <p>
            <strong className="font-semibold text-[var(--ink-primary)]">{activeCategoryMeta.label}:</strong>{' '}
            {activeCategoryMeta.description}
          </p>
        </div>
      )}

      {/* interactive superscript/subscript placement calibrator inside Scripts tab */}
      {!onlyAssignmentNeeded && !searchQuery.trim() && activeCategory === 'scripts' && (
        <ScriptCalibrationPanel
          calibration={calibration}
          glyphs={glyphs}
          onChange={onUpdateCalibration}
        />
      )}

      {/* character cards grid */}
      {displayedCharacters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-14 text-center">
          <p className="text-sm font-medium text-[var(--ink-primary)]">No matching symbols found</p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Try clearing your search or switching to another character category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
          {displayedCharacters.map((def) => (
            <GlyphCard
              key={def.key}
              definition={def}
              stored={glyphs[def.key]}
              isNeededInAssignment={usedSet.has(def.key)}
              onOpen={(key) => {
                onClearExternalOpen?.();
                setOpenCharKey(key);
              }}
            />
          ))}
        </div>
      )}

      {/* character drawing modal with 1-2-3-4 version bar below canvas */}
      {openDefinition && (
        <GlyphDrawModal
          definition={openDefinition}
          stored={glyphs[openDefinition.key]}
          onSaveVariant={onSaveVariant}
          onClose={handleCloseModal}
          onNavigate={handleNavigate}
        />
      )}
    </div>
  );
}
