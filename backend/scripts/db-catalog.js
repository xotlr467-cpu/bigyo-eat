// 기존 DB 에 확장 시연 카탈로그만 추가: npm run db:catalog
// demo-catalog.sql 은 한 트랜잭션, INSERT ... ON CONFLICT DO NOTHING 만 사용하므로 기존 데이터를 지우거나 덮어쓰지 않고
// 여러 번 실행해도 결과가 같다 (psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f src/db/demo-catalog.sql 과 동일).
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { BACKEND_ROOT, config } from '../src/config/index.js';

const sql = fs.readFileSync(path.join(BACKEND_ROOT, 'src/db/demo-catalog.sql'), 'utf8');
const client = new pg.Client({ connectionString: config.databaseUrl });
await client.connect();
try {
  const results = [].concat(await client.query(sql));
  const added = results.find((r) => r.fields?.some((f) => f.name === 'orders_added'))?.rows[0];
  const { rows: [n] } = await client.query(
    `SELECT (SELECT COUNT(*) FROM restaurants WHERE restaurant_id BETWEEN 311 AND 320)::int AS restaurants,
            (SELECT COUNT(*) FROM orders WHERE idempotency_key LIKE 'demo-catalog-%')::int AS orders`,
  );
  console.log(`applied demo-catalog.sql — 이번 실행에서 추가된 주문 ${added?.orders_added ?? 0}건 `
    + `(카탈로그 음식점 ${n.restaurants}/10, 카탈로그 주문 합계 ${n.orders}건)`);
} finally {
  await client.end();
}
