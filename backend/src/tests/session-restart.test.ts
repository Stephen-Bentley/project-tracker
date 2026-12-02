import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createTestUser } from './fixtures';

test('a lost Secure cookie response can be recovered after a fresh backend start', async () => {
  const email = 'tracker-restart@example.test';
  const userId = await createTestUser('Tracker Restart User', email);
  const originalNodeEnv = process.env.NODE_ENV;
  const expired = jwt.sign({ userId, role: 'user' }, process.env.JWT_SECRET!, {
    expiresIn: -1,
  });
  const requestId = '870c51ac-48b7-4d0e-a064-5389fdc64dab';
  let cookie = '';
  let rotatedCookie = '';

  try {
    process.env.NODE_ENV = 'production';
    await jest.isolateModulesAsync(async () => {
      const { default: app } = await import('../app');
      const { pool } = await import('../config/db');
      try {
        const login = await request(app)
          .post('/api/auth/login')
          .send({ email, password: 'password123' });
        expect(login.status).toBe(200);
        const header: string = login.headers['set-cookie'][0];
        expect(header).toMatch(/; Secure(?:;|$)/);
        cookie = header.split(';', 1)[0];
        const rotation = await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', cookie)
          .send({ requestId });
        expect(rotation.status).toBe(200);
        rotatedCookie = rotation.headers['set-cookie'][0].split(';', 1)[0];
        expect(rotatedCookie).not.toBe(cookie);
      } finally {
        await pool.end();
      }
    });

    await jest.isolateModulesAsync(async () => {
      const { default: app } = await import('../app');
      const { pool } = await import('../config/db');
      try {
        const currentUser = '/api/users/me';
        const expiredResponse = await request(app)
          .get(currentUser)
          .set('Authorization', 'Bearer ' + expired);
        expect(expiredResponse.status).toBe(401);

        const unrelated = await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', cookie)
          .send({ requestId: '78f87e4e-804f-4dfb-9559-c5d3042ac560' });
        expect(unrelated.status).toBe(401);

        const refreshed = await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', cookie)
          .send({ requestId });
        expect(refreshed.status).toBe(200);
        expect(refreshed.headers['set-cookie'][0]).toMatch(/; Secure(?:;|$)/);
        expect(refreshed.headers['set-cookie'][0].split(';', 1)[0]).toBe(
          rotatedCookie
        );
        const restored = await request(app)
          .get(currentUser)
          .set('Authorization', 'Bearer ' + refreshed.body.token);
        expect(restored.status).toBe(200);
        expect(restored.body._id).toBe(userId);
      } finally {
        await pool.end();
      }
    });
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
  }
});
