// 확장 시연 카탈로그(demo-catalog.sql) 테스트
// - 정적 검사: 항상 실행 (DB 불필요)
// - 실제 PostgreSQL 검사: DEMO_CATALOG_TEST_DATABASE_URL 이 있을 때만 실행.
//   그 DB 안에 임시 스키마(demo_catalog_test_*)를 만들고 search_path 를 그 스키마로만 제한해 검사한 뒤 스키마를 지운다.
//   (다른 스키마의 데이터는 건드리지 않는다. 그래도 전용 테스트 DB 를 쓰는 것을 권장)
//   예: DEMO_CATALOG_TEST_DATABASE_URL=postgresql://localhost:5432/bigyo_test npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bootstrapDatabase, loadBootstrapSql } from '../src/db/bootstrap.js';
import { computeComparison } from '../src/modules/pricing/price-guarantee.js';
import { commissionAmount } from '../src/utils/money.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_DIR = path.join(ROOT, 'src/db');
const read = (p) => fs.readFileSync(p, 'utf8');
const CATALOG = read(path.join(DB_DIR, 'demo-catalog.sql'));

const EXPECTED = [
  [311, '한식', '비빔밥'], [312, '중식', '짜장면'], [313, '일식', '연어초밥'], [314, '피자', '페퍼로니피자'],
  [315, '햄버거', '치즈버거'], [316, '샐러드', '닭가슴살샐러드'], [317, '아시안', '쌀국수'],
  [318, '카페·디저트', '딸기케이크'], [319, '족발·보쌈', '보쌈'], [320, '분식', '떡볶이'],
];

describe('demo-catalog.sql 정적 검사', () => {
  test('한 트랜잭션, INSERT 는 모두 ON CONFLICT DO NOTHING, 파괴적 구문 없음', () => {
    const code = CATALOG.replace(/--[^\n]*/g, '');
    assert.match(code, /^\s*BEGIN;/m);
    assert.match(code, /^\s*COMMIT;\s*$/m);
    assert.doesNotMatch(code, /\b(DROP|TRUNCATE|DELETE|ALTER|GRANT|REVOKE)\b/i);
    const inserts = code.match(/INSERT INTO \w+/g);
    const guarded = code.match(/ON CONFLICT DO NOTHING/g) ?? [];
    // order_items·price_guarantees·deliveries 는 같은 문장에서 방금 넣은 주문에만 붙으므로 충돌이 날 수 없다(주문 조건에서 ID 미사용 확인)
    assert.equal(inserts.length - 3, guarded.length, '자식 3개를 뺀 모든 INSERT 는 ON CONFLICT DO NOTHING');
    // UPDATE 는 같은 문장에서 새로 만든 정산(ins)에 연결할 때만
    for (const m of code.matchAll(/UPDATE (\w+)[\s\S]*?;/g)) assert.match(m[0], /JOIN ins ON ins\.settlement_id/, m[1]);
    // 원본 시드 행(101~102, 201~202, 301~302, 401~406, 501~502, 601~602, 1001)을 새로 넣지 않는다
    assert.doesNotMatch(code, /^\s*\((101|102|201|202|301|302|501|502|1001), /m);
  });

  test('음식점 311~320: 카테고리·대표 메뉴(메뉴 ID 4xx1) 정확', () => {
    for (const [id, category, dish] of EXPECTED) {
      assert.match(CATALOG, new RegExp(`\\(${id}, ${id - 100}, '[^']+', '${category}', '서울시 성북구 `), `${id} ${category}`);
      assert.match(CATALOG, new RegExp(`\\(${4000 + (id - 300) * 10 + 1}, ${id}, '${dish}', \\d+,`), `${id} ${dish}`);
    }
  });

  test('Docker·db:reset·db:catalog·Render 부트스트랩에 연결', () => {
    const docker = read(path.join(ROOT, '..', 'Dockerfile'));
    assert.match(docker, /02-seed\.sql\nCOPY --chmod=0444 backend\/src\/db\/demo-catalog\.sql \/docker-entrypoint-initdb\.d\/03-demo-catalog\.sql/);
    assert.match(read(path.join(ROOT, 'scripts/db-reset.js')), /\['schema\.sql', 'seed\.sql', 'demo-catalog\.sql'\]/);
    assert.match(read(path.join(ROOT, 'scripts/db-catalog.js')), /demo-catalog\.sql/);
    assert.ok(loadBootstrapSql().catalog.includes('INSERT INTO restaurants'));
  });
});

// ===== 실제 PostgreSQL =====
const DB_URL = process.env.DEMO_CATALOG_TEST_DATABASE_URL;
const pg = DB_URL ? (await import('pg')).default : null;

describe('demo-catalog.sql 실제 DB 검사', { skip: !DB_URL && 'DEMO_CATALOG_TEST_DATABASE_URL 없음' }, () => {
  const schemas = [];
  const pools = [];
  let admin;

  /** 격리된 임시 스키마 + 그 스키마만 보는 풀 */
  async function isolated(tag) {
    const name = `demo_catalog_test_${tag}_${process.pid}`;
    await admin.query(`CREATE SCHEMA ${name}`);
    schemas.push(name);
    const pool = new pg.Pool({ connectionString: DB_URL, options: `-c search_path=${name}`, max: 2 });
    pools.push(pool);
    return pool;
  }
  const raw = (file) => read(path.join(DB_DIR, file));
  const scalar = async (db, sql, params) => Object.values((await db.query(sql, params)).rows[0])[0];
  // pg_sequences 는 is_called=false 를 NULL 로 보이므로 시퀀스를 직접 읽는다
  const seqNext = async (db, seq) => scalar(db, `SELECT (CASE WHEN is_called THEN last_value + 1 ELSE last_value END)::int FROM ${seq}`);
  const SEQS = ['owners_owner_id_seq', 'restaurants_restaurant_id_seq', 'menus_menu_id_seq', 'customers_customer_id_seq',
    'addresses_address_id_seq', 'riders_rider_id_seq', 'orders_order_id_seq', 'price_guarantees_guarantee_id_seq',
    'deliveries_delivery_id_seq', 'reviews_review_id_seq', 'restaurant_settlements_settlement_id_seq', 'rider_settlements_settlement_id_seq'];
  const allSeqs = async (db) => Object.fromEntries(await Promise.all(SEQS.map(async (s) => [s, await seqNext(db, s)])));
  const counts = async (db) => (await db.query(`SELECT
    (SELECT COUNT(*) FROM owners)::int o, (SELECT COUNT(*) FROM restaurants)::int r, (SELECT COUNT(*) FROM menus)::int m,
    (SELECT COUNT(*) FROM customers)::int c, (SELECT COUNT(*) FROM addresses)::int a, (SELECT COUNT(*) FROM riders)::int rd,
    (SELECT COUNT(*) FROM orders)::int ord, (SELECT COUNT(*) FROM order_items)::int oi, (SELECT COUNT(*) FROM price_guarantees)::int g,
    (SELECT COUNT(*) FROM deliveries)::int d, (SELECT COUNT(*) FROM reviews)::int v, (SELECT COUNT(*) FROM platform_listings)::int pl,
    (SELECT COUNT(*) FROM platform_menu_prices)::int pp, (SELECT COUNT(*) FROM restaurant_settlements)::int rs,
    (SELECT COUNT(*) FROM rider_settlements)::int ds`)).rows[0];

  before(async () => {
    admin = new pg.Client({ connectionString: DB_URL });
    await admin.connect();
  });
  after(async () => {
    for (const p of pools) await p.end();
    for (const s of schemas) await admin.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
    await admin.end();
  });

  let db;
  test('새 DB: schema → seed → catalog 2회 적용, 두 번째는 변화 없음', async () => {
    db = await isolated('fresh');
    await db.query(raw('schema.sql'));
    await db.query(raw('seed.sql'));
    await db.query(CATALOG);
    const c1 = await counts(db);
    const s1 = await allSeqs(db);
    await db.query(CATALOG);
    assert.deepEqual(await counts(db), c1);
    assert.deepEqual(await allSeqs(db), s1);
    assert.equal(c1.r, 12);
    // 원본 시나리오가 기대하는 다음 정산 ID 유지 (시나리오 8: 4001 / 5001)
    assert.equal(s1.restaurant_settlements_settlement_id_seq, 4001);
    assert.equal(s1.rider_settlements_settlement_id_seq, 5001);
    for (const [seq, next] of Object.entries(s1)) {
      const [, table, col] = seq.match(/^(.*)_(\w+_id)_seq$/) ?? seq.match(/^(.*)_(settlement_id)_seq$/);
      assert.ok(next > await scalar(db, `SELECT COALESCE(MAX(${col}), 0) FROM ${table}`), seq);
    }
  });

  test('음식점·메뉴·입점: 12곳, 카테고리·대표 메뉴, 메뉴 5개 이상', async () => {
    const { rows } = await db.query(`SELECT r.restaurant_id, r.category,
      array_agg(m.name ORDER BY m.menu_id) AS menus, MIN(m.menu_id) AS first_menu
      FROM restaurants r JOIN menus m USING (restaurant_id) GROUP BY r.restaurant_id ORDER BY 1`);
    assert.deepEqual(rows.map((r) => r.restaurant_id), [301, 302, ...EXPECTED.map(([id]) => id)]);
    for (const [id, category, dish] of EXPECTED) {
      const r = rows.find((x) => x.restaurant_id === id);
      assert.equal(r.category, category);
      assert.equal(r.menus[0], dish);
      assert.equal(r.first_menu, 4000 + (id - 300) * 10 + 1);
      assert.ok(r.menus.length >= 5, `${id} 메뉴 ${r.menus.length}`);
    }
    // 원본 시드 그대로
    assert.deepEqual((await db.query('SELECT menu_id, price FROM menus WHERE menu_id < 407 ORDER BY 1')).rows.map((m) => [m.menu_id, m.price]),
      [[401, 9000], [402, 5000], [403, 25000], [404, 25500], [405, 3000], [406, 2000]]);
  });

  test('주문: 음식점마다 배달완료 3건 이상, 진행 중 배달 없음, 금액·수수료·보장 판정이 앱 계산과 일치', async () => {
    const perRestaurant = (await db.query(`SELECT restaurant_id, COUNT(*)::int n,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM reviews v WHERE v.order_id = o.order_id))::int reviews
      FROM orders o WHERE order_status = '배달완료' GROUP BY 1 ORDER BY 1`)).rows;
    assert.equal(perRestaurant.length, 12);
    for (const r of perRestaurant) {
      assert.ok(r.n >= 3, `${r.restaurant_id} 완료 ${r.n}`);
      assert.ok(r.reviews >= 3 || r.restaurant_id === 301, `${r.restaurant_id} 리뷰 ${r.reviews}`);
    }
    assert.equal(await scalar(db, `SELECT COUNT(*)::int FROM deliveries WHERE delivery_status <> '배달완료'`), 0);
    assert.equal(await scalar(db, `SELECT COUNT(*)::int FROM orders WHERE order_status NOT IN ('배달완료', '거절')`), 0);
    assert.equal(await scalar(db, 'SELECT COUNT(*)::int FROM delivery_locations'), 0);

    const orders = (await db.query(`SELECT o.*, row_to_json(g) AS g FROM orders o JOIN price_guarantees g USING (order_id)
      WHERE o.idempotency_key LIKE 'demo-catalog-%' ORDER BY o.order_id`)).rows;
    assert.ok(orders.length >= 40);
    for (const o of orders) {
      const items = (await db.query(`SELECT i.menu_id, i.quantity, i.unit_price, m.name, m.price FROM order_items i JOIN menus m USING (menu_id)
        WHERE order_id = $1`, [o.order_id])).rows;
      const listings = (await db.query(`SELECT pl.platform_id, p.platform_name, pl.delivery_tip FROM platform_listings pl
        JOIN other_platforms p USING (platform_id) WHERE restaurant_id = $1 ORDER BY 1`, [o.restaurant_id])).rows;
      const prices = (await db.query(`SELECT menu_id, platform_id, price FROM platform_menu_prices WHERE menu_id = ANY ($1)`,
        [items.map((i) => i.menu_id)])).rows;
      const tip = await scalar(db, 'SELECT delivery_tip FROM restaurants WHERE restaurant_id = $1', [o.restaurant_id]);
      const cmp = computeComparison({
        items: items.map((i) => ({ menu_id: i.menu_id, quantity: i.quantity })),
        menus: new Map(items.map((i) => [i.menu_id, { name: i.name, price: i.price }])),
        ourDeliveryTip: tip, listings, otherPrices: new Map(prices.map((p) => [`${p.menu_id}:${p.platform_id}`, p.price])),
      });
      const label = `주문 ${o.order_id}`;
      assert.ok(items.every((i) => i.unit_price === i.price), label);
      assert.equal(o.menu_amount, cmp.ours.menu_amount, label);
      assert.equal(o.delivery_tip, tip, label);
      assert.equal(o.final_amount, cmp.final_amount, label);
      assert.equal(o.commission_amount, commissionAmount(o.menu_amount, 10), label);
      assert.equal(o.g.our_amount, cmp.our_amount, label);
      assert.equal(o.g.guarantee_amount, cmp.guarantee_amount, label);
      assert.equal(o.g.is_guaranteed, cmp.is_guaranteed, label);
      assert.equal(o.g.no_guarantee_reason, cmp.no_guarantee_reason, label);
      assert.equal(o.g.compared_platform_id, cmp.compared_platform_id, label);
      assert.equal(o.g.other_lowest_amount, cmp.other_lowest_amount, label);
      assert.equal(o.g.price_diff_rate === null ? null : Number(o.g.price_diff_rate).toFixed(2), cmp.price_diff_rate, label);
    }
    const reasons = new Set(orders.map((o) => (o.g.is_guaranteed ? '보장' : o.g.no_guarantee_reason)));
    assert.deepEqual([...reasons].sort(), ['가격차이율10% 초과', '당사최저가', '보장', '비교가능플랫폼없음'].sort());
  });

  test('정산: 금액 = 연결된 거래 합계, 원본 시나리오 8·9 전제 유지', async () => {
    const bad = await scalar(db, `SELECT COUNT(*)::int FROM restaurant_settlements s
      LEFT JOIN LATERAL (SELECT SUM(menu_amount - commission_amount)::int AS amount, SUM(commission_amount)::int AS commission
        FROM orders o WHERE o.restaurant_settlement_id = s.settlement_id) t ON TRUE
      WHERE s.settlement_amount IS DISTINCT FROM t.amount OR s.commission_total IS DISTINCT FROM t.commission`);
    assert.equal(bad, 0);
    assert.equal(await scalar(db, `SELECT COUNT(*)::int FROM rider_settlements s WHERE s.settlement_amount IS DISTINCT FROM
      (SELECT SUM(delivery_fee)::int FROM deliveries d WHERE d.rider_settlement_id = s.settlement_id)`), 0);
    // 정산된 거래는 정산 기간 안에 완료된 것만
    assert.equal(await scalar(db, `SELECT COUNT(*)::int FROM orders o JOIN deliveries d USING (order_id) JOIN restaurant_settlements s
      ON s.settlement_id = o.restaurant_settlement_id WHERE d.completed_at < s.period_start OR d.completed_at >= s.period_end + 1`), 0);
    // 시나리오 8: 10월 미정산은 주문 1001 / 배달 3001 뿐
    assert.deepEqual((await db.query(`SELECT o.order_id FROM orders o JOIN deliveries d USING (order_id) WHERE o.restaurant_id = 301
      AND o.order_status = '배달완료' AND o.restaurant_settlement_id IS NULL AND d.completed_at >= '2026-10-01' AND d.completed_at < '2026-11-01'`)).rows,
    [{ order_id: 1001 }]);
    assert.deepEqual((await db.query(`SELECT delivery_id FROM deliveries WHERE rider_id = 501 AND rider_settlement_id IS NULL
      AND completed_at >= '2026-10-01' AND completed_at < '2026-11-01'`)).rows, [{ delivery_id: 3001 }]);
    // 시나리오 9: 점주 202(음식점 302) 정산 0건, 원본 주문 1001 미정산 그대로
    assert.equal(await scalar(db, 'SELECT COUNT(*)::int FROM restaurant_settlements WHERE restaurant_id = 302'), 0);
    assert.equal(await scalar(db, 'SELECT restaurant_settlement_id FROM orders WHERE order_id = 1001'), null);
    assert.ok(await scalar(db, `SELECT COUNT(*)::int FROM restaurant_settlements WHERE payout_status = '지급대기'`) > 0);
    assert.ok(await scalar(db, `SELECT COUNT(*)::int FROM restaurant_settlements WHERE payout_status = '지급완료'`) > 0);
  });

  test('기존 DB 충돌: 겹치는 ID 는 건너뛰고 기존 행은 그대로, 시퀀스는 내려가지 않음', async () => {
    const c = await isolated('collide');
    await c.query(raw('schema.sql'));
    await c.query(raw('seed.sql'));
    // 사용자가 이미 만든 데이터라고 가정: 고객 151, 음식점 320(다른 점주·상호), 주문 1101, 메뉴 4111 위치 선점 등
    await c.query(`BEGIN;
      INSERT INTO customers (customer_id, name, password_hash, phone, email) OVERRIDING SYSTEM VALUE
        VALUES (151, '기존고객', 'x', '010-0000-0000', 'existing151@example.com');
      INSERT INTO addresses (address_id, customer_id, address, address_detail, recipient_phone) OVERRIDING SYSTEM VALUE
        VALUES (651, 151, '서울시 성북구 기존로 1', '1호', '010-0000-0000');
      INSERT INTO restaurants (restaurant_id, owner_id, name, category, address, delivery_tip) OVERRIDING SYSTEM VALUE
        VALUES (320, 201, '기존가게', '분식', '서울시 성북구 기존로 2', 1000);
      INSERT INTO orders (order_id, customer_id, restaurant_id, address_id, ordered_at, payment_method, menu_amount, delivery_tip,
        final_amount, commission_rate, commission_amount, delivery_address, delivery_address_detail, recipient_phone, idempotency_key)
        OVERRIDING SYSTEM VALUE VALUES (1101, 101, 301, 601, '2026-12-01 12:00', '카드', 5000, 3000, 8000, 10, 500,
        '서울시 성북구 예시로 1', '101호', '010-1111-0101', 'user-own');
      INSERT INTO order_items VALUES (1101, 402, 1, 5000);
      INSERT INTO price_guarantees (guarantee_id, order_id, our_amount, no_guarantee_reason) OVERRIDING SYSTEM VALUE
        VALUES (2150, 1101, 8000, '비교가능플랫폼없음');
      COMMIT;`);
    await c.query(`SELECT setval('orders_order_id_seq', 5000, false)`);
    await c.query(CATALOG);
    // 기존 행 그대로
    assert.equal(await scalar(c, 'SELECT email FROM customers WHERE customer_id = 151'), 'existing151@example.com');
    assert.equal(await scalar(c, 'SELECT address FROM addresses WHERE address_id = 651'), '서울시 성북구 기존로 1');
    assert.equal(await scalar(c, 'SELECT name FROM restaurants WHERE restaurant_id = 320'), '기존가게');
    assert.equal(await scalar(c, 'SELECT idempotency_key FROM orders WHERE order_id = 1101'), 'user-own');
    assert.equal(await scalar(c, 'SELECT COUNT(*)::int FROM order_items WHERE order_id = 1101'), 1);
    // 기존 음식점 320 에 카탈로그 메뉴·입점·주문이 붙지 않음, 고객 151 주문도 건너뜀
    assert.equal(await scalar(c, 'SELECT COUNT(*)::int FROM menus WHERE restaurant_id = 320'), 0);
    assert.equal(await scalar(c, 'SELECT COUNT(*)::int FROM platform_listings WHERE restaurant_id = 320'), 0);
    assert.equal(await scalar(c, `SELECT COUNT(*)::int FROM orders WHERE idempotency_key LIKE 'demo-catalog-%' AND (restaurant_id = 320 OR customer_id = 151)`), 0);
    // 보장 ID 2150 을 선점당한 카탈로그 주문(1150 이 있다면)은 통째로 건너뛰고, 나머지는 정상
    assert.equal(await scalar(c, `SELECT COUNT(*)::int FROM orders o WHERE o.idempotency_key LIKE 'demo-catalog-%'
      AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id) AND o.order_status = '배달완료'`), 0);
    assert.ok(await scalar(c, `SELECT COUNT(*)::int FROM orders WHERE idempotency_key LIKE 'demo-catalog-%'`) >= 35);
    assert.equal(await scalar(c, 'SELECT COUNT(*)::int FROM restaurants'), 12 - 1 + 1);
    assert.equal(await seqNext(c, 'orders_order_id_seq'), 5000);
    // 재실행해도 동일
    const before2 = await counts(c);
    await c.query(CATALOG);
    assert.deepEqual(await counts(c), before2);
  });

  test('Render 부트스트랩: 빈 스키마 → schema+seed+catalog, 재시작 → 그대로', async () => {
    const b = await isolated('boot');
    assert.equal(await bootstrapDatabase(b, { log: () => {} }), 'initialized');
    const c1 = await counts(b);
    assert.equal(c1.r, 12);
    assert.equal(await bootstrapDatabase(b, { log: () => {} }), 'existing');
    assert.deepEqual(await counts(b), c1);
  });

  test('Render 부트스트랩: 카탈로그 없는 기존 DB → 한 번만 추가', async () => {
    const b = await isolated('topup');
    await b.query(raw('schema.sql'));
    await b.query(raw('seed.sql'));
    const msgs = [];
    assert.equal(await bootstrapDatabase(b, { log: (m) => msgs.push(m) }), 'existing');
    assert.ok(msgs.some((m) => /확장 카탈로그 추가 완료/.test(m)), msgs.join('\n'));
    assert.equal(await scalar(b, 'SELECT COUNT(*)::int FROM restaurants'), 12);
  });
});
