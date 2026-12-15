// 스키마 재생성 + 시드 + 확장 시연 카탈로그 입력: npm run db:reset  (DATABASE_URL 의 DB를 초기화하므로 주의)
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { BACKEND_ROOT, config } from '../src/config/index.js';

const dbDir = path.join(BACKEND_ROOT, 'src/db');
const client = new pg.Client({ connectionString: config.databaseUrl });
await client.connect();
try {
  for (const file of ['schema.sql', 'seed.sql', 'demo-catalog.sql']) {
    await client.query(fs.readFileSync(path.join(dbDir, file), 'utf8'));
    console.log(`applied ${file}`);
  }
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
  );
  console.log(`tables: ${rows[0].n}`);
} finally {
  await client.end();
}
