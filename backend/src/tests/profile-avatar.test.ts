import request from 'supertest';
import app from '../app';
import { signToken } from '../utils/jwt';
import { createTestUser } from './fixtures';

it('serves stored profile images at the URL returned by upload and profile reads', async () => {
  const userId = await createTestUser('Avatar User', 'avatar@example.test');
  const token = signToken({ userId, role: 'user' });
  const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQmesJAAHbAQPkp15rAAAAAElFTkSuQmCC',
    'base64'
  );

  await request(app)
    .get('/api/users/' + userId + '/avatar')
    .expect(404);
  const upload = await request(app)
    .post('/api/users/me/avatar')
    .set('Authorization', 'Bearer ' + token)
    .attach('avatar', image, {
      filename: 'avatar.png',
      contentType: 'image/png',
    })
    .expect(200);
  const profile = await request(app)
    .get('/api/users/me')
    .set('Authorization', 'Bearer ' + token)
    .expect(200);
  expect(profile.body.avatarUrl).toBe(upload.body.avatarUrl);

  const avatar = await request(app)
    .get(profile.body.avatarUrl)
    .expect('Content-Type', 'image/png')
    .expect('Cross-Origin-Resource-Policy', 'cross-origin')
    .expect(200);
  expect(avatar.body).toEqual(image);
});
