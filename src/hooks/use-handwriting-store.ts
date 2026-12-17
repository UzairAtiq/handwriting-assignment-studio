import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GlyphVariant, ScriptCalibration, StoredGlyph, Stroke } from '../types/handwriting';
import type { AssignmentHeader, LineOverride, RealismSettings } from '../types/page-settings';
import { DEFAULT_ASSIGNMENT_HEADER, DEFAULT_REALISM_SETTINGS } from '../types/page-settings';
import { CHARACTER_CATALOG, DEFAULT_SCRIPT_CALIBRATION } from '../data/character-catalog';
import { SAMPLE_ASSIGNMENTS } from '../data/sample-assignments';
import { computeGlyphBounds } from '../engine/stroke-utils';
import {
  buildProfileExport,
  clearAllGlyphsInDb,
  loadAllGlyphs,
  loadWorkspaceMeta,
  parseProfileImport,
  saveGlyphToDb,
  saveMetaValue,
} from '../storage/handwriting-db';

export function countCompletedVariants(glyph?: StoredGlyph): number {
  if (!glyph) return 0;
  let count = 0;
  for (const v of [1, 2, 3, 4] as const) {
    if (glyph.variants[v] && glyph.variants[v]!.strokes.length > 0) {
      count++;
    }
  }
  return count;
}

export function useHandwritingStore() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [glyphs, setGlyphs] = useState<Record<string, StoredGlyph>>({});
  const [calibration, setCalibrationState] = useState<ScriptCalibration>(DEFAULT_SCRIPT_CALIBRATION);
  const [settings, setSettingsState] = useState<RealismSettings>(DEFAULT_REALISM_SETTINGS);
  const [header, setHeaderState] = useState<AssignmentHeader>(DEFAULT_ASSIGNMENT_HEADER);
  const [assignmentText, setAssignmentTextState] = useState<string>(SAMPLE_ASSIGNMENTS[0].content);
  const [lineOverrides, setLineOverridesState] = useState<Record<string, LineOverride>>({});

  // hydrate saved handwriting & workspace from IndexedDB on startup
  useEffect(() => {
    let active = true;
    (async () => {
      const [storedGlyphs, meta] = await Promise.all([loadAllGlyphs(), loadWorkspaceMeta()]);
      if (!active) return;
      setGlyphs(storedGlyphs);
      if (meta.calibration) setCalibrationState(meta.calibration);
      if (meta.settings) setSettingsState({ ...DEFAULT_REALISM_SETTINGS, ...meta.settings });
      if (meta.header) setHeaderState({ ...DEFAULT_ASSIGNMENT_HEADER, ...meta.header });
      if (meta.assignmentText !== null) setAssignmentTextState(meta.assignmentText);
      if (meta.lineOverrides) setLineOverridesState(meta.lineOverrides);
      setIsLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const saveGlyphVariant = useCallback((charKey: string, version: 1 | 2 | 3 | 4, strokes: Stroke[]) => {
    setGlyphs((prev) => {
      const existing: StoredGlyph = prev[charKey] ?? {
        charKey,
        variants: { 1: null, 2: null, 3: null, 4: null },
      };

      const nextVariant: GlyphVariant | null =
        strokes.length > 0
          ? {
              version,
              strokes,
              bounds: computeGlyphBounds(strokes),
              updatedAt: Date.now(),
            }
          : null;

      const updated: StoredGlyph = {
        charKey,
        variants: {
          ...existing.variants,
          [version]: nextVariant,
        },
      };

      void saveGlyphToDb(updated);
      return { ...prev, [charKey]: updated };
    });
  }, []);

  const updateCalibration = useCallback((patch: Partial<ScriptCalibration>) => {
    setCalibrationState((prev) => {
      const next = { ...prev, ...patch };
      void saveMetaValue('scriptCalibration', next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<RealismSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      void saveMetaValue('realismSettings', next);
      return next;
    });
  }, []);

  const rerollRandomSeed = useCallback(() => {
    const newSeed = Math.floor(Math.random() * 899999) + 100000;
    updateSettings({ randomSeed: newSeed });
  }, [updateSettings]);

  const updateHeader = useCallback((patch: Partial<AssignmentHeader>) => {
    setHeaderState((prev) => {
      const next = { ...prev, ...patch };
      void saveMetaValue('assignmentHeader', next);
      return next;
    });
  }, []);

  const setAssignmentText = useCallback((text: string) => {
    setAssignmentTextState(text);
    void saveMetaValue('assignmentText', text);
  }, []);

  const updateLineOverride = useCallback((lineId: string, patch: Partial<LineOverride>) => {
    setLineOverridesState((prev) => {
      const current = prev[lineId] ?? {};
      const next = { ...prev, [lineId]: { ...current, ...patch } };
      void saveMetaValue('lineOverrides', next);
      return next;
    });
  }, []);

  const resetLineOverride = useCallback((lineId: string) => {
    setLineOverridesState((prev) => {
      const next = { ...prev };
      delete next[lineId];
      void saveMetaValue('lineOverrides', next);
      return next;
    });
  }, []);

  const clearAllLineOverrides = useCallback(() => {
    setLineOverridesState({});
    void saveMetaValue('lineOverrides', {});
  }, []);

  const clearAllHandwriting = useCallback(async () => {
    await clearAllGlyphsInDb();
    setGlyphs({});
  }, []);

  const exportProfileJson = useCallback(() => {
    const payload = buildProfileExport(glyphs, calibration);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scriptsheet-handwriting-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [glyphs, calibration]);

  const importProfileJson = useCallback(async (jsonText: string) => {
    const parsed = parseProfileImport(jsonText);
    const entries = Object.values(parsed.glyphs);
    await Promise.all(entries.map((g) => saveGlyphToDb(g)));
    await saveMetaValue('scriptCalibration', parsed.scriptCalibration);
    setGlyphs(parsed.glyphs);
    setCalibrationState(parsed.scriptCalibration);
    return entries.length;
  }, []);

  const stats = useMemo(() => {
    let totalDrawnVariants = 0;
    let startedChars = 0;
    let completedChars = 0;

    for (const def of CHARACTER_CATALOG) {
      const c = countCompletedVariants(glyphs[def.key]);
      totalDrawnVariants += c;
      if (c > 0) startedChars++;
      if (c === 4) completedChars++;
    }

    return {
      totalChars: CHARACTER_CATALOG.length,
      totalVariantsPossible: CHARACTER_CATALOG.length * 4,
      totalDrawnVariants,
      startedChars,
      completedChars,
    };
  }, [glyphs]);

  return {
    isLoaded,
    glyphs,
    calibration,
    settings,
    header,
    assignmentText,
    lineOverrides,
    stats,
    saveGlyphVariant,
    updateCalibration,
    updateSettings,
    rerollRandomSeed,
    updateHeader,
    setAssignmentText,
    updateLineOverride,
    resetLineOverride,
    clearAllLineOverrides,
    clearAllHandwriting,
    exportProfileJson,
    importProfileJson,
  };
}
