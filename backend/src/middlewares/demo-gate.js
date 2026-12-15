// 팀 시연 비밀번호 문(gate) — 공개 URL(Render)에 올린 시연 사이트 전체를 팀원만 보도록 막는다.
// - /api/health 만 예외 (Render 헬스체크)
// - 통과하면 HttpOnly 서명 쿠키를 발급. 브라우저가 같은 출처 요청에 자동으로 붙이므로
//   기존 Bearer JWT API(Authorization 헤더)와 함께 동작한다. 쿠키는 JWT 를 대신하지 않는다.
import crypto from 'node:crypto';
import express from 'express';

export const GATE_PATH = '/__gate';
const EXEMPT_PATHS = new Set(['/api/health']);
const MAX_AGE_SEC = 7 * 24 * 60 * 60;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_PER_IP = 10;
const RATE_GLOBAL = 200;

const sha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest();
const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest('base64url');

function safeEqual(a, b) {
  // 길이 노출을 막기 위해 해시끼리 비교
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* 잘못된 인코딩 무시 */ }
  }
  return out;
}

/** 다른 사이트로 튀지 않는 내부 경로만 허용 */
export function safeNext(next) {
  const s = typeof next === 'string' ? next : '';
  if (!s.startsWith('/') || s.startsWith('//') || s.startsWith('/\\') || s.startsWith(GATE_PATH)) return '/';
  if (/[\u0000-\u001f\\]/.test(s)) return '/';
  return s.length > 2000 ? '/' : s;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function gatePage(next, message) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>비교잇 시연</title><style>
:root{color-scheme:light dark;--bg:#f6f4ef;--card:#fff;--fg:#1d1b18;--muted:#6b665d;--accent:#e4572e;--err:#b42318}
@media (prefers-color-scheme:dark){:root{--bg:#141311;--card:#1f1d1a;--fg:#f2efe8;--muted:#a59f94;--err:#ff8a7a}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:16px}
form{width:100%;max-width:360px;background:var(--card);padding:28px 24px;border-radius:16px;box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{margin:0 0 4px;font-size:22px}p{margin:0 0 18px;color:var(--muted);font-size:14px}
input{width:100%;padding:12px 14px;font:inherit;border:1px solid #8884;border-radius:10px;background:transparent;color:inherit}
button{margin-top:12px;width:100%;padding:12px;font:inherit;font-weight:600;border:0;border-radius:10px;background:var(--accent);color:#fff;cursor:pointer}
.err{color:var(--err);font-size:14px;margin:10px 0 0}
</style></head><body>
<form method="post" action="${GATE_PATH}">
<h1>비교잇 팀 시연</h1><p>팀에게 받은 시연 비밀번호를 입력하세요.</p>
<input type="hidden" name="next" value="${escapeHtml(next)}">
<input type="password" name="passcode" aria-label="시연 비밀번호" placeholder="시연 비밀번호" autocomplete="current-password" required autofocus>
${message ? `<p class="err" role="alert">${escapeHtml(message)}</p>` : ''}
<button>들어가기</button>
</form></body></html>`;
}

/**
 * @param {{ passcode: string, secret: string, secureCookie: boolean, now?: () => number }} opts
 */
export function createDemoGate({ passcode, secret, secureCookie, now = Date.now }) {
  if (!passcode || !secret) throw new Error('demo gate: passcode 와 secret 이 필요합니다');
  // 비밀번호나 JWT 비밀키가 바뀌면 기존 쿠키는 모두 무효
  const key = crypto.createHmac('sha256', secret).update(`demo-gate:v1:${passcode}`).digest();
  const cookieName = secureCookie ? '__Host-bigyo_gate' : 'bigyo_gate';

  const sign = (exp) => `${exp}.${hmac(key, `gate:${exp}`)}`;
  function verify(value) {
    const m = /^(\d{10,13})\.([A-Za-z0-9_-]{43})$/.exec(value || '');
    if (!m) return null;
    const exp = Number(m[1]);
    if (!(exp * 1000 > now())) return null;
    return safeEqual(sign(exp), value) ? exp : null;
  }
  function setCookie(res) {
    const exp = Math.floor(now() / 1000) + MAX_AGE_SEC;
    const attrs = [`${cookieName}=${sign(exp)}`, 'Path=/', `Max-Age=${MAX_AGE_SEC}`, 'HttpOnly', 'SameSite=Lax'];
    if (secureCookie) attrs.push('Secure');
    res.append('Set-Cookie', attrs.join('; '));
  }

  // 무차별 대입 제한 (IP별 + 전체). 프록시 헤더 위조로 IP 제한을 우회해도 전체 한도가 남는다.
  const failures = new Map();
  let global = { start: 0, count: 0 };
  function limited(ip) {
    const t = now();
    if (t - global.start > RATE_WINDOW_MS) global = { start: t, count: 0 };
    const rec = failures.get(ip);
    if (rec && t - rec.start > RATE_WINDOW_MS) failures.delete(ip);
    return global.count >= RATE_GLOBAL || (failures.get(ip)?.count ?? 0) >= RATE_PER_IP;
  }
  function recordFailure(ip) {
    const t = now();
    global.count += 1;
    const rec = failures.get(ip);
    if (rec) rec.count += 1;
    else {
      if (failures.size > 10000) failures.clear();
      failures.set(ip, { start: t, count: 1 });
    }
  }

  const sendPage = (res, status, next, message) => {
    res.status(status)
      .set({
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'Referrer-Policy': 'no-referrer',
      })
      .type('html')
      .send(gatePage(next, message));
  };

  const router = express.Router();
  router.get(GATE_PATH, (req, res) => sendPage(res, 200, safeNext(req.query.next)));
  router.post(GATE_PATH, express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
    const next = safeNext(req.body?.next);
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (limited(ip)) return sendPage(res, 429, next, '시도가 너무 많습니다. 15분 뒤에 다시 시도하세요.');
    const given = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!given || !safeEqual(given, passcode)) {
      recordFailure(ip);
      return sendPage(res, 401, next, '비밀번호가 올바르지 않습니다.');
    }
    failures.delete(ip);
    setCookie(res);
    res.set('Cache-Control', 'no-store').redirect(303, next);
  });

  function guard(req, res, next) {
    if (EXEMPT_PATHS.has(req.path)) return next();
    const exp = verify(parseCookies(req.headers.cookie)[cookieName]);
    if (exp) {
      // 남은 기간이 절반 이하이면 연장 (시연 중 갑자기 잠기지 않도록)
      if (exp * 1000 - now() < (MAX_AGE_SEC * 1000) / 2) setCookie(res);
      res.set('X-Robots-Tag', 'noindex, nofollow');
      return next();
    }
    const wantsPage = (req.method === 'GET' || req.method === 'HEAD')
      && !req.path.startsWith('/api/') && !req.path.startsWith('/uploads/')
      && (req.headers.accept || '').includes('text/html');
    if (wantsPage) {
      return res.set('Cache-Control', 'no-store').redirect(302, `${GATE_PATH}?next=${encodeURIComponent(safeNext(req.originalUrl))}`);
    }
    return res.status(401).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).json({
      error: { code: 'DEMO_GATE_REQUIRED', message: '시연 비밀번호 확인이 필요합니다. 페이지를 새로고침하세요.' },
    });
  }

  return { router, guard, cookieName, sign, verify };
}
