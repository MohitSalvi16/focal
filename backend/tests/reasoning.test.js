import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/services/reasoning.js';

test('detects stepped-away when face missing beyond 30s', () => {
  const r = analyze({ focusScore: 20, facePresent: false, sessionTime: 45 });
  assert.equal(r.ruleId, 'stepped_away');
  assert.match(r.reason, /workspace|camera/i);
});

test('detects tab churn', () => {
  const r = analyze({ focusScore: 55, facePresent: true, sessionTime: 120, tabSwitches: 7 });
  assert.equal(r.ruleId, 'tab_churn');
});

test('detects gaze drift (many look-aways)', () => {
  const r = analyze({ focusScore: 55, facePresent: true, lookingAwayCount: 8, sessionTime: 120 });
  assert.equal(r.ruleId, 'gaze_drift');
});

test('flags mental wandering when face is present but score is low', () => {
  const r = analyze({ focusScore: 40, facePresent: true, sessionTime: 200 });
  assert.equal(r.ruleId, 'mental_wander');
});

test('recognizes steady focus state', () => {
  const r = analyze({ focusScore: 85, facePresent: true, sessionTime: 300 });
  assert.equal(r.ruleId, 'steady');
});

test('suggests a break after 25 minutes', () => {
  const r = analyze({ focusScore: 70, facePresent: true, sessionTime: 1600 });
  assert.equal(r.ruleId, 'long_session');
});

test('flags eye fatigue when blink rate is elevated', () => {
  const r = analyze({ focusScore: 70, facePresent: true, sessionTime: 700, blinkRate: 30 });
  assert.equal(r.ruleId, 'eye_fatigue');
});

test('drowsy pattern (repeated sustained eye closure) overrides lesser rules', () => {
  const r = analyze({ focusScore: 40, facePresent: true, sessionTime: 700, drowsyCount: 3 });
  assert.equal(r.ruleId, 'drowsy');
});

test('head-turned pattern detected when head is away more than a third of the time', () => {
  const r = analyze({ focusScore: 60, facePresent: true, sessionTime: 200, headTurnedRatio: 0.5 });
  assert.equal(r.ruleId, 'head_turned');
});

test('repeated yawning surfaces the fatigue rule', () => {
  const r = analyze({ focusScore: 60, facePresent: true, sessionTime: 400, yawns: 3 });
  assert.equal(r.ruleId, 'yawning');
});

test('priority: drowsy beats head_turned beats stepped_away', () => {
  const r = analyze({
    focusScore: 10,
    facePresent: false,
    sessionTime: 400,
    headTurnedRatio: 0.5,
    drowsyCount: 2,
  });
  assert.equal(r.ruleId, 'drowsy');
});

test('every result carries a reason, suggestion, timestamp, and ruleId', () => {
  const r = analyze({ focusScore: 60, facePresent: true, sessionTime: 100 });
  assert.ok(r.reason && r.reason.length > 10);
  assert.ok(r.suggestion && r.suggestion.length > 10);
  assert.ok(r.ruleId);
  assert.ok(r.timestamp);
});

test('missing/undefined input is handled gracefully via defaults', () => {
  const r = analyze({});
  assert.ok(r.reason);
  assert.ok(r.suggestion);
});

test('non-object input is handled gracefully', () => {
  const r = analyze(null);
  assert.ok(r.reason);
  assert.ok(r.suggestion);
});
