import {
  ArrowRight,
  FolderPlus,
  Layers,
  LayoutGrid,
  Moon,
  Plus,
  Search,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../lib/theme.ts';
import { EventPlanSession } from '../shared/types.ts';
import { formatINR } from '../shared/validators.ts';
import { NavPage } from './AppShell.tsx';
import { WorkspaceTab } from './workspace/types.ts';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sessions: EventPlanSession[];
  activeSessionId: string | null;
  onNavigate: (page: NavPage) => void;
  onOpenWorkspaceTab: (tab: WorkspaceTab) => void;
  onSelectSession: (sessionId: string) => void;
  onLoadSample: () => void;
}

export function CommandPalette({
  open,
  onClose,
  sessions,
  activeSessionId,
  onNavigate,
  onOpenWorkspaceTab,
  onSelectSession,
  onLoadSample,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const commands = useMemo(() => {
    const base = [
      {
        id: 'nav-new',
        label: 'New Event',
        group: 'Navigation',
        shortcut: 'N',
        icon: Plus,
        run: () => onNavigate('create'),
      },
      {
        id: 'action-sample',
        label: 'Load Sample Corporate Event Plan',
        group: 'Actions',
        icon: FolderPlus,
        run: () => onLoadSample(),
      },
      {
        id: 'action-theme',
        label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        group: 'Preferences',
        icon: isDark ? Sun : Moon,
        run: () => toggleTheme(),
      },
      {
        id: 'nav-overview',
        label: 'Overview',
        group: 'Navigation',
        icon: LayoutGrid,
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-workspace',
        label: 'Event Workspace',
        group: 'Navigation',
        icon: Layers,
        run: () => onNavigate('workspace'),
      },
      {
        id: 'nav-logs',
        label: 'Agent Logs',
        group: 'Navigation',
        icon: Terminal,
        run: () => onNavigate('logs'),
      },
      ...(activeSessionId
        ? [
            {
              id: 'tab-schedule',
              label: 'Workspace · Schedule',
              group: 'Workspace Tabs',
              icon: ArrowRight,
              run: () => onOpenWorkspaceTab('schedule'),
            },
            {
              id: 'tab-budget',
              label: 'Workspace · Budget & Charts',
              group: 'Workspace Tabs',
              icon: ArrowRight,
              run: () => onOpenWorkspaceTab('budget'),
            },
            {
              id: 'tab-checklist',
              label: 'Workspace · Checklist',
              group: 'Workspace Tabs',
              icon: ArrowRight,
              run: () => onOpenWorkspaceTab('checklist'),
            },
            {
              id: 'tab-audit',
              label: 'Workspace · Audit & Revision Diff',
              group: 'Workspace Tabs',
              icon: ArrowRight,
              run: () => onOpenWorkspaceTab('audit'),
            },
          ]
        : []),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [query, activeSessionId, isDark, toggleTheme, onNavigate, onOpenWorkspaceTab, onLoadSample]);

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions.slice(0, 5);
    return sessions.filter(
      (s) =>
        s.input.eventType.toLowerCase().includes(q) ||
        s.input.eventDate.includes(q)
    );
  }, [query, sessions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command menu"
    >
      <div className="fixed inset-0 bg-slate-950/40" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-3.5 h-11 border-b border-[#E5E7EB] dark:border-[#1F2937]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, tab, theme, or session..."
            className="flex-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5 divide-y divide-[#E5E7EB] dark:divide-[#1F2937]">
          <div className="py-1">
            {commands.length === 0 ? (
              <p className="px-3.5 py-2 text-xs text-slate-400 dark:text-slate-500">
                No matching commands
              </p>
            ) : (
              commands.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      cmd.run();
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors text-left"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                      <span className="font-medium">{cmd.label}</span>
                    </span>
                    {cmd.shortcut && (
                      <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 dark:bg-[#0B0F17] border border-[#E5E7EB] dark:border-[#334155] rounded text-slate-500 dark:text-slate-400">
                        {cmd.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {filteredSessions.length > 0 && (
            <div className="py-1">
              <p className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Sessions
              </p>
              {filteredSessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => {
                    onSelectSession(session.id);
                    onNavigate('workspace');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors text-left"
                >
                  <span className="font-medium truncate">{session.input.eventType}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {session.input.eventDate} · {formatINR(session.input.totalBudgetInr)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
