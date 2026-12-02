import bcrypt from 'bcryptjs';
import { pool } from '../config/db';
import { getUser } from './postgres';
import {
  createRefreshToken,
  deriveRefreshToken,
  hashRefreshToken,
  signToken,
  JwtPayload,
} from '../utils/jwt';

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const unauthorized = () =>
  Object.assign(new Error('Invalid or expired refresh token'), { status: 401 });
const issueTokens = async (user: any) => {
  const refreshToken = createRefreshToken();
  await pool.query(
    `UPDATE users SET refresh_token_hash = $2, refresh_token_expires_at = $3,
       refresh_retry_token_hash = NULL, refresh_retry_request_id = NULL,
       refresh_retry_expires_at = NULL, updated_at = NOW() WHERE id = $1`,
    [
      user.id,
      hashRefreshToken(refreshToken),
      new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    ]
  );
  return {
    token: signToken({ userId: user.id, role: user.role }),
    refreshToken,
  };
};
export class AuthService {
  static async login(email: string, password: string) {
    const result = await pool.query('SELECT id FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    const user = result.rows[0] && (await getUser(result.rows[0].id, true));
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      throw new Error('Invalid credentials');
    const { token, refreshToken } = await issueTokens(user);
    return {
      token,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }
  static async refresh(refreshToken: string, requestId?: string) {
    const currentHash = hashRefreshToken(refreshToken);
    const nextToken = requestId
      ? deriveRefreshToken(refreshToken, requestId)
      : createRefreshToken();
    const nextHash = hashRefreshToken(nextToken);
    const { rows: rotated } = await pool.query<{
      id: string;
      role: JwtPayload['role'];
    }>(
      `UPDATE users SET refresh_token_hash = $2, refresh_token_expires_at = $3,
        refresh_retry_token_hash = CASE WHEN $4::uuid IS NULL THEN NULL ELSE $1 END,
        refresh_retry_request_id = $4::uuid,
        refresh_retry_expires_at = CASE WHEN $4::uuid IS NULL THEN NULL ELSE NOW() + INTERVAL '1 minute' END,
        updated_at = NOW()
        WHERE refresh_token_hash = $1 AND refresh_token_expires_at > NOW()
        RETURNING id, role`,
      [
        currentHash,
        nextHash,
        new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        requestId ?? null,
      ]
    );

    let user = rotated[0];
    if (!user && requestId) {
      // The same request can recover a Set-Cookie response lost during a restart.
      const { rows } = await pool.query<typeof user>(
        `SELECT id, role FROM users
          WHERE refresh_retry_token_hash = $1 AND refresh_retry_request_id = $2
          AND refresh_token_hash = $3 AND refresh_retry_expires_at > NOW()
          AND refresh_token_expires_at > NOW()`,
        [currentHash, requestId, nextHash]
      );
      user = rows[0];
    }
    if (!user) throw unauthorized();
    return {
      token: signToken({ userId: user.id, role: user.role }),
      refreshToken: nextToken,
    };
  }

  static async logout(refreshToken?: string) {
    if (refreshToken)
      await pool.query(
        `UPDATE users SET refresh_token_hash = NULL, refresh_token_expires_at = NULL,
          refresh_retry_token_hash = NULL, refresh_retry_request_id = NULL,
          refresh_retry_expires_at = NULL WHERE refresh_token_hash = $1
          OR (refresh_retry_token_hash = $1 AND refresh_retry_expires_at > NOW())`,
        [hashRefreshToken(refreshToken)]
      );
  }
}
