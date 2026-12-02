import axios from 'axios';

const apiBaseUrl = import.meta.env.VITE_API_URL || '/api';
const restartRetryDelays = [1000, 3000];
const refreshAttemptKey = 'tracker.refreshAttempt';
const refreshAttemptLifetime = 60_000;
let refreshPromise: Promise<string> | null = null;

export const wasSessionRejected = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 401;

const getRefreshRequestId = (startingToken: string): string => {
  const tokenKey = startingToken.slice(-24);
  const stored = localStorage.getItem(refreshAttemptKey);
  if (stored) {
    try {
      const attempt = JSON.parse(stored);
      if (
        attempt.tokenKey === tokenKey &&
        typeof attempt.id === 'string' &&
        attempt.expiresAt > Date.now()
      ) {
        return attempt.id;
      }
    } catch {
      // A malformed attempt can be replaced by a fresh request.
    }
  }
  const id = crypto.randomUUID();
  localStorage.setItem(
    refreshAttemptKey,
    JSON.stringify({
      tokenKey,
      id,
      expiresAt: Date.now() + refreshAttemptLifetime,
    })
  );
  return id;
};

const refreshSession = async (startingToken: string): Promise<string> => {
  const requestId = getRefreshRequestId(startingToken);
  for (const delay of [...restartRetryDelays, null]) {
    try {
      const { data } = await axios.post<{ token: string }>(
        `${apiBaseUrl}/auth/refresh`,
        { requestId },
        { withCredentials: true, timeout: 5000 }
      );
      const currentToken = localStorage.getItem('token');
      if (!currentToken) throw new Error('The session was signed out.');
      if (currentToken !== startingToken) return currentToken;
      localStorage.setItem('token', data.token);
      localStorage.removeItem(refreshAttemptKey);
      return data.token;
    } catch (error) {
      const interrupted =
        axios.isAxiosError(error) &&
        error.code !== 'ERR_CANCELED' &&
        (!error.response || error.response.status >= 500);
      if (!interrupted || delay === null) throw error;
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
      const currentToken = localStorage.getItem('token');
      if (!currentToken) throw error;
      if (currentToken !== startingToken) return currentToken;
    }
  }
  throw new Error('The session could not be refreshed.');
};

export const refreshAccessToken = (startingToken: string): Promise<string> => {
  if (!refreshPromise) {
    const recover = () => {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('The session was signed out.');
      return token === startingToken
        ? refreshSession(token)
        : Promise.resolve(token);
    };
    const recoverWithLock = async () =>
      navigator.locks
        ? await navigator.locks.request(
            'project-tracker-session-refresh',
            recover
          )
        : recover();
    refreshPromise = recoverWithLock().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

export const clearSession = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('role');
  localStorage.removeItem(refreshAttemptKey);
};

export const logoutSession = async () => {
  clearSession();
  try {
    await axios.post(`${apiBaseUrl}/auth/logout`, undefined, {
      withCredentials: true,
    });
  } catch {
    // The local session is already cleared if the API is unavailable.
  }
};
