// 회원가입·로그인 업무 규칙
import crypto from 'node:crypto';
import { config } from '../../config/index.js';
import { ROLES, TRANSPORT_MODES } from '../../constants/index.js';
import { signToken } from '../../middlewares/auth.js';
import { badRequest, unauthorized } from '../../utils/http-error.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { BRN_RE, EMAIL_RE, PHONE_RE, oneOf, reqString } from '../../utils/validate.js';
import * as repo from './auth.repository.js';

const LOGIN_FAILED = '아이디 또는 비밀번호가 올바르지 않습니다';

// bcrypt 는 앞 72바이트만 사용하므로 그보다 긴 비밀번호는 해시 전에 거부한다 (한글은 글자당 3바이트)
const BCRYPT_MAX_BYTES = 72;
const passwordTooLong = (p) => Buffer.byteLength(p, 'utf8') > BCRYPT_MAX_BYTES;

function password(body) {
  const p = body?.password;
  if (typeof p !== 'string' || p.length < 8) throw badRequest('비밀번호는 8자 이상이어야 합니다');
  if (passwordTooLong(p)) throw badRequest('비밀번호가 너무 깁니다 (UTF-8 기준 72바이트 이하, 한글은 약 24자까지)');
  return p;
}

const phone = (body, key = 'phone', label = '전화번호') =>
  reqString(body, key, label, { max: 20, pattern: PHONE_RE, patternMsg: '전화번호 형식이 올바르지 않습니다 (예: 010-1234-5678)' });

export async function signup(role, body) {
  const name = reqString(body, 'name', '이름', { max: 30 });
  const pw = password(body);
  const passwordHash = await hashPassword(pw);
  let user;
  if (role === ROLES.CUSTOMER) {
    const email = reqString(body, 'email', '이메일', { max: 100, pattern: EMAIL_RE }).toLowerCase();
    user = await repo.insertCustomer({ name, passwordHash, phone: phone(body), email });
  } else if (role === ROLES.OWNER) {
    const brn = reqString(body, 'business_registration_number', '사업자등록번호', {
      max: 12, pattern: BRN_RE, patternMsg: '사업자등록번호는 000-00-00000 형식이어야 합니다',
    });
    user = await repo.insertOwner({ name, passwordHash, phone: phone(body, 'phone', '연락처'), brn });
  } else if (role === ROLES.RIDER) {
    const transportMode = oneOf(body?.transport_mode, TRANSPORT_MODES, '운송수단');
    user = await repo.insertRider({ name, passwordHash, phone: phone(body, 'phone', '연락처'), transportMode });
  } else {
    throw badRequest('지원하지 않는 역할입니다');
  }
  return { token: signToken(role, user.id, user.name), user: { role, ...user } };
}

function timingSafeEqualStr(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export async function login(role, body) {
  if (role === ROLES.ADMIN) {
    const ok = timingSafeEqualStr(body?.username ?? '', config.admin.username)
      && timingSafeEqualStr(body?.password ?? '', config.admin.password);
    if (!ok) throw unauthorized(LOGIN_FAILED);
    return { token: signToken(ROLES.ADMIN, 0, '관리자'), user: { role, id: 0, name: '관리자' } };
  }
  const pw = typeof body?.password === 'string' ? body.password : '';
  if (passwordTooLong(pw)) throw unauthorized(LOGIN_FAILED); // bcrypt 72바이트 절단으로 다른 값이 통과하지 않도록
  let row;
  if (role === ROLES.CUSTOMER) row = await repo.findCustomerByEmail(String(body?.email ?? '').trim().toLowerCase());
  else if (role === ROLES.OWNER) row = await repo.findOwnerByBrn(String(body?.business_registration_number ?? '').trim());
  else if (role === ROLES.RIDER) row = await repo.findRiderByPhone(String(body?.phone ?? '').trim());
  else throw badRequest('지원하지 않는 역할입니다');
  if (!row || !(await verifyPassword(pw, row.password_hash))) throw unauthorized(LOGIN_FAILED);
  return { token: signToken(role, row.id, row.name), user: { role, id: row.id, name: row.name } };
}
