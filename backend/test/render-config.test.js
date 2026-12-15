// Render 환경 설정: 기본값 없이 실패(fail closed) + 앱 전체 보호, 로컬 동작은 그대로
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const RENDER_ENV = {
  RENDER: 'true', NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/x',
  JWT_SECRET: 'generated-secret', ADMIN_PASSWORD: 'generated-admin', DEMO_PASSCODE: 'team-pass-1234',
};
const CLEAN = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(RENDER|DEMO_|DATABASE_URL|JWT_|ADMIN_|NODE_ENV|CORS_ORIGIN|DB_AUTO_INIT|PORT)/.test(k)));

function run(env, code) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...CLEAN, ...env }, encoding: 'utf8', cwd: new URL('..', import.meta.url) });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr };
}
const loadConfig = "const { config } = await import('./src/config/index.js'); console.log(JSON.stringify({ gate: config.demoGate, cors: config.corsOrigin }));";

test('Render: 필수 비밀값이 없으면 시작 실패', () => {
  for (const key of ['DEMO_PASSCODE', 'JWT_SECRET', 'ADMIN_PASSWORD', 'DATABASE_URL']) {
    const env = { ...RENDER_ENV };
    delete env[key];
    assert.notEqual(run(env, loadConfig).code, 0, key);
  }
  assert.notEqual(run({ ...RENDER_ENV, DEMO_PASSCODE: 'short' }, loadConfig).code, 0);
  assert.notEqual(run({ ...RENDER_ENV, ADMIN_PASSWORD: 'admin1234' }, loadConfig).code, 0);
});

test('Render: gate 켜짐, Secure 쿠키, 같은 출처 CORS', () => {
  const r = run({ ...RENDER_ENV, RENDER_EXTERNAL_URL: 'https://bigyo-eat.onrender.com' }, loadConfig);
  assert.equal(r.code, 0, r.err);
  const c = JSON.parse(r.out);
  assert.equal(c.gate.enabled, true);
  assert.equal(c.gate.secureCookie, true);
  assert.equal(c.cors, 'https://bigyo-eat.onrender.com');
});

test('로컬: 기존 기본값 유지, gate 꺼짐', () => {
  const r = run({}, loadConfig);
  assert.equal(r.code, 0, r.err);
  const c = JSON.parse(r.out);
  assert.equal(c.gate.enabled, false);
  assert.equal(c.cors, 'http://localhost:5173');
});

const probe = `
const { createApp } = await import('./src/app.js');
const s = createApp().listen(0, '127.0.0.1');
await new Promise((r) => s.on('listening', r));
const b = 'http://127.0.0.1:' + s.address().port;
const st = async (p, h) => (await fetch(b + p, { headers: h, redirect: 'manual' })).status;
console.log(JSON.stringify({ health: await st('/api/health'), api: await st('/api/restaurants'), page: await st('/', { accept: 'text/html' }) }));
s.close(); (await import('./src/db/pool.js')).pool.end();`;

test('Render 앱: health 외 전부 잠김', () => {
  const r = run(RENDER_ENV, probe);
  assert.equal(r.code, 0, r.err);
  const s = JSON.parse(r.out);
  assert.equal(s.health, 503, 'health 는 gate 를 거치지 않음 (DB 없음 → 503)');
  assert.equal(s.api, 401);
  assert.equal(s.page, 302);
});

test('로컬 앱: gate 없음 (기존 동작)', () => {
  const r = run({}, probe);
  assert.equal(r.code, 0, r.err);
  assert.notEqual(JSON.parse(r.out).api, 401);
});
