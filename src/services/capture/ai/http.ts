export async function checkResponse(res: Response): Promise<void> {
  if (res.ok) return;
  if (res.status === 401 || res.status === 403) throw new Error('Invalid key');
  if (res.status === 429) throw new Error('Rate limited / no credit');
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 200);
  } catch { /* ignore */ }
  throw new Error(`Request failed (${res.status})${detail ? `: ${detail}` : ''}`);
}

export function networkError(e: unknown): never {
  if (e instanceof Error && e.name === 'AbortError') throw e;
  if (e instanceof TypeError) throw new Error('No connection');
  throw e;
}
