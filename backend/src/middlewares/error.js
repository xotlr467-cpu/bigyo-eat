// 공통 에러 응답: { error: { code, message, details? } }
import multer from 'multer';
import { HttpError } from '../utils/http-error.js';

const PG_CONSTRAINT_MESSAGES = {
  uk_customers_email: '이미 가입된 이메일입니다',
  uk_owners_brn: '이미 가입된 사업자등록번호입니다',
  uk_riders_phone: '이미 가입된 연락처입니다',
  uk_other_platforms_name: '이미 등록된 플랫폼명입니다',
  uk_reviews_order: '이미 리뷰를 작성한 주문입니다',
  ck_owners_brn_format: '사업자등록번호는 000-00-00000 형식이어야 합니다',
};

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `경로를 찾을 수 없습니다: ${req.method} ${req.path}` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? '이미지는 5MB 이하만 올릴 수 있습니다' : `업로드 오류: ${err.message}`;
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'JSON 형식이 올바르지 않습니다' } });
  }
  // PostgreSQL 제약 위반
  if (err?.code === '23505') {
    return res.status(409).json({ error: { code: 'DUPLICATE', message: PG_CONSTRAINT_MESSAGES[err.constraint] || '이미 존재하는 데이터입니다' } });
  }
  if (err?.code === '23503') {
    return res.status(409).json({ error: { code: 'REFERENCED', message: '다른 데이터가 참조하고 있어 처리할 수 없습니다' } });
  }
  if (err?.code === '23514' || err?.code === '22P02' || err?.code === '22003') {
    return res.status(400).json({ error: { code: 'CONSTRAINT', message: PG_CONSTRAINT_MESSAGES[err.constraint] || '입력값이 제약 조건을 만족하지 않습니다' } });
  }
  if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P01', '57P03', '08001', '08006'].includes(err?.code)) {
    return res.status(503).json({ error: { code: 'DB_UNAVAILABLE', message: '데이터베이스에 연결할 수 없습니다' } });
  }
  console.error(err);
  return res.status(500).json({ error: { code: 'INTERNAL', message: '서버 오류가 발생했습니다' } });
}
