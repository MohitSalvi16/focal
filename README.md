# Focal

**Attention, illuminated — your focus coach for every talk.**
_A private, laptop-side companion for attendees at conferences, workshops, and hackathons._

> Built for **Prompt Wars** · vertical: **Physical Event Experience**

---

## 1. Problem — attention at live events

At conferences, workshops, bootcamps, and hackathons, attendees sit through
hour-long sessions with a laptop open. Notes drift, questions don't land, and
people leave a great talk remembering almost none of it. Organiser-side
"engagement" tools (polls, QR quizzes) treat a thousand different attention
states as one — they can't tell that *you* are fading while the person next
to you is locked in.

**No one has built a private, attendee-side companion that notices attention
slipping in real-time at a physical event and tells you *why* and *what to
do about it*.** Focal is that companion.

## 2. Solution — a pocket focus coach for the seat

Focal is a laptop-side web app for **event attendees**. It:

1. **Watches locally** — face presence, gaze direction, head pose, blink rate,
   yawns, and drowsiness — entirely on-device via MediaPipe. No video leaves
   your machine, which matters a lot in a room full of strangers.
2. **Reasons** about *why* you're losing the thread of the session (vague
   takeaway? mid-afternoon energy dip? head turning toward the neighbour's
   screen?).
3. **Hands off to Gemini 2.5 Flash** to rewrite the advice for the *specific*
   session you said you were attending — e.g., "You're nodding off in the
   Vertex AI talk. Write down the one question you still have and ask it at Q&A."
4. **At session end** Gemini generates a JSON debrief you can save so a
   4-hour conference day becomes 4 clean review cards instead of a blur.

### The differentiator

| Typical tool says      | Focal says                                                                    |
| ---------------------- | ----------------------------------------------------------------------------- |
| "You are distracted."  | "You've drifted off-screen 8 times in the last minute — often a sign the task feels unclear. Write just the opening line of your 'Scaling Gemini' session notes; one sentence, you can expand after." |

### Who this helps at a physical event

| Persona                           | What Focal does for them                                                  |
| --------------------------------- | ------------------------------------------------------------------------- |
| Hackathon participant             | Keeps them coding during long build sessions; Pomodoro + burn-out alerts. |
| Conference attendee at a keynote  | Flags drowsiness ("go get water"), captures a written takeaway.           |
| Workshop student                  | Catches disengagement early so they can re-ask the instructor.            |
| Track chair taking notes on stage | Privacy-first — never uploads their face or the room.                     |

## 3. Brand

- **Name:** Focal
- **Tagline:** _Attention, illuminated._
- **Logo:** a 3D-feel gradient orb (blue→violet) with concentric perspective
  rings and a bright focal point — conveys a camera lens + the point you're
  focused on.
- **Type:** Inter / Segoe UI, tabular numerals on all stats.

## 4. Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Browser (local only)                           │
│                                                                         │
│  Webcam ─▶ MediaPipe FaceLandmarker (blend shapes + transform matrix)   │
│              │                                                          │
│              ▼                                                          │
│    Smoothed signals  ─▶  facePresent | gaze | headYaw/pitch             │
│    (ring buffers,        blinkRate  | yawns | drowsyCount               │
│     hysteresis)          headTurnedRatio                                │
│              │                                                          │
│              ▼                                                          │
│  useFocusScore (weighted 0–100, exponential smoothing)                  │
│              │                                                          │
│              ▼                                                          │
│  Every 15s POST /analyze   │   on End Session: POST /summary            │
└──────────────┬──────────────┴───────────────┬──────────────────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│          Cloud Run (Node 20 + Express, hardened middleware stack)        │
│                                                                          │
│  helmet · compression · rate-limit · CORS allow-list · requestId         │
│  structured JSON logs · graceful shutdown (SIGTERM)                      │
│                                                                          │
│  /analyze ─▶ rule engine (10 rules) ─▶ Gemini personalizer (cached 90s)  │
│                                         └─ skipped for steady/moderate   │
│              │                                                           │
│              ▼                                                           │
│     Firestore `focus_sessions` (optional, async, fire-and-forget)        │
│                                                                          │
│  /summary ─▶ Gemini summary (strict JSON schema) ▶ rule-based fallback   │
│                                                                          │
│  /health  ─▶ uptime, version, feature flags                              │
└──────────────────────────────────────────────────────────────────────────┘
```

## 5. Features

### Detection (frontend, all on-device)
- **Face presence** — temporal smoothing over the last ~1s (ring buffer).
- **Gaze direction** — 8 `eyeLook*` blend shapes.
- **Head pose** — yaw/pitch derived from MediaPipe facial transformation matrix.
- **Blink rate** — rising-edge count per rolling 60s window.
- **Yawn detection** — sustained `jawOpen` above threshold for ≥ 1.5s.
- **Drowsiness** — sustained both-eye closure for ≥ 1s.
- **Tab visibility** — browser `visibilitychange` events, debounced.

### Reasoning (backend)
10 prioritised rules (top-down, first match wins):
1. `drowsy` — ≥ 2 sustained eye closures
2. `head_turned` — head pose away > 35% of window
3. `stepped_away` — face missing > 30s
4. `yawning` — ≥ 2 sustained yawns
5. `tab_churn` — ≥ 5 tab switches
6. `gaze_drift` — ≥ 6 look-aways in a minute
7. `eye_fatigue` — blink rate > 25/min after 10 min
8. `long_session` — > 25 minutes (Pomodoro cue)
9. `mental_wander` — face present but score < 50
10. `steady` — score ≥ 75

Each rule pairs a *reason* (root-cause framing) with a *suggestion* grounded
in attention research (Pomodoro cadence, 20-20-20 eye rule, micro-planning).

### Gemini personalization + throttling
When `GEMINI_API_KEY` is set and the user declared a task, `/analyze` asks
Gemini 2.5 Flash to rewrite the generic suggestion so it references the
concrete task. To keep API usage reasonable:
- **Skipped** for `steady` and `moderate` rules (they don't need task advice).
- **Cached** for 90 seconds per `(task, ruleId)` pair — the same pattern
  hitting repeatedly uses the cache, no repeat API call.
- **Timeout** at 3.5s — falls back to the rule suggestion on failure.

### End-of-session debrief
`/summary` asks Gemini for a strict JSON object:
```json
{
  "headline": "Solid 22-min session, fatigue kicked in at the end.",
  "what_worked": "Peak focus of 94/100 in the first 8 minutes.",
  "what_broke_focus": "Two yawns and 6 look-aways in the last 5 minutes — running on empty.",
  "next_action": "Drink water and stretch 60s before the next session."
}
```
Rendered as a modal + saved to localStorage history (last 20 sessions).

### Productivity features
- **Pomodoro timer** — 25/5 cycle with auto phase-change notifications and a
  ring-progress indicator tinted by phase.
- **Desktop notifications** — for drowsy / stepped-away / long-session alerts,
  with 90s cooldown so we never spam.
- **Session history** — last 20 sessions stored in localStorage; visible on
  the landing screen as score-coded cards.
- **Trend chart** — pure SVG sparkline of focus score over time (no chart lib).
- **Focus Mode** — distraction-stripped UI that dims every panel except your
  declared session and the live AI suggestion.

### UX polish
- **3D-feel logo** (gradient orb + perspective rings) with a subtle 5s float
  animation and tilt-on-hover.
- **Dynamic score ring** — hue shifts with score (green at 100 → red at 0),
  glow tinted to match.
- **Signal tiles** with inline SVG icons; left-border indicator + icon tint
  react to state (good / warn / bad).
- **Gemini tag** — shimmering gradient pill that only appears when the
  current suggestion came from Gemini (not cache, not rule fallback).
- **Button shine** on primary CTAs, glassmorphism on panels, fade-up on
  modals, `prefers-reduced-motion` respected.
- **No emoji** — every icon is inline SVG stroke art, so the UI renders
  identically on Windows, macOS, Linux.

### Production hardening
- **Security:** `helmet` security headers · CORS origin allow-list (env-gated)
  · input validation + clamping · payload size limit (32 KB) · rate limiting
  (120 req/min default, per IP).
- **Observability:** structured JSON logs (Cloud Logging compatible)
  · per-request IDs propagated via `x-request-id` · request duration.
- **Reliability:** SIGTERM graceful shutdown · Gemini timeout (3.5s) ·
  upstream failures never block the rule engine.
- **Frontend resilience:** top-level `ErrorBoundary` · timed fetch helpers
  · network error surfaces inline · localStorage writes wrapped in try/catch.

## 6. Google Services used

| Service                      | Role                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Gemini 2.5 Flash**         | Task-specific suggestion rewrite (`/analyze`) + end-of-session JSON debrief (`/summary`).                         |
| **Cloud Run**                | Both services (API + web) deploy as stateless containers. Multi-stage Dockerfile with `tini` init + HEALTHCHECK.  |
| **Firebase / Firestore**     | Optional `focus_sessions` logging gated on `FIREBASE_PROJECT_ID`. Uses Application Default Credentials on Cloud Run. |
| **MediaPipe** (Google)       | On-device face landmark + blend-shape + transformation-matrix inference — zero server cost, full privacy.         |
| **Cloud Logging** (implicit) | Backend emits structured JSON logs picked up automatically on Cloud Run.                                          |

## 7. Privacy

- **No video frames ever leave the browser.** MediaPipe runs on the device;
  only derived numbers (a boolean, a count, a score) are sent to the backend.
- **No image, audio, or biometric storage** anywhere in the system.
- A visible banner in the UI repeats this: *"100% on-device · no video stored"*.
- Firestore only stores *derived metrics* and reasoning results, never
  images or raw signals.

## 8. Project layout

```
.
├── backend/
│   ├── src/
│   │   ├── index.js              # Express app (hardened) + Gemini cache + graceful shutdown
│   │   ├── lib/
│   │   │   ├── config.js         # Validated runtime config
│   │   │   ├── logger.js         # Structured JSON logger
│   │   │   └── middleware.js     # requestId + logging + error handler
│   │   └── services/
│   │       ├── reasoning.js      # 10 prioritised rules
│   │       ├── gemini.js         # personalizeSuggestion + generateSummary
│   │       └── firestore.js      # Optional session logger
│   ├── tests/
│   │   └── reasoning.test.js     # node:test suite (14 cases)
│   ├── Dockerfile                # Multi-stage + tini + healthcheck
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx               # Dashboard, Focus Mode, session lifecycle
│   │   ├── App.css               # Full visual system (glass panels, float logo, state colors)
│   │   ├── main.jsx              # ErrorBoundary + StrictMode
│   │   ├── components/
│   │   │   ├── Logo.jsx          # 3D-feel SVG logo (gradient orb + perspective rings)
│   │   │   ├── Icon.jsx          # Inline SVG icon set (no emoji anywhere)
│   │   │   ├── WebcamMonitor.jsx
│   │   │   ├── PomodoroTimer.jsx # Ring-progress timer with phase-tinted icon
│   │   │   ├── TrendChart.jsx    # Pure SVG sparkline
│   │   │   ├── SessionSummary.jsx
│   │   │   ├── HistoryPanel.jsx
│   │   │   └── ErrorBoundary.jsx
│   │   ├── hooks/
│   │   │   ├── useFaceDetection.js  # MediaPipe + smoothing + head pose + yawn/drowsy
│   │   │   ├── useFocusScore.js
│   │   │   ├── useNotifications.js
│   │   │   └── useSessionHistory.js
│   │   └── lib/
│   │       └── api.js            # Timed fetch helpers
│   ├── public/
│   │   └── favicon.svg
│   ├── index.html
│   ├── vite.config.js
│   ├── Dockerfile                # Cloud Run frontend (serve -s dist)
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── deploy.sh                     # One-shot Cloud Run deploy for both services
├── SUBMISSION.md                 # Step-by-step submission checklist
├── .gitignore
└── README.md
```

## 9. Running locally

### Backend

```bash
cd backend
cp .env.example .env            # add GEMINI_API_KEY / FIREBASE_PROJECT_ID
npm install
npm test                         # 14 tests pass
npm run dev                      # watches + auto-loads .env, listens on :8787
```

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev                      # http://localhost:5173 (or next free port)
```

Grant webcam permission when prompted. The FaceLandmarker model (~3 MB)
downloads from the Google CDN on first use.

## 10. Deploy to Cloud Run

Prereqs: `gcloud` CLI, a GCP project with billing enabled, `gcloud auth
login` done once. Cloud Run + Cloud Build + Artifact Registry APIs enabled.

Use **Git Bash** on Windows (PowerShell doesn't run `./deploy.sh` cleanly):

```bash
export PROJECT_ID=your-gcp-project-id
export REGION=asia-south1
export GEMINI_API_KEY=AIza...the-same-key-in-.env...

./deploy.sh
```

The script:
1. Enables required APIs.
2. Deploys `focus-guardian-api` (backend) to Cloud Run.
3. Writes `frontend/.env.production` with the backend URL.
4. Deploys `focus-guardian-web` (frontend, `serve -s dist`) to Cloud Run.
5. Locks backend CORS to the deployed frontend URL.

It prints both URLs at the end. **Submit the `WEB` URL** as the Cloud Run
link on the submission form.

## 11. Environment reference

| Variable              | Where     | Purpose                                                |
| --------------------- | --------- | ------------------------------------------------------ |
| `PORT`                | backend   | Listen port (default 8787; Cloud Run overrides)        |
| `NODE_ENV`            | backend   | `production` toggles JSON log format                   |
| `ALLOWED_ORIGINS`     | backend   | Comma-separated CORS allow-list (or `*` in dev)        |
| `RATE_LIMIT_WINDOW_MS`| backend   | Default 60000                                          |
| `RATE_LIMIT_MAX`      | backend   | Default 120 req/min/IP                                 |
| `FIREBASE_PROJECT_ID` | backend   | Enables Firestore logging when set                     |
| `GEMINI_API_KEY`      | backend   | Enables Gemini personalization + summary when set      |
| `APP_VERSION`         | backend   | Surfaced via `/health`                                 |
| `VITE_API_BASE`       | frontend  | Backend URL (defaults to `http://localhost:8787`)      |

## 12. Assumptions

- Users run Focal on a device with a front-facing camera and a modern
  Chromium-based browser or Firefox.
- Webcam permission is required; if denied the app shows the landing screen
  instead of crashing.
- Reasoning thresholds are tuned for knowledge-work / lecture sessions of
  10 min – 2 h.
- Firestore and Gemini are optional; missing env vars downgrade gracefully
  (rules-only reasoning + rule-based summary) so reviewers without a GCP
  account can still run everything end-to-end.
- Head-pose thresholds (yaw 22°, pitch 18°) assume users sit roughly square
  to the camera. Accuracy degrades for extreme seating angles.

## 13. Accessibility

- Skip-to-main-content link.
- ARIA live regions on the insight panel, status badge, and Pomodoro timer.
- Focus Score exposed as `role="meter"` with `aria-valuenow`.
- Keyboard-visible focus rings on every interactive element.
- `prefers-reduced-motion` respected (transitions disabled globally under it).
- Color tokens chosen for WCAG AA contrast on the dark background.
- Timer uses tabular numerals; times announced via `aria-live="polite"`.
- Icons inherit `currentColor` and carry `aria-hidden="true"` with text labels
  adjacent so screen readers never miss information.

## 14. Testing

```bash
cd backend && npm test     # 14 cases, all pass
```

Coverage:
- Each rule's positive case + priority-collision cases (drowsy > head_turned > stepped_away).
- Graceful handling of missing / null / malformed input.
- Every result carries reason + suggestion + ruleId + timestamp.

## 15. LinkedIn post (ready to paste)

> **[attach a screenshot of Focal running, or a photo of your setup]**
>
> Just shipped **Focal** — my attendee-side focus coach for live events. Built for #BuildwithAI #PromptWarsVirtual 🧠
>
> The problem: at conferences, workshops, and hackathons, attendees zone out during hour-long sessions and walk away barely remembering the talk. Organiser-side polls can't tell which individual is fading.
>
> So I built a **laptop-side companion** that watches your attention signals *entirely on-device* — face presence, gaze, head pose, blink rate, yawns, drowsiness — and explains *why* focus is slipping, not just that it is.
>
> Instead of "you are distracted," Focal says things like:
> *"You're drowsy 20 minutes into the Vertex AI session. Write down the one question you still have and ask it at Q&A."*
>
> Stack:
> • React + MediaPipe FaceLandmarker running fully in the browser — no video ever leaves the device, which matters in a room full of strangers
> • Node + Express on **Google Cloud Run** (helmet · rate-limit · CORS allow-list · graceful shutdown · structured logs)
> • **Gemini 2.5 Flash** for per-session suggestion rewrites and an end-of-session JSON debrief
> • **Firebase Firestore** for optional session analytics
>
> Every suggestion is grounded in attention research (Pomodoro, 20-20-20, micro-planning). The AI earns its keep by explaining the *why*, not narrating the *what*.
>
> Built with @googlefordevelopers @hack2skill — thanks for the excuse to build something useful.
>
> #BuildwithAI #PromptWarsVirtual

---

© 2026 · Focal · built with care.
