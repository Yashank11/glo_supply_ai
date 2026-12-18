// Optional FastAPI backend (the original project's LLM agents). The twin runs fully in the browser;
// if the backend answers, Ask and Sourcing can use its LLM chain for richer text.
const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function call<T>(path: string, body?: unknown, ms = 25000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${BASE}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!(r.headers.get('content-type') ?? '').includes('json')) throw new Error('not JSON');
    return (await r.json()) as T;
  } finally { clearTimeout(t); }
}

/** Read-only probe; never calls the endpoints that write to the database. */
export async function probe(): Promise<boolean> {
  try { await call('/api/kpis', undefined, 6000); return true; } catch { return false; }
}

export const backendChat = (message: string) =>
  call<{ category?: string; intent?: string; response: string }>('/api/chat', { message }, 45000);

export const backendNegotiate = (current_supplier: string, target_supplier: string, product_name: string) =>
  call<{ leverage_points?: string[]; negotiation_tactics?: string[]; contract_clauses_recommended?: string[]; estimated_transition_time_weeks?: number }>(
    '/api/procurement/negotiate', { current_supplier, target_supplier, product_name }, 45000);

export const backendLabel = BASE || 'dev proxy';
