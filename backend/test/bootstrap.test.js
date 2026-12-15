// 빈 DB 자동 초기화 테스트 — 실제 DB 대신 쿼리를 기록하는 가짜 클라이언트 사용
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXPECTED_FUNCTIONS, EXPECTED_TABLES, EXPECTED_TYPES,
  bootstrapDatabase, classify, loadBootstrapSql, prepareSchemaSql, prepareSeedSql,
} from '../src/db/bootstrap.js';

const EMPTY = { tables: [], relations: 0, types: [], functions: [], schema: 'public' };
const COMPLETE = { tables: [...EXPECTED_TABLES], relations: 40, types: [...EXPECTED_TYPES], functions: [...EXPECTED_FUNCTIONS], schema: 'public' };

function fakePool(states) {
  const log = [];
  let i = 0;
  const client = {
    async query(text, params) {
      log.push(params ? [text, params] : text);
      if (/pg_namespace/.test(text)) return { rows: [states[Math.min(i++, states.length - 1)]] };
      return { rows: [] };
    },
    release() { log.push('RELEASE'); },
  };
  return { log, pool: { connect: async () => client } };
}

test('실제 schema.sql: DROP 서문 제거, 파괴적 구문 없음', () => {
  const { schema, seed } = loadBootstrapSql();
  assert.doesNotMatch(schema, /\bDROP\b/i);
  assert.match(schema, /CREATE TABLE customers/);
  assert.match(schema, /CREATE CONSTRAINT TRIGGER trg_orders_completeness/);
  assert.match(schema, /^SET LOCAL client_min_messages/m);
  // client_encoding 은 node-pg 접속 설정(UTF8)에 맡기고 문장을 제거
  assert.doesNotMatch(schema + seed, /client_encoding/i);
  assert.doesNotMatch(schema + seed, /^\s*SET\s+(?!LOCAL)/im);
  // 실제 seed.sql: 자체 BEGIN;/COMMIT; 가 제거되어 바깥 트랜잭션 안에서 실행
  assert.doesNotMatch(seed, /^\s*(BEGIN|COMMIT)\s*;/im);
  assert.match(seed, /INSERT INTO customers/);
  for (const t of EXPECTED_TABLES) assert.match(schema, new RegExp(`CREATE TABLE ${t} \\(`), t);
});

test('CREATE 이후의 DROP·TRUNCATE·DELETE 는 거부', () => {
  assert.throws(() => prepareSchemaSql('CREATE TABLE a (x int);\nDROP TABLE a;'), /DROP/);
  assert.throws(() => prepareSeedSql('TRUNCATE customers;'), /TRUNCATE/);
  assert.throws(() => prepareSeedSql('DELETE FROM customers;'), /DELETE/);
  assert.throws(() => prepareSchemaSql('DROP TABLE a;'), /CREATE/);
  assert.throws(() => prepareSchemaSql('CREATE TABLE a (x int);\nCOMMIT;'), /트랜잭션/);
  // 주석 안의 DROP 은 무시
  assert.doesNotThrow(() => prepareSeedSql('-- DROP 은 하지 않는다\nINSERT INTO t VALUES (1);'));
});

test('classify: 빈 DB / 완전 / 일부 / 다른 객체', () => {
  assert.equal(classify(EMPTY), 'empty');
  assert.equal(classify(COMPLETE), 'complete');
  assert.equal(classify({ ...EMPTY, tables: ['customers'], relations: 2 }), 'partial');
  assert.equal(classify({ ...COMPLETE, types: EXPECTED_TYPES.slice(1) }), 'partial');
  assert.equal(classify({ ...EMPTY, tables: ['unrelated'], relations: 1 }), 'partial');
  assert.equal(classify({ ...EMPTY, types: ['order_status'] }), 'partial');
  assert.equal(classify({ ...EMPTY, relations: 1 }), 'partial', '뷰·시퀀스만 있어도 빈 DB 가 아님');
});

const sql = { schema: '-- schema', seed: '-- seed' };

test('빈 DB: 트랜잭션 + advisory lock 안에서 schema → seed → 검증 → COMMIT', async () => {
  const { pool, log } = fakePool([EMPTY, COMPLETE]);
  assert.equal(await bootstrapDatabase(pool, { sql, log: () => {} }), 'initialized');
  const steps = log.map((q) => (Array.isArray(q) ? q[0] : q)).map((q) => (/pg_namespace/.test(q) ? 'INSPECT' : q));
  assert.deepEqual(steps, ['BEGIN', 'SELECT pg_advisory_xact_lock($1)', 'INSPECT', '-- schema', '-- seed', 'INSPECT', 'COMMIT', 'RELEASE']);
});

test('기존 스키마: 아무것도 실행하지 않음 (데이터 보존)', async () => {
  const { pool, log } = fakePool([COMPLETE]);
  assert.equal(await bootstrapDatabase(pool, { sql, log: () => {} }), 'existing');
  assert.ok(!log.includes('-- schema') && !log.includes('-- seed'));
  assert.ok(log.includes('COMMIT'));
});

test('일부만 있는 스키마: 거부하고 ROLLBACK', async () => {
  const { pool, log } = fakePool([{ ...EMPTY, tables: ['customers', 'orders'], relations: 2 }]);
  await assert.rejects(bootstrapDatabase(pool, { sql, log: () => {} }), /완전하지 않습니다/);
  assert.ok(!log.includes('-- schema'));
  assert.ok(log.includes('ROLLBACK') && !log.includes('COMMIT'));
  assert.equal(log.at(-1), 'RELEASE');
});

test('초기화 후 검증 실패: ROLLBACK', async () => {
  const { pool, log } = fakePool([EMPTY, { ...EMPTY, tables: ['customers'], relations: 1 }]);
  await assert.rejects(bootstrapDatabase(pool, { sql, log: () => {} }), /검증/);
  assert.ok(log.includes('ROLLBACK') && !log.includes('COMMIT'));
});
