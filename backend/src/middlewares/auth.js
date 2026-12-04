// JWT 인증 및 역할 확인 (토큰에 role, id 포함 — SPEC §12)
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { forbidden, unauthorized } from '../utils/http-error.js';

export function signToken(role, id, name) {
  return jwt.sign({ role, id, name }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { role: payload.role, id: payload.id, name: payload.name };
    return next();
  } catch {
    return next(unauthorized('토큰이 만료되었거나 올바르지 않습니다'));
  }
}

/** authenticate + 역할 확인 */
export function requireRole(...roles) {
  return [
    authenticate,
    (req, _res, next) => (roles.includes(req.user.role) ? next() : next(forbidden('이 기능을 사용할 권한이 없습니다'))),
  ];
}
