import { useEffect, useRef, useState } from 'react';

const LOOKAWAY_DEBOUNCE_MS = 1500;

/**
 * Rolling focus score (0-100) with weighted penalties, exponential smoothing,
 * and debounced counters so the score and rule inputs are stable.
 */
export function useFocusScore({ facePresent, lookingAway, headTurned, yawns, drowsyCount, blinkRate }) {
  const [score, setScore] = useState(100);
  const [lookingAwayCount, setLookingAwayCount] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [scoreHistory, setScoreHistory] = useState([]);
  const wasLookingAwayRef = useRef(false);
  const lastLookAwayAtRef = useRef(0);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setTabSwitches((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const now = performance.now();
    if (lookingAway && !wasLookingAwayRef.current && now - lastLookAwayAtRef.current > LOOKAWAY_DEBOUNCE_MS) {
      setLookingAwayCount((n) => n + 1);
      lastLookAwayAtRef.current = now;
    }
    wasLookingAwayRef.current = lookingAway;
  }, [lookingAway]);

  useEffect(() => {
    const id = setInterval(() => {
      setScore((prev) => {
        let target = 100;
        if (!facePresent) target -= 55;
        if (lookingAway) target -= 22;
        if (headTurned) target -= 18;
        if (tabSwitches > 0) target -= Math.min(20, tabSwitches * 3);
        if (drowsyCount > 0) target -= Math.min(35, drowsyCount * 15);
        if (yawns > 0) target -= Math.min(15, yawns * 5);
        if (blinkRate > 25) target -= 8;
        target = Math.max(0, Math.min(100, target));
        const next = Math.round(prev * 0.72 + target * 0.28);
        setScoreHistory((h) => {
          const tail = [...h, { t: Date.now(), s: next }];
          return tail.length > 240 ? tail.slice(tail.length - 240) : tail;
        });
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [facePresent, lookingAway, headTurned, tabSwitches, drowsyCount, yawns, blinkRate]);

  const resetCounters = () => {
    setLookingAwayCount(0);
    setTabSwitches(0);
    setScore(100);
    setScoreHistory([]);
    lastLookAwayAtRef.current = 0;
  };

  return { score, lookingAwayCount, tabSwitches, scoreHistory, resetCounters };
}
