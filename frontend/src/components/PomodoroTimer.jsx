import { useEffect, useState, useRef } from 'react';
import Icon from './Icon.jsx';

const WORK_MS = 25 * 60 * 1000;
const BREAK_MS = 5 * 60 * 1000;

export default function PomodoroTimer({ running, onPhaseChange }) {
  const [phase, setPhase] = useState('work');
  const [endsAt, setEndsAt] = useState(null);
  const [remaining, setRemaining] = useState(WORK_MS);
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;

  useEffect(() => {
    if (!running) {
      setPhase('work');
      setEndsAt(null);
      setRemaining(WORK_MS);
      return;
    }
    if (!endsAt) {
      setEndsAt(Date.now() + WORK_MS);
      setRemaining(WORK_MS);
    }
  }, [running, endsAt]);

  useEffect(() => {
    if (!running || !endsAt) return;
    const id = setInterval(() => {
      const left = endsAt - Date.now();
      if (left <= 0) {
        const nextPhase = phase === 'work' ? 'break' : 'work';
        const nextDuration = nextPhase === 'work' ? WORK_MS : BREAK_MS;
        setPhase(nextPhase);
        setEndsAt(Date.now() + nextDuration);
        setRemaining(nextDuration);
        onPhaseChangeRef.current?.(nextPhase);
      } else {
        setRemaining(left);
      }
    }, 500);
    return () => clearInterval(id);
  }, [running, endsAt, phase]);

  if (!running) return null;

  const mm = Math.floor(remaining / 60000);
  const ss = Math.floor((remaining % 60000) / 1000).toString().padStart(2, '0');
  const total = phase === 'work' ? WORK_MS : BREAK_MS;
  const progress = 1 - remaining / total;

  return (
    <div className={`pomodoro ${phase}`} role="timer" aria-label={`${phase} timer`}>
      <div
        className="pomo-ring"
        style={{ '--p': progress.toFixed(3) }}
        aria-hidden="true"
      >
        <Icon name={phase === 'work' ? 'target' : 'cup'} size={18} />
      </div>
      <div className="pomo-text">
        <span className="pomo-phase">{phase === 'work' ? 'Focus' : 'Break'}</span>
        <span className="pomo-time" aria-live="polite">{mm}:{ss}</span>
      </div>
    </div>
  );
}
