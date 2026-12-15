import { createApp } from './app.js';
import { config } from './config/index.js';
import { bootstrapDatabase } from './db/bootstrap.js';
import { pool } from './db/pool.js';

// DB_AUTO_INIT=true (Render): 빈 DB 에만 스키마+시드를 한 번 적용. 실패하면 서버를 띄우지 않는다 (fail closed).
if (config.dbAutoInit) {
  try {
    await bootstrapDatabase(pool);
  } catch (err) {
    console.error('[db] 자동 초기화 실패 — 서버를 시작하지 않습니다:', err.message);
    await pool.end().catch(() => {});
    process.exit(1);
  }
}

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`[bigyo-eat] API listening on http://localhost:${config.port}/api`);
  if (config.demoGate.enabled) console.log('[bigyo-eat] 팀 시연 비밀번호 문이 켜져 있습니다 (/api/health 제외)');
});

// 처리되지 않은 비동기 오류로 프로세스가 종료되지 않도록 기록
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled rejection:', reason);
});

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
