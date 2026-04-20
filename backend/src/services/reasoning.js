/**
 * Rule-based reasoning engine.
 *
 * Distinguishes Focus Guardian from a generic distraction detector: every
 * output explains WHY focus is dropping and prescribes a targeted action
 * grounded in attention research (Pomodoro cadence, 20-20-20 eye rule,
 * micro-planning for vague tasks).
 *
 * Rules are evaluated top-down; the first match wins so higher-priority
 * signals (drowsy > head turned > stepped away > fatigue > drift) override
 * softer ones. Input fields are defensively defaulted so stale/partial
 * client payloads never crash the engine.
 */

const DEFAULTS = {
  focusScore: 100,
  facePresent: true,
  lookingAwayCount: 0,
  sessionTime: 0,
  blinkRate: 15,
  tabSwitches: 0,
  yawns: 0,
  drowsyCount: 0,
  headTurnedRatio: 0,
};

const RULES = [
  {
    id: 'drowsy',
    match: ({ drowsyCount, sessionTime }) => drowsyCount >= 2 && sessionTime > 300,
    reason: 'Your eyes closed for several seconds more than once — a classic pre-sleep pattern.',
    suggestion: 'Stop working. Take a real 10-minute break, drink water, walk, or splash cold water on your face.',
  },
  {
    id: 'head_turned',
    match: ({ headTurnedRatio, sessionTime }) => headTurnedRatio > 0.35 && sessionTime > 60,
    reason: "Your head has been turned away from the screen a lot — something in the room is pulling your attention.",
    suggestion: 'Identify the single source of distraction in your physical space and move, mute, or cover it before restarting.',
  },
  {
    id: 'stepped_away',
    match: ({ facePresent, sessionTime }) => !facePresent && sessionTime > 30,
    reason: "You've stepped away from your workspace — the camera can't see you.",
    suggestion: 'Return to your seat, or set a short timer if you genuinely need a break.',
  },
  {
    id: 'yawning',
    match: ({ yawns, sessionTime }) => yawns >= 2 && sessionTime > 300,
    reason: 'You\'ve yawned multiple times — your body is asking for oxygen, water, or rest.',
    suggestion: 'Stand up for 60 seconds, take 5 deep breaths, and drink a full glass of water before continuing.',
  },
  {
    id: 'tab_churn',
    match: ({ tabSwitches, sessionTime }) => tabSwitches >= 5 && sessionTime > 60,
    reason: 'You are switching tabs frequently — a classic sign of an under-specified task or an open loop pulling your attention.',
    suggestion: 'Close every tab unrelated to your current task. Park one open question on a sticky note and come back to it later.',
  },
  {
    id: 'gaze_drift',
    match: ({ lookingAwayCount, sessionTime }) => lookingAwayCount >= 6 && sessionTime > 60,
    reason: 'Your eyes have drifted off-screen many times in the last minute — often a sign the task feels unclear or too large to hold in your head.',
    suggestion: 'Write the next concrete 5-minute step on paper, then do only that step.',
  },
  {
    id: 'eye_fatigue',
    match: ({ blinkRate, sessionTime }) => blinkRate > 25 && sessionTime > 600,
    reason: "You're blinking faster than usual after 10+ minutes — an early signal of eye fatigue.",
    suggestion: 'Apply the 20-20-20 rule: look at something 20 feet away for 20 seconds.',
  },
  {
    id: 'long_session',
    match: ({ sessionTime }) => sessionTime > 1500,
    reason: "You've been working continuously for over 25 minutes — attention naturally decays past this point.",
    suggestion: 'Take a 5-minute Pomodoro break. Stand up, hydrate, and return.',
  },
  {
    id: 'mental_wander',
    match: ({ focusScore, facePresent }) => facePresent && focusScore < 50,
    reason: 'Your face is on screen but your gaze and focus score are wandering — the task may feel abstract or boring.',
    suggestion: "Verbalize the next step aloud in one sentence. If you can't, the task is too vague — break it down further.",
  },
  {
    id: 'steady',
    match: ({ focusScore }) => focusScore >= 75,
    reason: "You're in a strong focus state right now.",
    suggestion: 'Protect the next 10 minutes: silence notifications, keep momentum.',
  },
];

const DEFAULT_RESULT = {
  id: 'moderate',
  reason: 'Focus is moderate — nothing stands out as a clear blocker.',
  suggestion: 'Pick the single most valuable task and commit to it for 10 minutes.',
};

export function analyze(rawInput) {
  const input = { ...DEFAULTS, ...(rawInput || {}) };
  const matched = RULES.find((r) => r.match(input)) ?? DEFAULT_RESULT;
  return {
    ruleId: matched.id,
    reason: matched.reason,
    suggestion: matched.suggestion,
    focusScore: input.focusScore,
    timestamp: new Date().toISOString(),
  };
}

export const __rulesForTest = RULES;
