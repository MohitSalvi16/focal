import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Thin wrapper over the Notifications API with a cooldown so we never spam
 * the user. Falls back silently when notifications are unsupported or denied.
 */
const COOLDOWN_MS = 90_000;

export function useNotifications() {
  const [permission, setPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const lastSentRef = useRef(0);

  const request = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') {
      setPermission('granted');
      return 'granted';
    }
    try {
      const next = await Notification.requestPermission();
      setPermission(next);
      return next;
    } catch {
      return 'denied';
    }
  }, []);

  const notify = useCallback((title, body, { force = false } = {}) => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    const now = Date.now();
    if (!force && now - lastSentRef.current < COOLDOWN_MS) return false;
    lastSentRef.current = now;
    try {
      new Notification(title, { body, silent: false });
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
  }, []);

  return { permission, request, notify };
}
