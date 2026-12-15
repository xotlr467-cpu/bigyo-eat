// 빈 DB 자동 초기화 (Render 배포용, DB_AUTO_INIT=true 일 때만 서버 시작 전에 실행)
// - 트랜잭션 + advisory lock: 인스턴스가 동시에 떠도 한 번만, 실패하면 전부 롤백
// - 현재 스키마가 "완전히 비어 있을 때만" schema.sql + seed.sql + demo-catalog.sql 적용
// - 비교잇 스키마가 이미 완전하면 기존 데이터는 그대로 두고, 확장 카탈로그(demo-catalog.sql)가 아직 없을 때만
//   한 번 추가 (INSERT ... ON CONFLICT DO NOTHING 만 사용. 실패하면 그 트랜잭션만 롤백하고 서버는 계속 시작)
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
/** demo-catalog.sql 이 맨 먼저 넣는 점주 211 의 사업자번호 — 있으면 카탈로그가 이미 적용된 DB 로 본다 */
export const CATALOG_MARKER_BRN = '211-81-10211';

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
 * demo-catalog.sql 도 같은 규칙으로 준비한다.
 * @param {string} sql
 * @param {string} [name] 오류 메시지용 파일명
 */
export function prepareSeedSql(sql, name = 'seed.sql') {
  const out = localizeSettings(sql.replace(/\r\n/g, '\n').replace(TX_CONTROL, ''));
  assertSafe(out, name);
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
    catalog: prepareSeedSql(fs.readFileSync(path.join(dir, 'demo-catalog.sql'), 'utf8'), 'demo-catalog.sql'),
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
 * @param {{ log?: (msg: string) => void, sql?: { schema: string, seed: string, catalog?: string } }} [opts]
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
      log('[db] 기존 스키마가 있어 자동 초기화를 건너뜁니다 (데이터 유지)');
      await topUpCatalog(client, prepared.catalog, log); // 트랜잭션을 끝낸다 (COMMIT 또는 ROLLBACK)
      return 'existing';
    }
    if (state === 'partial') {
      throw new Error(
        `[db] 현재 스키마(${before.schema})가 비어 있지 않지만 비교잇 스키마가 완전하지 않습니다. `
        + '데이터 보호를 위해 자동 초기화를 거부합니다. DB 를 직접 확인하세요.',
      );
    }
    log(`[db] 빈 데이터베이스 — schema.sql + seed.sql${prepared.catalog ? ' + demo-catalog.sql' : ''} 을 한 번 적용합니다`);
    await client.query(prepared.schema);
    await client.query(prepared.seed);
    if (prepared.catalog) await client.query(prepared.catalog);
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

/**
 * 기존 DB(BEGIN + advisory lock 상태)에 확장 카탈로그가 없으면 한 번 추가하고 트랜잭션을 끝낸다.
 * 카탈로그는 비파괴·멱등이지만, 혹시 실패해도 롤백만 하고 서버 시작은 막지 않는다 (기존 데이터 영향 없음).
 * 이미 적용된 DB 는 건너뛰므로, 시연 중 점주가 지운 카탈로그 메뉴가 재시작 때 되살아나지 않는다.
 */
async function topUpCatalog(client, catalog, log) {
  if (!catalog) {
    await client.query('COMMIT');
    return;
  }
  try {
    const { rows } = await client.query(
      'SELECT EXISTS (SELECT 1 FROM owners WHERE business_registration_number = $1) AS present',
      [CATALOG_MARKER_BRN],
    );
    if (rows[0]?.present) {
      await client.query('COMMIT');
      return;
    }
    log('[db] 확장 시연 카탈로그(demo-catalog.sql)를 추가합니다 (기존 행은 덮어쓰지 않음)');
    await client.query(catalog);
    await client.query('COMMIT');
    log('[db] 확장 카탈로그 추가 완료');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    log(`[db] 확장 카탈로그 추가를 건너뜁니다 (롤백됨, 기존 데이터 영향 없음): ${err.message}`);
  }
}
