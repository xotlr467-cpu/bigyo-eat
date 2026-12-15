// 팀 시연 비밀번호 문 (Render 배포 보호) 테스트 — DB 불필요
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import { createDemoGate, safeNext } from '../src/middlewares/demo-gate.js';

let server;
let base;
let clock = Date.now();
const gate = createDemoGate({ passcode: 'team-pass-1234', secret: 'jwt-secret', secureCookie: true, now: () => clock });

before(async () => {
  const app = express();
  app.use(gate.router);
  app.use(gate.guard);
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/me', (req, res) => res.json({ auth: req.headers.authorization || null }));
  app.get('/uploads/a.png', (_req, res) => res.send('img'));
  app.get(/.*/, (_req, res) => res.type('html').send('<html>spa</html>'));
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const html = { accept: 'text/html' };
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
const login = (passcode, next = '/orders') => fetch(`${base}/__gate`, {
  method: 'POST', redirect: 'manual',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ passcode, next }),
});

test('health 는 비밀번호 없이 통과', async () => {
  const r = await fetch(`${base}/api/health`);
  assert.equal(r.status, 200);
});

test('페이지 요청은 gate 로 리다이렉트, API·업로드는 401 JSON', async () => {
  const page = await fetch(`${base}/restaurants/1?x=1`, { headers: html, redirect: 'manual' });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/__gate?next=%2Frestaurants%2F1%3Fx%3D1');
  const api = await fetch(`${base}/api/me`, { headers: { authorization: 'Bearer abc' } });
  assert.equal(api.status, 401);
  assert.equal((await api.json()).error.code, 'DEMO_GATE_REQUIRED');
  assert.equal((await fetch(`${base}/uploads/a.png`)).status, 401);
  assert.equal((await fetch(`${base}/api/health/x`)).status, 401);
});

test('gate 페이지는 next 를 이스케이프', async () => {
  const r = await fetch(`${base}/__gate?next=${encodeURIComponent('/"><script>')}`);
  const body = await r.text();
  assert.equal(r.status, 200);
  assert.ok(!body.includes('<script>'));
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
});

test('틀린 비밀번호는 401, 쿠키 없음', async () => {
  const r = await login('wrong');
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('set-cookie'), null);
});

test('맞는 비밀번호 → Secure HttpOnly 쿠키, 이후 Bearer API 와 함께 동작', async () => {
  const r = await login('team-pass-1234', '/orders');
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/orders');
  const raw = r.headers.get('set-cookie');
  assert.match(raw, /^__Host-bigyo_gate=/);
  for (const attr of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(raw.includes(attr), attr);
  const cookie = cookieOf(r);
  const api = await fetch(`${base}/api/me`, { headers: { cookie, authorization: 'Bearer tok' } });
  assert.equal(api.status, 200);
  assert.deepEqual(await api.json(), { auth: 'Bearer tok' });
  const page = await fetch(`${base}/orders`, { headers: { ...html, cookie } });
  assert.equal(page.status, 200);
});

test('외부 next 는 / 로 고정 (오픈 리다이렉트 방지)', async () => {
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/__gate', '']) assert.equal(safeNext(bad), '/');
  const r = await login('team-pass-1234', '//evil.com');
  assert.equal(r.headers.get('location'), '/');
});

test('위조·만료·다른 비밀번호의 쿠키는 거부', async () => {
  const exp = Math.floor(clock / 1000) + 100;
  const good = gate.sign(exp);
  assert.ok(gate.verify(good));
  assert.equal(gate.verify(`${exp + 1}.${good.split('.')[1]}`), null);
  assert.equal(gate.verify(gate.sign(Math.floor(clock / 1000) - 1)), null);
  const other = createDemoGate({ passcode: 'other-pass-99', secret: 'jwt-secret', secureCookie: true });
  assert.equal(gate.verify(other.sign(exp)), null);
  const r = await fetch(`${base}/api/me`, { headers: { cookie: `${gate.cookieName}=${other.sign(exp)}` } });
  assert.equal(r.status, 401);
});

test('반복 실패는 429 로 제한', async () => {
  const g = createDemoGate({ passcode: 'p-123456789', secret: 's', secureCookie: false });
  const app = express();
  app.use(g.router);
  const s = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  const url = `http://127.0.0.1:${s.address().port}/__gate`;
  const post = (passcode) => fetch(url, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `passcode=${passcode}` });
  try {
    for (let i = 0; i < 10; i += 1) assert.equal((await post('x')).status, 401);
    assert.equal((await post('x')).status, 429);
    assert.equal((await post('p-123456789')).status, 429, '잠긴 동안에는 맞는 비밀번호도 거부');
  } finally { s.close(); }
});

test('passcode/secret 없이 만들 수 없음 (fail closed)', () => {
  assert.throws(() => createDemoGate({ passcode: '', secret: 's', secureCookie: true }));
  assert.throws(() => createDemoGate({ passcode: 'p', secret: '', secureCookie: true }));
});
