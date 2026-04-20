/**
 * Gemini-powered suggestion personalizer.
 *
 * The rule engine always produces a safe, generic suggestion.
 * When GEMINI_API_KEY is set AND the user declared a task, we ask Gemini to
 * rewrite the suggestion so it's specific to THAT task.
 * Example:
 *   task="write essay intro" + rule=mental_wander
 *     → "Write only the first sentence of your intro — make it deliberately bad. You can fix it later."
 *
 * Fails closed: returns null on any error so the caller keeps the rule suggestion.
 */

const MODEL = 'gemini-2.5-flash';
const ENDPOINT = (key) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;

const TIMEOUT_MS = 3500;

export async function personalizeSuggestion({ task, ruleId, reason, baseSuggestion, signals }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!task || typeof task !== 'string' || task.trim().length < 3) return null;

  const prompt = [
    'You are a focused-work coach. Rewrite the generic suggestion so it is specific to the user\'s current task.',
    '',
    `User task: "${task.slice(0, 140)}"`,
    `Detected pattern: ${ruleId}`,
    `Observation: ${reason}`,
    `Generic suggestion: ${baseSuggestion}`,
    `Signals: focusScore=${signals.focusScore}, sessionMinutes=${Math.round((signals.sessionTime || 0) / 60)}`,
    '',
    'Rules:',
    '- One sentence, imperative, under 26 words.',
    '- Reference the task concretely (not "your task").',
    '- Do NOT restate the problem.',
    '- No filler like "try to", "consider", "maybe".',
    '- Output only the suggestion text — no quotes, no preamble.',
  ].join('\n');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    const res = await fetch(ENDPOINT(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 80,
          topP: 0.9,
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    return text.replace(/^["'`]|["'`]$/g, '').trim();
  } catch (_err) {
    return null;
  }
}

/**
 * End-of-session report.
 * Produces a short structured focus summary for the user based on aggregated
 * session metrics. Returns null on any failure so the caller can fall back to
 * a rule-based summary.
 */
export async function generateSummary({ task, metrics, timeline }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const safeTimeline = Array.isArray(timeline)
    ? timeline.slice(-30).map((p) => ({ t: p.t, s: p.s }))
    : [];

  const prompt = [
    'You are a focus coach generating a debrief after a work session.',
    '',
    `User task: "${(task || 'unspecified').slice(0, 140)}"`,
    'Session metrics:',
    `- duration: ${Math.round((metrics.sessionTime || 0) / 60)} min`,
    `- average focus score: ${metrics.avgScore}/100`,
    `- peak focus score: ${metrics.peakScore}/100`,
    `- minutes face missing: ${metrics.awayMinutes}`,
    `- look-aways: ${metrics.lookingAwayCount}`,
    `- tab switches: ${metrics.tabSwitches}`,
    `- yawns: ${metrics.yawns || 0}`,
    `- drowsy moments: ${metrics.drowsyCount || 0}`,
    '',
    'Focus-score timeline (score per check-in, newest last):',
    JSON.stringify(safeTimeline),
    '',
    'Write a short JSON object with these exact keys:',
    '{',
    '  "headline": "one line, under 12 words, celebrates or honestly names what happened",',
    '  "what_worked": "one sentence referencing a concrete pattern in the numbers",',
    '  "what_broke_focus": "one sentence naming the most likely root cause",',
    '  "next_action": "one imperative sentence for the NEXT session, specific to the task"',
    '}',
    '',
    'Return ONLY the JSON object. No prose, no markdown, no code fences.',
  ].join('\n');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS * 2);

    const res = await fetch(ENDPOINT(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 300,
          topP: 0.9,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  } catch (_err) {
    return null;
  }
}
