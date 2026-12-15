// 환경변수 로드 (backend/.env)
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_ROOT = path.resolve(here, '../..');
dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') throw new Error(`환경변수 ${name} 이(가) 필요합니다`);
  return value;
}

const nodeEnv = process.env.NODE_ENV || 'development';
// Render 는 모든 서비스에 RENDER=true 를 자동 주입한다. Render 위에서는 기본값 없이 실패(fail closed)한다.
const onRender = process.env.RENDER === 'true';
const prodLike = nodeEnv === 'production' || onRender;

// 팀 시연 비밀번호(문) — Render 에서는 필수, 로컬에서는 DEMO_PASSCODE 를 지정했을 때만 켜진다.
const demoPasscode = process.env.DEMO_PASSCODE || '';
if (onRender && demoPasscode.length < 8) {
  throw new Error('Render 배포에는 8자 이상의 DEMO_PASSCODE(팀 시연 비밀번호)가 필요합니다');
}
if (onRender && ['admin1234', ''].includes(process.env.ADMIN_PASSWORD ?? '')) {
  throw new Error('Render 배포에는 로컬 기본값이 아닌 ADMIN_PASSWORD 가 필요합니다');
}

export const config = {
  nodeEnv,
  port: Number(process.env.PORT || 4000),
  databaseUrl: required('DATABASE_URL', onRender ? undefined : 'postgresql://postgres@127.0.0.1:5432/bigyo_eat'),
  jwtSecret: required('JWT_SECRET', prodLike ? undefined : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  admin: {
    // SPEC §12: 관리자 테이블 없이 환경변수 계정 1개
    username: required('ADMIN_USERNAME', 'admin'),
    password: required('ADMIN_PASSWORD', prodLike ? undefined : 'admin1234'),
  },
  uploadDir: path.resolve(BACKEND_ROOT, process.env.UPLOAD_DIR || 'uploads'),
  frontendDist: path.resolve(BACKEND_ROOT, '../frontend/dist'),
  // Render 에서는 UI 와 API 가 같은 출처(RENDER_EXTERNAL_URL)이므로 CORS 가 필요 없다
  corsOrigin: process.env.CORS_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  onRender,
  // 빈 DB 에만 schema.sql + seed.sql 을 한 번 적용 (render.yaml 에서 DB_AUTO_INIT=true)
  dbAutoInit: process.env.DB_AUTO_INIT === 'true',
  demoGate: {
    enabled: onRender || demoPasscode !== '',
    passcode: demoPasscode,
    // Render 는 HTTPS 뒤에서 동작하므로 Secure 쿠키. 로컬 http 에서 시험할 때는 끈다.
    secureCookie: onRender || process.env.DEMO_GATE_SECURE_COOKIE === 'true',
  },
};
