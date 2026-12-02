import { Pool } from 'pg';
import { env } from './env';

export const pool = new Pool({ connectionString: env.DATABASE_URL });

export const prepareDatabaseSchema = async () => {
  await pool.query(
    `ALTER TABLE public.tasks
       ADD COLUMN IF NOT EXISTS priority TEXT CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
       ADD COLUMN IF NOT EXISTS due_date DATE,
       ADD COLUMN IF NOT EXISTS board_position INTEGER`
  );
  await pool.query(
    'ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ'
  );
  await pool.query(
    `ALTER TABLE public.users
       ADD COLUMN IF NOT EXISTS refresh_retry_token_hash TEXT,
       ADD COLUMN IF NOT EXISTS refresh_retry_request_id UUID,
       ADD COLUMN IF NOT EXISTS refresh_retry_expires_at TIMESTAMPTZ`
  );
};

export const connectDB = async (): Promise<void> => {
  try {
    await prepareDatabaseSchema();
    console.log('✅ PostgreSQL connected');
  } catch (error) {
    console.error('❌ PostgreSQL connection failed', error);
    process.exit(1);
  }
};
