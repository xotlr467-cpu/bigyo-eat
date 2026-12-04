import { createApp } from './app.js';
import { config } from './config/index.js';
import { pool } from './db/pool.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`[bigyo-eat] API listening on http://localhost:${config.port}/api`);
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
