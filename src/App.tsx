import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, NavPage } from './components/AppShell.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { PrintableReport } from './components/PrintableReport.tsx';
import { WorkspaceTab } from './components/workspace/types.ts';
import { generateEventPlanStream, runStressTestStream } from './lib/apiClient.ts';
import { exportSessionJson } from './lib/exportUtils.ts';
import { createSampleEventSession } from './lib/sampleSession.ts';
import {
  loadActiveSessionId,
  loadSessions,
  saveActiveSessionId,
  saveSessions,
} from './lib/storage.ts';
import { AgentLogsPage } from './pages/AgentLogsPage.tsx';
import { CreateEventPage } from './pages/CreateEventPage.tsx';
import { EventWorkspacePage } from './pages/EventWorkspacePage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import {
  EventInput,
  EventPlanSession,
  ExecutionEvent,
  StressTestScenario,
} from './shared/types.ts';

function loadInitialState(): { sessions: EventPlanSession[]; activeId: string | null } {
  const loaded = loadSessions();
  const savedId = loadActiveSessionId();
  const activeId =
    savedId && loaded.some((s) => s.id === savedId) ? savedId : loaded[0]?.id ?? null;
  return { sessions: loaded, activeId };
}

export default function App() {
  const initialStateRef = useRef<{ sessions: EventPlanSession[]; activeId: string | null } | null>(
    null
  );
  if (initialStateRef.current === null) {
    initialStateRef.current = loadInitialState();
  }

  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('schedule');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const [sessions, setSessions] = useState<EventPlanSession[]>(
    () => initialStateRef.current!.sessions
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    () => initialStateRef.current!.activeId
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [activeStressScenario, setActiveStressScenario] = useState<StressTestScenario | null>(null);
  const [liveEvents, setLiveEvents] = useState<ExecutionEvent[]>([]);
  const [liveInput, setLiveInput] = useState<EventInput | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const latestSessionsRef = useRef(sessions);
  latestSessionsRef.current = sessions;

  // Debounced non-blocking localStorage persistence (flushed on unload)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSessions(sessions);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  useEffect(() => {
    const flush = () => saveSessions(latestSessionsRef.current);
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  useEffect(() => {
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId]);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Global keyboard shortcuts: ⌘K / Ctrl+K for Command Palette, N for New Event
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || commandPaletteOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActivePage('create');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const handleSubmitPlan = useCallback((input: EventInput) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsGenerating(true);
    setActiveStressScenario(null);
    setLiveEvents([]);
    setLiveInput(input);
    setStreamError(null);
    setActivePage('workspace');
    setWorkspaceTab('schedule');

    void generateEventPlanStream(
      input,
      {
        onEvent: (event) => {
          setLiveEvents((prev) => [...prev, event]);
        },
        onComplete: (newSession) => {
          setSessions((prev) => [newSession, ...prev.filter((s) => s.id !== newSession.id)]);
          setActiveSessionId(newSession.id);
          setIsGenerating(false);
        },
        onError: (message) => {
          setStreamError(message);
          setIsGenerating(false);
        },
      },
      controller.signal
    );
  }, []);

  const handleSimulateDisruption = useCallback(
    (scenario: StressTestScenario) => {
      if (!activeSession || isGenerating) return;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGenerating(true);
      setActiveStressScenario(scenario);
      setLiveEvents([...activeSession.execution_log]);
      setLiveInput(activeSession.input);
      setStreamError(null);

      void runStressTestStream(
        activeSession,
        scenario,
        {
          onEvent: (event) => {
            setLiveEvents((prev) => [...prev, event]);
          },
          onComplete: (updatedSession) => {
            setSessions((prev) =>
              prev.map((s) => (s.id === updatedSession.id ? updatedSession : s))
            );
            setLiveInput(updatedSession.input);
            setIsGenerating(false);
            setActiveStressScenario(null);
          },
          onError: (message) => {
            setStreamError(message);
            setIsGenerating(false);
            setActiveStressScenario(null);
          },
        },
        controller.signal
      );
    },
    [activeSession, isGenerating]
  );

  const handleCancelGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
    setActiveStressScenario(null);
  }, []);

  const handleSelectSession = useCallback((id: string) => {
    setActiveSessionId(id);
  }, []);

  const handleOpenWorkspace = useCallback((id: string) => {
    setActiveSessionId(id);
    setActivePage('workspace');
  }, []);

  const handleOpenWorkspaceTab = useCallback((tab: WorkspaceTab) => {
    setWorkspaceTab(tab);
    setActivePage('workspace');
  }, []);

  const handleNavigateCreate = useCallback(() => {
    setActivePage('create');
  }, []);

  const handleOpenCommandPalette = useCallback(() => {
    setCommandPaletteOpen(true);
  }, []);

  const handleCloseCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false);
  }, []);

  const handleLoadSample = useCallback(() => {
    const sample = createSampleEventSession();
    setSessions((prev) => [sample, ...prev]);
    setActiveSessionId(sample.id);
    setStreamError(null);
    setWorkspaceTab('budget');
    setActivePage('workspace');
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (activeSessionId === id) {
          setActiveSessionId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    },
    [activeSessionId]
  );

  const handleToggleTask = useCallback((sessionId: string, taskId: string) => {
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session;
        const exists = session.completed_task_ids.includes(taskId);
        const completed_task_ids = exists
          ? session.completed_task_ids.filter((id) => id !== taskId)
          : [...session.completed_task_ids, taskId];
        return { ...session, completed_task_ids };
      })
    );
  }, []);

  const handleUpdateWindowStart = useCallback(
    (sessionId: string, newStartTime: string | null) => {
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== sessionId) return session;
          if (!newStartTime) {
            const { schedule_window_override: _removed, ...rest } = session;
            return rest;
          }
          return {
            ...session,
            schedule_window_override: {
              start_time: newStartTime,
              updated_at: new Date().toISOString(),
            },
          };
        })
      );
    },
    []
  );

  const handlePrintReport = useCallback(() => {
    setIsPrinting(true);
    window.requestAnimationFrame(() => {
      window.print();
    });
  }, []);

  const handleExportJson = useCallback(() => {
    if (activeSession) {
      exportSessionJson(activeSession);
    }
  }, [activeSession]);

  const retryInput = liveInput ?? activeSession?.input ?? null;
  const handleRetryPlan = useMemo(
    () => (retryInput ? () => handleSubmitPlan(retryInput) : undefined),
    [retryInput, handleSubmitPlan]
  );

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        sessions={sessions}
        activeSession={activeSession}
        onSelectSession={handleSelectSession}
        onOpenCommandPalette={handleOpenCommandPalette}
        isGenerating={isGenerating}
        onExportJson={activeSession ? handleExportJson : undefined}
        onPrintReport={activeSession ? handlePrintReport : undefined}
      >
        {activePage === 'overview' && (
          <OverviewPage
            sessions={sessions}
            activeSessionId={activeSessionId}
            onCreateNew={handleNavigateCreate}
            onLoadSample={handleLoadSample}
            onOpenWorkspace={handleOpenWorkspace}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {activePage === 'create' && (
          <CreateEventPage
            onSubmitPlan={handleSubmitPlan}
            onLoadSample={handleLoadSample}
            isGenerating={isGenerating}
            serverError={streamError}
          />
        )}

        {activePage === 'workspace' && (
          <EventWorkspacePage
            session={activeSession}
            activeTab={workspaceTab}
            onChangeTab={setWorkspaceTab}
            liveEvents={liveEvents}
            liveInput={liveInput}
            isGenerating={isGenerating}
            activeStressScenario={activeStressScenario}
            streamError={streamError}
            onCancelGeneration={handleCancelGeneration}
            onRetryPlan={handleRetryPlan}
            onCreateNew={handleNavigateCreate}
            onLoadSample={handleLoadSample}
            onSimulateDisruption={handleSimulateDisruption}
            onToggleTask={handleToggleTask}
            onUpdateWindowStart={handleUpdateWindowStart}
          />
        )}

        {activePage === 'logs' && (
          <AgentLogsPage
            session={activeSession}
            liveEvents={liveEvents}
            isGenerating={isGenerating}
            onCreateNew={handleNavigateCreate}
            onLoadSample={handleLoadSample}
          />
        )}
      </AppShell>

      {commandPaletteOpen && (
        <CommandPalette
          open={commandPaletteOpen}
          onClose={handleCloseCommandPalette}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onNavigate={setActivePage}
          onOpenWorkspaceTab={handleOpenWorkspaceTab}
          onSelectSession={handleSelectSession}
          onLoadSample={handleLoadSample}
        />
      )}

      {isPrinting && <PrintableReport session={activeSession} />}
    </>
  );
}
