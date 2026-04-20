import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'fg.sessions.v1';
const MAX_SESSIONS = 20;

function safeLoad() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeSave(sessions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    /* storage full / disabled — ignore */
  }
}

export function useSessionHistory() {
  const [sessions, setSessions] = useState(safeLoad);

  useEffect(() => {
    safeSave(sessions);
  }, [sessions]);

  const append = useCallback((entry) => {
    setSessions((prev) => {
      const next = [entry, ...prev].slice(0, MAX_SESSIONS);
      return next;
    });
  }, []);

  const clear = useCallback(() => setSessions([]), []);

  return { sessions, append, clear };
}
