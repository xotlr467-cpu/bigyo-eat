// 빈 DB 자동 초기화 (Render 배포용, DB_AUTO_INIT=true 일 때만 서버 시작 전에 실행)
// - 트랜잭션 + advisory lock: 인스턴스가 동시에 떠도 한 번만, 실패하면 전부 롤백
// - 현재 스키마가 "완전히 비어 있을 때만" schema.sql + seed.sql 적용
// - 비교잇 스키마가 이미 완전하면 아무것도 하지 않음 (기존 데이터 보존)
// - 일부만 있거나 다른 객체가 있으면 거부하고 서버를 띄우지 않음 (fail closed)
// - schema.sql 의 DROP 서문(로컬 db:reset 용)은 제거하고, 남은 SQL 에 파괴적 구문이 있으면 거부
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DB_DIR = path.dirname(fileURLToPath(import.meta.url));
const LOCK_KEY = 4_270_311_917; // 'bigyo-eat bootstrap' 고정 키 (bigint)

export const EXPECTED_TABLES = [
  'customers', 'addresses', 'owners', 'riders', 'restaurants', 'menus', 'other_platforms',
  'platform_listings', 'platform_menu_prices', 'restaurant_settlements', 'rider_settlements',
  'orders', 'order_items', 'price_guarantees', 'reviews', 'deliveries', 'delivery_locations',
];
export const EXPECTED_TYPES = [
  'order_status', 'payment_status', 'payment_method', 'delivery_status', 'payout_status',
  'transport_mode', 'rider_status', 'no_guarantee_reason',
];
export const EXPECTED_FUNCTIONS = ['check_order_completeness'];

const DESTRUCTIVE = /\b(DROP|TRUNCATE|ALTER\s+\w+(\s+\w+)?\s+(RENAME|OWNER)|DELETE\s+FROM|REASSIGN|GRANT|REVOKE)\b/i;
const TX_CONTROL = /^\s*(BEGIN|START\s+TRANSACTION|COMMIT|END|ROLLBACK|ABORT|SAVEPOINT|RELEASE)\b[^;\n]*;\s*$/gim;

/** 주석 제거 (검사용; 실행은 원문 기반). '...' 와 $$...$$ 안의 -- 는 이 SQL 에 없다. */
const stripComments = (sql) => sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');

/**
 * schema.sql: 맨 앞의 DROP ... ; 구문(로컬 재생성용 서문)만 제거. 이후 어디든 DROP 이 남아 있으면 거부.
 * @param {string} sql
 */
export function prepareSchemaSql(sql) {
  const lines = sql.replace(/\r\n/g, '\n');
  // 첫 CREATE 이전 구간에서만 DROP 문을 제거한다
  const firstCreate = lines.search(/^\s*CREATE\b/im);
  if (firstCreate < 0) throw new Error('schema.sql 에 CREATE 문이 없습니다');
  const preamble = lines.slice(0, firstCreate).replace(/^\s*DROP\b[^;]*;/gim, '');
  const out = localizeSettings(preamble + lines.slice(firstCreate));
  assertSafe(out, 'schema.sql');
  return out;
}

/**
 * seed.sql: 자체 BEGIN;/COMMIT; 를 제거해 바깥 트랜잭션 안에서 실행되게 한다.
 * (남겨 두면 COMMIT 이 바깥 트랜잭션을 중간에 확정해 원자성이 깨진다)
 * @param {string} sql
 */
export function prepareSeedSql(sql) {
  const out = localizeSettings(sql.replace(/\r\n/g, '\n').replace(TX_CONTROL, ''));
  assertSafe(out, 'seed.sql');
  return out;
}

/**
 * SET 은 트랜잭션 범위(SET LOCAL)로 바꿔 풀 연결에 남지 않게 한다.
 * client_encoding 은 node-pg 가 접속할 때 UTF8 로 정하므로 문장 자체를 제거한다.
 */
function localizeSettings(sql) {
  return sql
    .replace(/^[ \t]*SET\s+(LOCAL\s+|SESSION\s+)?client_encoding\b[^;]*;[ \t]*\n?/gim, '')
    .replace(/^([ \t]*)SET\s+(?!LOCAL\b)/gim, '$1SET LOCAL ');
}

function assertSafe(sql, name) {
  const code = stripComments(sql);
  const bad = DESTRUCTIVE.exec(code);
  if (bad) throw new Error(`${name} 에 자동 초기화에서 허용하지 않는 구문이 있습니다: ${bad[0]}`);
  // plpgsql 본문의 BEGIN/END 는 ';' 없이 줄이 끝나거나 'END;' 형태 — $$ 본문을 빼고 검사
  const outsideBodies = code.replace(/\$\$[\s\S]*?\$\$/g, '');
  if (new RegExp(TX_CONTROL.source, 'im').test(outsideBodies)) {
    throw new Error(`${name} 에 트랜잭션 제어문(BEGIN/COMMIT 등)이 남아 있습니다`);
  }
}

export function loadBootstrapSql(dir = DB_DIR) {
  return {
    schema: prepareSchemaSql(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8')),
    seed: prepareSeedSql(fs.readFileSync(path.join(dir, 'seed.sql'), 'utf8')),
  };
}

/**
 * 현재 스키마(current_schema)의 객체 현황.
 * 확장(extension)이 소유한 객체(pg_depend deptype 'e')는 제외한다 — 호스팅 DB 가 public 에
 * 미리 설치한 확장 때문에 빈 DB 로 인식하지 못하는 일을 막는다.
 */
async function inspect(client) {
  const notExt = (catalog, alias) => `NOT EXISTS (SELECT 1 FROM pg_depend d
          WHERE d.classid = '${catalog}'::regclass AND d.objid = ${alias}.oid AND d.deptype = 'e')`;
  const { rows: [r] } = await client.query(`
    WITH ns AS (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
    SELECT
      (SELECT COALESCE(array_agg(c.relname::text), '{}') FROM pg_class c
        WHERE c.relnamespace = (SELECT oid FROM ns) AND c.relkind IN ('r','p') AND ${notExt('pg_class', 'c')}) AS tables,
      (SELECT COUNT(*)::int FROM pg_class c
        WHERE c.relnamespace = (SELECT oid FROM ns) AND c.relkind IN ('r','p','v','m','f','S','c')
          AND ${notExt('pg_class', 'c')}) AS relations,
      (SELECT COALESCE(array_agg(t.typname::text), '{}') FROM pg_type t
        WHERE t.typnamespace = (SELECT oid FROM ns) AND t.typtype IN ('e','d','r','m') AND ${notExt('pg_type', 't')}) AS types,
      (SELECT COALESCE(array_agg(p.proname::text), '{}') FROM pg_proc p
        WHERE p.pronamespace = (SELECT oid FROM ns) AND ${notExt('pg_proc', 'p')}) AS functions,
      current_schema() AS schema`);
  if (!r.schema) throw new Error('current_schema() 가 없습니다 (search_path 확인)');
  return r;
}

/** @returns {'empty' | 'complete' | 'partial'} */
export function classify({ tables, relations, types, functions }) {
  const has = (list, names) => names.filter((n) => list.includes(n)).length;
  const t = has(tables, EXPECTED_TABLES);
  const ty = has(types, EXPECTED_TYPES);
  const f = has(functions, EXPECTED_FUNCTIONS);
  if (relations === 0 && types.length === 0 && functions.length === 0) return 'empty';
  if (t === EXPECTED_TABLES.length && ty === EXPECTED_TYPES.length && f === EXPECTED_FUNCTIONS.length) return 'complete';
  return 'partial';
}

/**
 * @param {import('pg').Pool} pool
 * @param {{ log?: (msg: string) => void, sql?: { schema: string, seed: string } }} [opts]
 * @returns {Promise<'initialized' | 'existing'>}
 */
export async function bootstrapDatabase(pool, { log = console.log, sql } = {}) {
  const prepared = sql ?? loadBootstrapSql(); // DB 에 손대기 전에 SQL 안전성부터 검사
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const before = await inspect(client);
    const state = classify(before);
    if (state === 'complete') {
      await client.query('COMMIT');
      log('[db] 기존 스키마가 있어 자동 초기화를 건너뜁니다 (데이터 유지)');
      return 'existing';
    }
    if (state === 'partial') {
      throw new Error(
        `[db] 현재 스키마(${before.schema})가 비어 있지 않지만 비교잇 스키마가 완전하지 않습니다. `
        + '데이터 보호를 위해 자동 초기화를 거부합니다. DB 를 직접 확인하세요.',
      );
    }
    log('[db] 빈 데이터베이스 — schema.sql + seed.sql 을 한 번 적용합니다');
    await client.query(prepared.schema);
    await client.query(prepared.seed);
    if (classify(await inspect(client)) !== 'complete') throw new Error('[db] 초기화 후 스키마 검증에 실패했습니다');
    await client.query('COMMIT');
    log('[db] 초기화 완료');
    return 'initialized';
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
