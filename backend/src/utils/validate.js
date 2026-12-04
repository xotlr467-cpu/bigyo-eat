// 입력 검증 헬퍼 — 실패 시 400
import { badRequest } from './http-error.js';

export function reqString(body, key, label, { max, min = 1, pattern, patternMsg } = {}) {
  const v = body?.[key];
  if (typeof v !== 'string' || v.trim().length < min) throw badRequest(`${label}을(를) 입력하세요`);
  const s = v.trim();
  if (max && s.length > max) throw badRequest(`${label}은(는) ${max}자 이하여야 합니다`);
  if (pattern && !pattern.test(s)) throw badRequest(patternMsg || `${label} 형식이 올바르지 않습니다`);
  return s;
}

export function optString(body, key, label, { max } = {}) {
  const v = body?.[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw badRequest(`${label} 형식이 올바르지 않습니다`);
  const s = v.trim();
  if (s === '') return null;
  if (max && s.length > max) throw badRequest(`${label}은(는) ${max}자 이하여야 합니다`);
  return s;
}

export function reqInt(value, label, { min, max } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n)) throw badRequest(`${label}은(는) 정수여야 합니다`);
  if (min !== undefined && n < min) throw badRequest(`${label}은(는) ${min} 이상이어야 합니다`);
  if (max !== undefined && n > max) throw badRequest(`${label}은(는) ${max} 이하여야 합니다`);
  return n;
}

export function idParam(req, name = 'id') {
  return reqInt(req.params[name], 'ID', { min: 1, max: 2147483647 });
}

export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) throw badRequest(`${label}은(는) ${allowed.join(', ')} 중 하나여야 합니다`);
  return value;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function reqDate(value, label) {
  if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw badRequest(`${label}은(는) YYYY-MM-DD 형식이어야 합니다`);
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw badRequest(`${label}이(가) 올바른 날짜가 아닙니다`);
  return value;
}

export const PHONE_RE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const BRN_RE = /^\d{3}-\d{2}-\d{5}$/;
