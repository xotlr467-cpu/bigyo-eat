// DB 연결 풀과 트랜잭션 헬퍼
import pg from 'pg';
import { config } from '../config/index.js';

// TIMESTAMP(1114)·DATE(1082)는 문자열 그대로 받는다 (서버 시간대 변환 방지)
pg.types.setTypeParser(1114, (v) => v);
pg.types.setTypeParser(1082, (v) => v);
// NUMERIC(1700)은 문자열 유지 (가격차이율 '6.12' 같은 정확한 표기)

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  options: '-c timezone=Asia/Seoul',
});

// 유휴 연결이 끊겨도(DB 재시작 등) 프로세스가 죽지 않도록 로그만 남긴다
pool.on('error', (err) => {
  console.error('[db] idle client error:', err.message);
});

export function query(text, params) {
  return pool.query(text, params);
}

/**
 * 콜백을 하나의 트랜잭션으로 실행한다. 예외가 나면 ROLLBACK.
 * @template T
 * @param {(client: pg.PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
