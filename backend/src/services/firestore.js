/**
 * Optional Firestore logger.
 *
 * Writes each analysis to the `focus_sessions` collection when
 * FIREBASE_PROJECT_ID is configured. On Cloud Run the default service
 * account is picked up automatically via Application Default Credentials.
 *
 * When the env var is absent (local dev, reviewers without a project), this
 * becomes a silent no-op so the app still runs end-to-end.
 */

let dbPromise = null;

async function getDb() {
  if (!process.env.FIREBASE_PROJECT_ID) return null;
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const { initializeApp, applicationDefault, getApps } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    if (getApps().length === 0) {
      initializeApp({
        credential: applicationDefault(),
        projectId: process.env.FIREBASE_PROJECT_ID,
      });
    }
    return getFirestore();
  })();

  return dbPromise;
}

export async function logSession(entry) {
  const db = await getDb();
  if (!db) return;
  await db.collection('focus_sessions').add({
    ...entry,
    loggedAt: new Date().toISOString(),
  });
}
