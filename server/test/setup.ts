import 'dotenv/config';

// Uji selalu memakai database khusus uji, tidak pernah database pengembangan.
process.env.NODE_ENV = 'test';
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
