export async function apiRequest(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const target = new URL(url, window.location.origin);
  if (!url.startsWith('/api/') || target.origin !== window.location.origin || !target.pathname.startsWith('/api/')) {
    throw new Error('API requests must use a same-origin /api/ path.');
  }
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'OXINVO');

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
    mode: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal: options.signal ?? AbortSignal.timeout(
      target.pathname === '/api/health' || target.pathname.startsWith('/api/auth/') ? 8000 : 180000
    ),
  });

  if (res.status === 401 && !target.pathname.startsWith('/api/auth/')) {
    window.dispatchEvent(new CustomEvent('oxinvo:unauthorized'));
  }
  return res;
}

export async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await apiRequest(url, options);
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`API cavabı JSON formatında deyil (HTTP ${res.status}).`);
  }
  const data: unknown = await res.json();

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: string }).error)
        : typeof data === 'object' && data && 'message' in data
          ? String((data as { message: string }).message)
          : `Sorğu xətası (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const response = await apiFetch<{ status?: string }>('/api/health');
    return response?.status === 'online';
  } catch {
    return false;
  }
}

export function formatPrice(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 10) return val.toFixed(3);
  if (val >= 1) return val.toFixed(4);
  return val.toFixed(6);
}

export function formatVolume(val: number | null | undefined): string {
  if (!val || Number.isNaN(val)) return '—';
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('az-AZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}s ${m}d`;
  if (m > 0) return `${m}d ${s}san`;
  return `${s} san`;
}
