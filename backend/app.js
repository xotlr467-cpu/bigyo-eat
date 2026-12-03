import express from 'express';
import healthRoutes from './routes/healthRoutes.js';

const app = express();

app.use(express.json());
app.use('/api/health', healthRoutes);

app.use((req, res) => {
  res.status(404).json({ message: '없는 주소입니다.' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    message: status >= 500 ? '서버 오류가 발생했습니다.' : '잘못된 요청입니다.',
  });
});

export default app;
