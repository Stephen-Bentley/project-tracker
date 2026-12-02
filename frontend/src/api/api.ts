import axios from 'axios';
import {
  clearSession,
  refreshAccessToken,
  wasSessionRejected,
} from './session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config as typeof error.config & { _retry?: boolean };
    const token = localStorage.getItem('token');

    if (
      error.response?.status !== 401 ||
      !request ||
      request._retry ||
      !token ||
      String(request.url).includes('/auth/')
    ) {
      throw error;
    }

    request._retry = true;
    if (request.headers.Authorization === `Bearer ${token}`) {
      try {
        await refreshAccessToken(token);
      } catch (refreshError) {
        if (
          wasSessionRejected(refreshError) &&
          localStorage.getItem('token') === token
        ) {
          clearSession();
          window.location.replace('/login');
        }
        throw refreshError;
      }
    }

    if (!localStorage.getItem('token')) throw error;
    return api(request);
  }
);

export default api;
