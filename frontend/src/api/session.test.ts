import axios, { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import legacyApi from './axiosInstance';

const requestError = (status?: number, config?: AxiosError['config']) =>
  new AxiosError(
    status ? 'Request failed' : 'Network unavailable',
    status ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_NETWORK,
    config,
    undefined,
    status && config
      ? {
          status,
          statusText: '',
          data: {},
          headers: new AxiosHeaders(),
          config,
        }
      : undefined
  );

describe('session recovery during deployment', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.setItem('token', 'expired-access-token');
    localStorage.setItem('role', 'admin');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('shares refresh, survives a restart outage, and replays both requests', async () => {
    const refresh = vi
      .spyOn(axios, 'post')
      .mockRejectedValueOnce(requestError())
      .mockResolvedValueOnce({ data: { token: 'renewed-access-token' } });
    const adapter = vi.fn(async (config) => {
      if (config.headers.get('Authorization') !== 'Bearer renewed-access-token')
        throw requestError(401, config);
      return {
        status: 200,
        data: config.url,
        statusText: '',
        headers: {},
        config,
      };
    });

    const dashboard = api.get('/dashboard', { adapter });
    const projects = legacyApi.get('/projects/mine', { adapter });
    await vi.advanceTimersByTimeAsync(1000);

    await expect(Promise.all([dashboard, projects])).resolves.toMatchObject([
      { data: '/dashboard' },
      { data: '/projects/mine' },
    ]);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(refresh.mock.calls[0][1]).toEqual(refresh.mock.calls[1][1]);
    expect(localStorage.getItem('token')).toBe('renewed-access-token');
    expect(localStorage.getItem('role')).toBe('admin');
  });

  it('keeps the session if the server is still unavailable after retries', async () => {
    const refresh = vi.spyOn(axios, 'post').mockRejectedValue(requestError());
    const pending = api.get('/dashboard', {
      adapter: async (config) => {
        throw requestError(401, config);
      },
    });
    const rejected = expect(pending).rejects.toMatchObject({
      code: AxiosError.ERR_NETWORK,
    });
    await vi.advanceTimersByTimeAsync(4000);
    await rejected;

    expect(refresh).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem('token')).toBe('expired-access-token');
    expect(localStorage.getItem('role')).toBe('admin');
  });

  it('reuses the unfinished rotation when a later request tries to recover', async () => {
    const refresh = vi.spyOn(axios, 'post').mockRejectedValue(requestError());
    const adapter = async (config: NonNullable<AxiosError['config']>) => {
      if (config.headers.get('Authorization') !== 'Bearer renewed-access-token')
        throw requestError(401, config);
      return { status: 200, data: {}, statusText: '', headers: {}, config };
    };

    const pending = api.get('/dashboard', { adapter });
    const rejected = expect(pending).rejects.toMatchObject({
      code: AxiosError.ERR_NETWORK,
    });
    await vi.advanceTimersByTimeAsync(4000);
    await rejected;

    refresh.mockResolvedValueOnce({ data: { token: 'renewed-access-token' } });
    await expect(api.get('/dashboard', { adapter })).resolves.toMatchObject({
      status: 200,
    });
    expect(refresh.mock.calls[3][1]).toEqual(refresh.mock.calls[0][1]);
  });

  it('uses the token renewed by another tab while waiting for the browser lock', async () => {
    const renewWhileWaiting = vi.fn(
      async (_name: string, recover: () => Promise<string>) => {
        localStorage.setItem('token', 'renewed-by-another-tab');
        return recover();
      }
    );
    vi.stubGlobal('navigator', { locks: { request: renewWhileWaiting } });
    const refresh = vi.spyOn(axios, 'post');
    const adapter = async (config: NonNullable<AxiosError['config']>) => {
      if (
        config.headers.get('Authorization') !== 'Bearer renewed-by-another-tab'
      )
        throw requestError(401, config);
      return { status: 200, data: {}, statusText: '', headers: {}, config };
    };

    await expect(api.get('/dashboard', { adapter })).resolves.toMatchObject({
      status: 200,
    });
    expect(renewWhileWaiting).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('preserves the session when refresh is rate limited', async () => {
    const refresh = vi.spyOn(axios, 'post').mockImplementation(async () => {
      throw requestError(429, { headers: new AxiosHeaders() });
    });
    await expect(
      api.get('/dashboard', {
        adapter: async (config) => {
          throw requestError(401, config);
        },
      })
    ).rejects.toMatchObject({ response: { status: 429 } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('token')).toBe('expired-access-token');
  });
});
