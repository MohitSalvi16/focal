const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8787';

const DEFAULT_TIMEOUT_MS = 6000;

async function post(path, payload, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`${res.status}${text ? `: ${text.slice(0, 80)}` : ''}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchInsight(payload) {
  return post('/analyze', payload);
}

export async function fetchSummary(payload) {
  return post('/summary', payload, { timeoutMs: 12_000 });
}

export async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`, { method: 'GET' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
