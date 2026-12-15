// Express 앱 구성 — 모든 API는 /api 아래 (예: /api/orders)
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { config } from './config/index.js';
import { GPS_INTERVAL_MS } from './constants/index.js';
import { createDemoGate } from './middlewares/demo-gate.js';
import { errorHandler, notFoundHandler } from './middlewares/error.js';
import authRoutes from './modules/auth/auth.routes.js';
import customerRoutes from './modules/customer/customer.routes.js';
import deliveryRoutes from './modules/delivery/delivery.routes.js';
import orderRoutes from './modules/order/order.routes.js';
import pricingRoutes from './modules/pricing/pricing.routes.js';
import restaurantRoutes from './modules/restaurant/restaurant.routes.js';
import settlementRoutes from './modules/settlement/settlement.routes.js';
import { query } from './db/pool.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Render 는 TLS 를 끝낸 프록시 뒤에서 동작한다 (req.ip·req.secure 를 X-Forwarded-* 로 판단)
  if (config.onRender) app.set('trust proxy', 1);

  // 팀 시연 비밀번호 문: Render 에서는 항상, 로컬은 DEMO_PASSCODE 를 지정했을 때만. /api/health 를 제외한 전부를 막는다.
  if (config.demoGate.enabled) {
    const gate = createDemoGate({
      passcode: config.demoGate.passcode,
      secret: config.jwtSecret,
      secureCookie: config.demoGate.secureCookie,
    });
    app.use(gate.router);
    app.use(gate.guard);
  }

  app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  // 업로드 이미지 (로컬 저장)
  app.use('/uploads', express.static(config.uploadDir, { fallthrough: false, index: false }));

  const api = express.Router();
  api.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true, db: 'up', gps_interval_ms: GPS_INTERVAL_MS });
    } catch {
      res.status(503).json({ ok: false, db: 'down', error: { code: 'DB_UNAVAILABLE', message: '데이터베이스에 연결할 수 없습니다' } });
    }
  });
  api.use(authRoutes, customerRoutes, restaurantRoutes, pricingRoutes, orderRoutes, deliveryRoutes, settlementRoutes);
  api.use(notFoundHandler);
  app.use('/api', api);

  // 프론트 빌드(frontend/dist)가 있으면 같은 포트에서 제공 (SPA 라우팅 대응)
  if (fs.existsSync(path.join(config.frontendDist, 'index.html'))) {
    app.use(express.static(config.frontendDist));
    app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => res.sendFile(path.join(config.frontendDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
