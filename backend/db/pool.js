import pg from 'pg';

const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionTimeoutMillis: 5000,
});

// 대기 중인 연결이 끊겨도 서버가 꺼지지 않게 한다.
pool.on('error', (err) => {
  console.error('DB 연결 오류:', err.message);
});

export default pool;
