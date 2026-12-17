import type { HandwritingProfileExport, ScriptCalibration, StoredGlyph } from '../types/handwriting';
import type { AssignmentHeader, LineOverride, RealismSettings } from '../types/page-settings';

const DB_NAME = 'ScriptSheetHandwritingDB';
const DB_VERSION = 1;
const GLYPHS_STORE = 'glyphs';
const META_STORE = 'meta';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(GLYPHS_STORE)) {
        db.createObjectStore(GLYPHS_STORE, { keyPath: 'charKey' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllGlyphs(): Promise<Record<string, StoredGlyph>> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(GLYPHS_STORE, 'readonly');
      const store = tx.objectStore(GLYPHS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const record: Record<string, StoredGlyph> = {};
        for (const glyph of req.result as StoredGlyph[]) {
          record[glyph.charKey] = glyph;
        }
        resolve(record);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    // fallback if indexedDB is blocked in private mode
    const raw = localStorage.getItem('scriptsheet_glyphs_backup');
    return raw ? (JSON.parse(raw) as Record<string, StoredGlyph>) : {};
  }
}

export async function saveGlyphToDb(glyph: StoredGlyph): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GLYPHS_STORE, 'readwrite');
      tx.objectStore(GLYPHS_STORE).put(glyph);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const raw = localStorage.getItem('scriptsheet_glyphs_backup');
    const existing = raw ? (JSON.parse(raw) as Record<string, StoredGlyph>) : {};
    existing[glyph.charKey] = glyph;
    localStorage.setItem('scriptsheet_glyphs_backup', JSON.stringify(existing));
  }
}

export async function clearAllGlyphsInDb(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GLYPHS_STORE, 'readwrite');
      tx.objectStore(GLYPHS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.removeItem('scriptsheet_glyphs_backup');
  }
}

export async function loadMetaValue<T>(id: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(id);
      req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(`scriptsheet_meta_${id}`);
    return raw ? (JSON.parse(raw) as T) : null;
  }
}

export async function saveMetaValue<T>(id: string, value: T): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ id, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(`scriptsheet_meta_${id}`, JSON.stringify(value));
  }
}

export interface PersistedWorkspaceMeta {
  calibration: ScriptCalibration | null;
  settings: RealismSettings | null;
  header: AssignmentHeader | null;
  assignmentText: string | null;
  lineOverrides: Record<string, LineOverride> | null;
}

export async function loadWorkspaceMeta(): Promise<PersistedWorkspaceMeta> {
  const [calibration, settings, header, assignmentText, lineOverrides] = await Promise.all([
    loadMetaValue<ScriptCalibration>('scriptCalibration'),
    loadMetaValue<RealismSettings>('realismSettings'),
    loadMetaValue<AssignmentHeader>('assignmentHeader'),
    loadMetaValue<string>('assignmentText'),
    loadMetaValue<Record<string, LineOverride>>('lineOverrides'),
  ]);
  return { calibration, settings, header, assignmentText, lineOverrides };
}

export function buildProfileExport(
  glyphs: Record<string, StoredGlyph>,
  scriptCalibration: ScriptCalibration
): HandwritingProfileExport {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    glyphs,
    scriptCalibration,
  };
}

export function parseProfileImport(jsonText: string): HandwritingProfileExport {
  const parsed = JSON.parse(jsonText) as Partial<HandwritingProfileExport>;
  if (!parsed || typeof parsed !== 'object' || !parsed.glyphs || typeof parsed.glyphs !== 'object') {
    throw new Error('Invalid handwriting profile file format.');
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    glyphs: parsed.glyphs,
    scriptCalibration: parsed.scriptCalibration ?? {
      superscriptScale: 0.62,
      subscriptScale: 0.62,
      superscriptRise: 0.36,
      subscriptDrop: 0.16,
      scriptHorizontalGap: 0.02,
    },
  };
}
