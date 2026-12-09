import { EventPlanSession } from '../shared/types.ts';

const SESSIONS_STORAGE_KEY = 'triad_eventops_sessions_v1';
const ACTIVE_SESSION_KEY = 'triad_eventops_active_session_v1';

export function loadSessions(): EventPlanSession[] {
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is EventPlanSession =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.input)
    );
  } catch {
    return [];
  }
}

export function saveSessions(sessions: EventPlanSession[]): void {
  try {
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions.slice(0, 25)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadActiveSessionId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_SESSION_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
