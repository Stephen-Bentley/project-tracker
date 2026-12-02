import { expect, it } from 'vitest';
import api from '../api/api';
import { avatarSource } from './avatar';

it('uses the API prefix once and preserves the avatar version', () => {
  const path = '/api/users/example/avatar?v=123';
  expect(avatarSource(path)).toBe(path);
});

it('resolves stored avatars against a configured API and preserves external URLs', () => {
  const previousBase = api.defaults.baseURL;
  api.defaults.baseURL = 'https://tracker.example.test:7448/proxy/api/';
  try {
    expect(avatarSource('/api/users/example/avatar?v=123')).toBe(
      'https://tracker.example.test:7448/proxy/api/users/example/avatar?v=123'
    );
    expect(avatarSource('https://images.example.test/avatar.png')).toBe(
      'https://images.example.test/avatar.png'
    );
  } finally {
    api.defaults.baseURL = previousBase;
  }
});
