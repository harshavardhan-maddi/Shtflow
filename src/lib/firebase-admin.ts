import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
// Static import so the config is inlined when the API is bundled for Vercel
// (a runtime file read relative to import.meta.url breaks after bundling).
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function resolveFirebaseProjectId(): string | undefined {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  return (firebaseConfig as { projectId?: string }).projectId?.trim() || undefined;
}

let cachedAuth: Auth | null = null;

export function getAdminAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  if (!getApps().length) {
    const projectId = resolveFirebaseProjectId();
    initializeApp(projectId ? { projectId } : {});
  }
  cachedAuth = getAuth();
  return cachedAuth;
}
