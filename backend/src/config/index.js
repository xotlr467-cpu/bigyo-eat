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

export const config = {
  nodeEnv,
  port: Number(process.env.PORT || 4000),
  databaseUrl: required('DATABASE_URL', 'postgresql://postgres@127.0.0.1:5432/bigyo_eat'),
  jwtSecret: required('JWT_SECRET', nodeEnv === 'production' ? undefined : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  admin: {
    // SPEC §12: 관리자 테이블 없이 환경변수 계정 1개
    username: required('ADMIN_USERNAME', 'admin'),
    password: required('ADMIN_PASSWORD', nodeEnv === 'production' ? undefined : 'admin1234'),
  },
  uploadDir: path.resolve(BACKEND_ROOT, process.env.UPLOAD_DIR || 'uploads'),
  frontendDist: path.resolve(BACKEND_ROOT, '../frontend/dist'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
