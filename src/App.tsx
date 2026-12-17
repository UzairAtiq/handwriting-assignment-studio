import { useMemo, useState } from 'react';
import { TopNav, type StudioTab } from './components/layout/TopNav';
import { HandwritingStudio } from './components/handwriting/HandwritingStudio';
import { AssignmentComposer } from './components/composer/AssignmentComposer';
import { HandwrittenSheetStudio } from './components/sheet/HandwrittenSheetStudio';
import { useHandwritingStore } from './hooks/use-handwriting-store';
import { parseAssignmentDocument } from './engine/latex-parser';
import { preparePaginatedPages } from './engine/page-renderer';

export function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('handwriting');
  const [jumpToCharKey, setJumpToCharKey] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const store = useHandwritingStore();

  const parsedAssignment = useMemo(
    () => parseAssignmentDocument(store.assignmentText),
    [store.assignmentText]
  );

  const preparedPages = useMemo(
    () =>
      preparePaginatedPages(
        parsedAssignment.blocks,
        store.glyphs,
        store.calibration,
        store.settings,
        store.lineOverrides
      ),
    [parsedAssignment.blocks, store.glyphs, store.calibration, store.settings, store.lineOverrides]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleImportProfile = async (fileText: string) => {
    try {
      const count = await store.importProfileJson(fileText);
      showToast(`Imported handwriting profile (${count} characters restored).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import handwriting file.');
    }
  };

  const handleDrawSpecificSymbol = (charKey: string) => {
    setJumpToCharKey(charKey);
    setActiveTab('handwriting');
  };

  if (!store.isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-desk)]">
        <div className="text-center">
          <div className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
            Loading ScriptSheet...
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Restoring your saved handwriting from browser memory
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-desk)] text-[var(--ink-primary)]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        startedChars={store.stats.startedChars}
        totalChars={store.stats.totalChars}
        pageCount={preparedPages.pages.length}
        onExportProfile={() => {
          store.exportProfileJson();
          showToast('Handwriting profile backup downloaded.');
        }}
        onImportProfile={handleImportProfile}
      />

      <main>
        {activeTab === 'handwriting' && (
          <HandwritingStudio
            glyphs={store.glyphs}
            calibration={store.calibration}
            usedInAssignment={parsedAssignment.usedCharKeys}
            stats={store.stats}
            externalOpenCharKey={jumpToCharKey}
            onClearExternalOpen={() => setJumpToCharKey(null)}
            onSaveVariant={store.saveGlyphVariant}
            onUpdateCalibration={store.updateCalibration}
            onClearAll={() => {
              void store.clearAllHandwriting();
              showToast('All drawn handwriting cleared.');
            }}
            onGoToComposer={() => setActiveTab('composer')}
          />
        )}

        {activeTab === 'composer' && (
          <AssignmentComposer
            assignmentText={store.assignmentText}
            parsed={parsedAssignment}
            header={store.header}
            glyphs={store.glyphs}
            onChangeText={store.setAssignmentText}
            onChangeHeader={store.updateHeader}
            onDrawSymbol={handleDrawSpecificSymbol}
            onGoToSheet={() => setActiveTab('sheet')}
          />
        )}

        {activeTab === 'sheet' && (
          <HandwrittenSheetStudio
            prepared={preparedPages}
            header={store.header}
            glyphs={store.glyphs}
            calibration={store.calibration}
            settings={store.settings}
            lineOverrides={store.lineOverrides}
            userDrawnCount={store.stats.startedChars}
            onUpdateSettings={store.updateSettings}
            onRerollSeed={store.rerollRandomSeed}
            onUpdateLineOverride={store.updateLineOverride}
            onResetLineOverride={store.resetLineOverride}
            onGoToComposer={() => setActiveTab('composer')}
            onGoToHandwriting={() => setActiveTab('handwriting')}
          />
        )}
      </main>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
