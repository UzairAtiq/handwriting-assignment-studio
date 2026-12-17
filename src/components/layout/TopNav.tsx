import { useRef } from 'react';
import { Download, FileText, PenTool, ScrollText, Upload } from 'lucide-react';

export type StudioTab = 'handwriting' | 'composer' | 'sheet';

interface TopNavProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  startedChars: number;
  totalChars: number;
  pageCount: number;
  onExportProfile: () => void;
  onImportProfile: (fileText: string) => void;
}

export function TopNav({
  activeTab,
  onSelectTab,
  startedChars,
  totalChars,
  pageCount,
  onExportProfile,
  onImportProfile,
}: TopNavProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportProfile(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const navItems: Array<{
    id: StudioTab;
    step: string;
    label: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'handwriting',
      step: '1',
      label: 'My Handwriting',
      badge: `${startedChars}/${totalChars}`,
      icon: <PenTool className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'composer',
      step: '2',
      label: 'Paste & Format Math',
      icon: <FileText className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'sheet',
      step: '3',
      label: 'Handwritten Sheet',
      badge: `${pageCount} ${pageCount === 1 ? 'pg' : 'pgs'}`,
      icon: <ScrollText className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* brand mark */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ink-primary)] text-white">
            <PenTool className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="font-editorial text-lg leading-tight font-semibold tracking-tight text-[var(--ink-primary)]">
              ScriptSheet
            </div>
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              Handwritten Math Assignment Studio
            </div>
          </div>
        </div>

        {/* primary 3-step studio tabs */}
        <nav aria-label="Studio workflow" className="order-3 flex w-full items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 md:order-2 md:w-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors md:flex-initial ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs ring-1 ring-[var(--border-hairline)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                    isActive
                      ? 'bg-[var(--accent-pen)] text-white'
                      : 'bg-[var(--bg-hover)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {item.step}
                </span>
                <span className="hidden sm:inline">{item.icon}</span>
                <span className="whitespace-nowrap">{item.label}</span>
                {item.badge && (
                  <span
                    className={`hidden rounded px-1.5 py-0.5 text-[11px] font-semibold lg:inline ${
                      isActive
                        ? 'bg-[var(--accent-pen-soft)] text-[var(--accent-pen)]'
                        : 'bg-[var(--bg-hover)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* handwriting profile backup/restore actions */}
        <div className="order-2 flex items-center gap-1.5 md:order-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import saved handwriting JSON"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Import</span>
          </button>
          <button
            type="button"
            onClick={onExportProfile}
            title="Export your handwriting profile as JSON"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Backup</span>
          </button>
        </div>
      </div>
    </header>
  );
}
