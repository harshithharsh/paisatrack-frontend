import { afterEach, describe, expect, it, vi } from 'vitest';

// API_BASE is read once when the module loads, so each case loads a fresh copy with its own setting.
const load = async (base?: string) => {
  vi.resetModules();
  if (base !== undefined) vi.stubEnv('VITE_API_BASE_URL', base);
  return import('@/lib/api');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('API base address', () => {
  it('uses the relative /api path when VITE_API_BASE_URL is not set', async () => {
    const { apiUrl } = await load('');
    expect(apiUrl('/legal/privacy')).toBe('/api/legal/privacy');
  });

  it('calls the API on its own address, with the session cookie, when VITE_API_BASE_URL is set', async () => {
    const { api, apiUrl } = await load('https://api-paisatrack.example.com/');
    expect(apiUrl('/account/export')).toBe('https://api-paisatrack.example.com/api/account/export');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ configured: true, authenticated: false }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await api.auth();
    expect(fetchMock).toHaveBeenCalledWith('https://api-paisatrack.example.com/api/auth/me', expect.objectContaining({ credentials: 'include' }));
  });
});
