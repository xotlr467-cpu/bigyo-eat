import 'dotenv/config';
import app from './app.js';

const port = Number(process.env.PORT) || 3000;

app.listen(port, (err) => {
  if (err) {
    console.error('서버 시작 실패:', err.message);
    process.exit(1);
  }
  console.log(`백엔드 실행 중: http://localhost:${port}`);
});
