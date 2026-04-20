# Prompt Wars — final submission checklist

Everything below needs *your* credentials (Google account, GitHub auth, GCP
billing), so it cannot be automated. Run them in order — the whole thing
takes ~30 minutes.

## 1. Get a Gemini API key (3 min)

1. Go to <https://aistudio.google.com/apikey>
2. Click **Create API key** → pick a project (or create one)
3. Copy the key (starts with `AIza…`)
4. Drop it into `backend/.env`:

```
GEMINI_API_KEY=AIzaSy...your_real_key...
```

Your `npm run dev` watcher will restart and `/health` will report
`"gemini": true`. Test it:

```bash
curl -s -X POST http://localhost:8787/analyze \
  -H "Content-Type: application/json" \
  -d '{"focusScore":40,"sessionTime":400,"facePresent":true,"task":"Scaling Gemini keynote"}'
```

The `suggestion` should now reference your task and `personalized` should be `true`.

## 2. Create the public GitHub repo (3 min)

```bash
# already done locally — first commit is in place
cd "C:/Users/ankit/Desktop/innovation/Google-prompt-war"

# 1. create a NEW, PUBLIC repo on github.com  (no README, no gitignore)
#    e.g., https://github.com/YOUR_USER/focus-guardian-ai

# 2. point local at it and push the single `main` branch
git remote add origin https://github.com/YOUR_USER/focus-guardian-ai.git
git branch -M main
git push -u origin main
```

Verify: the repo page shows **one branch** only, size **< 1 MB**, and is
**public**.

## 3. Deploy to Cloud Run (10-15 min)

Prereqs:
- `gcloud` CLI installed (`gcloud --version` works)
- A GCP project with billing enabled
- You've run `gcloud auth login` at least once

```bash
# from the repo root
export PROJECT_ID=your-gcp-project-id
export REGION=asia-south1
export GEMINI_API_KEY=AIzaSy...          # same key from step 1

./deploy.sh
```

The script:
1. Enables required APIs.
2. Deploys `focus-guardian-api` (backend) to Cloud Run.
3. Writes `frontend/.env.production` with the backend URL.
4. Deploys `focus-guardian-web` (frontend) to Cloud Run.
5. Locks backend CORS to the frontend URL.

It prints the two URLs at the end. **Submit the `WEB` URL** in the Cloud Run
URL field on the submission form.

## 4. Post to LinkedIn (5 min)

Copy-paste §15 of `README.md`. Before posting:

- Attach a **photo** — screenshot of the running app (score ring + insight
  panel visible) or a picture of your setup.
- Replace the `[attach a photo...]` placeholder line with the real image.
- Confirm the hashtags `#BuildwithAI` `#PromptWarsVirtual` and tags
  `@googlefordevelopers` `@hack2skill` are present.

Copy the LinkedIn post URL (must include `https://`) for the submission form.

## 5. Submit on the Prompt Wars site

Fill in the three fields:

| Field                 | Value                                       |
| --------------------- | ------------------------------------------- |
| GitHub repo (public)  | `https://github.com/YOUR_USER/focus-guardian-ai` |
| Cloud Run URL         | The `WEB` URL printed by `./deploy.sh`      |
| LinkedIn post URL     | The URL of the post you published in step 4 |

Double-check before hitting submit — the form gives you only 4 attempts total
for the challenge round.

## Troubleshooting

- **`gcloud` not installed on Windows** → <https://cloud.google.com/sdk/docs/install>
- **Deploy script can't run on Windows cmd** → use Git Bash (`C:\Program Files\Git\bin\bash.exe`) or WSL; paste the commands from `deploy.sh` manually into PowerShell if needed.
- **CORS error in browser after deploy** → re-run `./deploy.sh`; it relocks CORS to the final frontend URL.
- **Gemini timeout / empty suggestion** → confirm key works at <https://aistudio.google.com>; your backend falls back to the rule suggestion so nothing breaks.
- **Firestore disabled** → set `FIREBASE_PROJECT_ID` only if you've created a Firestore database in that project. Otherwise leave blank — the app still works.
