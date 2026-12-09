import {
  Download,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  Printer,
  Search,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { useTheme } from '../lib/theme.ts';
import { EventPlanSession } from '../shared/types.ts';
import { formatINR } from '../shared/validators.ts';

export type NavPage = 'overview' | 'create' | 'workspace' | 'logs';

interface NavItem {
  id: NavPage;
  label: string;
  icon: typeof LayoutGrid;
  shortcut?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'create', label: 'New Event', icon: Plus, shortcut: 'N' },
  { id: 'workspace', label: 'Event Workspace', icon: Layers },
  { id: 'logs', label: 'Agent Logs', icon: Terminal },
];

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  sessions: EventPlanSession[];
  activeSession: EventPlanSession | null;
  onSelectSession: (id: string) => void;
  onOpenCommandPalette: () => void;
  isGenerating: boolean;
  onExportJson?: () => void;
  onPrintReport?: () => void;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  sessions,
  activeSession,
  onSelectSession,
  onOpenCommandPalette,
  isGenerating,
  onExportJson,
  onPrintReport,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const activeNav = NAV_ITEMS.find((item) => item.id === activePage) ?? NAV_ITEMS[0];

  const handleNavClick = (page: NavPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white dark:bg-[#111827]">
      {/* Brand Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#1F2937] shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="inline-flex items-center gap-2 text-left focus-visible:rounded"
          aria-label="TRIAD EventOps Intelligence Home"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-slate-900 dark:text-slate-100"
          >
            <rect x="1.5" y="2" width="4" height="14" rx="1" fill="currentColor" />
            <rect x="7" y="5" width="4" height="11" rx="1" fill="#2563EB" />
            <rect x="12.5" y="8" width="4" height="8" rx="1" fill="currentColor" fillOpacity="0.4" />
          </svg>
          <span className="font-[family-name:var(--font-display)] text-sm font-bold tracking-[0.08em] text-slate-900 dark:text-slate-100 whitespace-nowrap">
            TRIAD
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 -mr-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Quick Command Search Trigger */}
      <div className="px-3 pt-3 pb-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenCommandPalette();
          }}
          className="w-full h-8 px-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 bg-[#F9FAFB] dark:bg-[#0B0F17] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E5E7EB] dark:border-[#1F2937] rounded-md transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Quick jump...</span>
          </span>
          <kbd className="px-1 py-0.5 text-[10px] font-mono bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] rounded text-slate-500 dark:text-slate-400 shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* 4 Primary Views */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2.5" aria-label="Primary Navigation">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#2563EB] dark:text-[#3B82F6]' : 'text-slate-400 dark:text-slate-500'
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.shortcut && !isGenerating && (
                    <kbd className="px-1 py-0.5 text-[10px] font-mono text-slate-400 dark:text-slate-500 bg-white dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}

                  {item.id === 'workspace' && isGenerating && (
                    <span className="text-[10px] font-medium text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                      Live
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Compact Session Selector */}
      {sessions.length > 0 && (
        <div className="p-3 border-t border-[#E5E7EB] dark:border-[#1F2937] shrink-0">
          <label
            htmlFor="sidebar-session-select"
            className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            Active Session
          </label>
          <select
            id="sidebar-session-select"
            value={activeSession?.id ?? ''}
            onChange={(e) => {
              onSelectSession(e.target.value);
              if (activePage === 'overview') {
                onNavigate('workspace');
              }
            }}
            className="w-full h-8 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-[#F9FAFB] dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded-md focus:border-[#2563EB] focus:bg-white dark:focus:bg-[#111827] transition-colors"
          >
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.input.eventType} · {session.input.eventDate} ({formatINR(session.input.totalBudgetInr)})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Light / Dark Mode Switch */}
      <div className="p-3 border-t border-[#E5E7EB] dark:border-[#1F2937] shrink-0">
        <div
          role="group"
          aria-label="Theme mode"
          className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#1F2937] rounded-md"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`inline-flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Sun className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`inline-flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              theme === 'dark'
                ? 'bg-slate-800 text-white shadow-2xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Moon className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Dark</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F9FAFB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 no-print">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 py-1.5 focus:bg-white dark:focus:bg-[#111827] focus:border focus:border-[#E5E7EB] dark:focus:border-[#334155] focus:rounded-md focus:text-xs focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Compact 220px Desktop Sidebar */}
      <aside className="hidden lg:block w-[220px] shrink-0 border-r border-[#E5E7EB] dark:border-[#1F2937] bg-white dark:bg-[#111827] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[82vw] h-full bg-white dark:bg-[#111827] border-r border-[#E5E7EB] dark:border-[#1F2937] z-10">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Quiet 48px Top Header */}
        <header className="h-12 bg-white dark:bg-[#111827] border-b border-[#E5E7EB] dark:border-[#1F2937] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="text-slate-400 dark:text-slate-500 font-medium hidden sm:inline whitespace-nowrap">
                TRIAD
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNav.label}
              </span>
              {activeSession && (activePage === 'workspace' || activePage === 'logs') && (
                <>
                  <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 hidden md:inline truncate font-mono tabular-nums">
                    {activeSession.input.eventType} · {activeSession.input.eventDate}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeSession && activePage !== 'create' && onPrintReport && (
              <button
                type="button"
                onClick={onPrintReport}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Print</span>
              </button>
            )}
            {activeSession && activePage !== 'create' && onExportJson && (
              <button
                type="button"
                onClick={onExportJson}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>JSON</span>
              </button>
            )}
            {activePage !== 'create' && (
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>New Event</span>
              </button>
            )}
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 px-4 sm:px-6 py-5 max-w-[1360px] w-full mx-auto"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
