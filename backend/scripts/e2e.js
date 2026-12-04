// SPEC §11 시연·검증 시나리오를 실제 API + PostgreSQL 로 실행한다.
// 사전 조건: npm run db:reset 직후의 DB, API 서버 실행 중.
// 사용: API_URL=http://localhost:4000/api ADMIN_USERNAME=admin ADMIN_PASSWORD=admin1234 npm run e2e
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const API = process.env.API_URL || 'http://localhost:4000/api';
const ADMIN = { username: process.env.ADMIN_USERNAME || 'admin', password: process.env.ADMIN_PASSWORD || 'admin1234' };
const PW = 'password123';

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✔ ${name}`);
  } catch (e) {
    console.error(`  ✖ ${name}`);
    throw e;
  }
}

async function call(token, method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function login(role, creds) {
  const r = await call(null, 'POST', `/auth/${role}/login`, { password: PW, ...creds });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
}

const key = () => crypto.randomUUID();
const cart301 = [{ menu_id: 401, quantity: 2 }, { menu_id: 402, quantity: 1 }];

async function placeOrder(token, restaurantId, items, addressId = 601, idem = key()) {
  const pv = await call(token, 'POST', '/price-compare', { restaurant_id: restaurantId, items });
  assert.equal(pv.status, 200, JSON.stringify(pv.body));
  const r = await call(token, 'POST', '/orders', {
    restaurant_id: restaurantId, items, address_id: addressId, payment_method: '카드',
    request_note: '문 앞에 놓아주세요', expected_final_amount: pv.body.final_amount, idempotency_key: idem,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.order;
}

console.log(`bigyo-eat E2E against ${API}`);
const health = await call(null, 'GET', '/health');
assert.equal(health.status, 200);

const cust = await login('customer', { email: 'customer@bigyo.eat' });
const cust2 = await login('customer', { email: 'customer2@bigyo.eat' });
const owner = await login('owner', { business_registration_number: '123-45-67890' });
const owner2 = await login('owner', { business_registration_number: '234-56-78901' });
const rider = await login('rider', { phone: '010-5555-0501' });
const rider2 = await login('rider', { phone: '010-5555-0502' });
const adminRes = await call(null, 'POST', '/auth/admin/login', ADMIN);
assert.equal(adminRes.status, 200);
const admin = adminRes.body.token;

console.log('[가격 비교]');
await step('#1 제육덮밥2+만두1: A 6.12% 보장 1,500 → 24,500', async () => {
  const { body } = await call(cust, 'POST', '/price-compare', { restaurant_id: 301, items: cart301 });
  assert.equal(body.our_amount, 26000);
  assert.deepEqual(body.platforms.map((p) => [p.platform_name, p.total]), [['플랫폼 A', 24500], ['플랫폼 B', 25000]]);
  assert.equal(body.compared_platform_id, 1);
  assert.equal(body.price_diff_rate, '6.12');
  assert.equal(body.guarantee_amount, 1500);
  assert.equal(body.final_amount, 24500);
});
await step('#2 10% 경계 27,500 vs 25,000 → 적용, 할인 2,500', async () => {
  const { body } = await call(cust, 'POST', '/price-compare', { restaurant_id: 302, items: [{ menu_id: 403, quantity: 1 }] });
  assert.equal(body.price_diff_rate, '10.00');
  assert.equal(body.is_guaranteed, true);
  assert.equal(body.guarantee_amount, 2500);
  assert.equal(body.final_amount, 25000);
});
await step('#3 28,000 vs 24,500 → 14.29% 제외', async () => {
  const { body } = await call(cust, 'POST', '/price-compare', { restaurant_id: 302, items: [{ menu_id: 404, quantity: 1 }] });
  assert.equal(body.price_diff_rate, '14.29');
  assert.equal(body.no_guarantee_reason, '가격차이율10% 초과');
  assert.equal(body.final_amount, 28000);
});
await step('#4 당사 최저 → 당사최저가', async () => {
  const { body } = await call(cust, 'POST', '/price-compare', { restaurant_id: 302, items: [{ menu_id: 405, quantity: 1 }] });
  assert.equal(body.no_guarantee_reason, '당사최저가');
  assert.equal(body.guarantee_amount, 0);
});
await step('#5 가격 없는 메뉴 → 비교가능플랫폼없음, 3개 컬럼 NULL', async () => {
  const { body } = await call(cust, 'POST', '/price-compare', { restaurant_id: 302, items: [{ menu_id: 405, quantity: 1 }, { menu_id: 406, quantity: 2 }] });
  assert.equal(body.no_guarantee_reason, '비교가능플랫폼없음');
  assert.equal(body.compared_platform_id, null);
  assert.equal(body.other_lowest_amount, null);
  assert.equal(body.price_diff_rate, null);
});
await step('다른 음식점 메뉴 혼합·잘못된 수량 → 400', async () => {
  assert.equal((await call(cust, 'POST', '/price-compare', { restaurant_id: 301, items: [{ menu_id: 401, quantity: 1 }, { menu_id: 403, quantity: 1 }] })).status, 400);
  assert.equal((await call(cust, 'POST', '/price-compare', { restaurant_id: 301, items: [{ menu_id: 401, quantity: 0 }] })).status, 400);
  assert.equal((await call(cust, 'POST', '/price-compare', { restaurant_id: 301, items: [{ menu_id: 401, quantity: 1.5 }] })).status, 400);
});

console.log('[주문·결제]');
let order1;
await step('#10 결제 버튼 연타(같은 키 5회 동시) → 주문 1건', async () => {
  const idem = key();
  const body = { restaurant_id: 301, items: cart301, address_id: 601, payment_method: '카드', expected_final_amount: 24500, idempotency_key: idem };
  const results = await Promise.all(Array.from({ length: 5 }, () => call(cust, 'POST', '/orders', body)));
  const ids = new Set(results.map((r) => r.body.order.order_id));
  assert.equal(ids.size, 1);
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  order1 = results.find((r) => r.status === 201).body.order;
  assert.equal(order1.final_amount, 24500);
  assert.equal(order1.commission_amount, 2300);
  assert.equal(order1.guarantee.guarantee_amount, 1500);
  assert.equal(order1.order_status, '결제완료');
});
await step('가격 재검증: 클라이언트 금액 불일치 → 409 PRICE_CHANGED + 새 금액', async () => {
  const r = await call(cust, 'POST', '/orders', { restaurant_id: 301, items: cart301, address_id: 601, payment_method: '카드', expected_final_amount: 26000, idempotency_key: key() });
  assert.equal(r.status, 409);
  assert.equal(r.body.error.code, 'PRICE_CHANGED');
  assert.equal(r.body.error.details.preview.final_amount, 24500);
});
await step('타인 배송지로 주문 → 403', async () => {
  const r = await call(cust, 'POST', '/orders', { restaurant_id: 301, items: cart301, address_id: 602, payment_method: '카드', expected_final_amount: 24500, idempotency_key: key() });
  assert.equal(r.status, 403);
});
await step('보장 0원 주문도 보장내역 1건 저장 (비교가능플랫폼없음)', async () => {
  const o = await placeOrder(cust, 302, [{ menu_id: 406, quantity: 1 }]);
  assert.equal(o.guarantee.no_guarantee_reason, '비교가능플랫폼없음');
  assert.equal(o.guarantee.guarantee_amount, 0);
});

console.log('[점주 접수·거절]');
await step('#7 점주 거절 → 거절+결제취소, 배달 미생성, 리뷰 불가', async () => {
  const o = await placeOrder(cust, 301, [{ menu_id: 402, quantity: 3 }]);
  assert.equal((await call(owner, 'POST', `/owner/orders/${o.order_id}/reject`, {})).status, 400);
  const r = await call(owner, 'POST', `/owner/orders/${o.order_id}/reject`, { reject_reason: '재료 소진' });
  assert.equal(r.status, 200);
  assert.equal(r.body.order_status, '거절');
  assert.equal(r.body.payment_status, '결제취소');
  assert.equal(r.body.delivery_id, null);
  assert.equal((await call(owner, 'POST', `/owner/orders/${o.order_id}/accept`)).status, 409);
  assert.equal((await call(cust, 'POST', `/orders/${o.order_id}/review`, { rating: 5 })).status, 409);
});
await step('다른 점주는 주문 처리 불가 → 403, 잘못된 전이 → 409', async () => {
  assert.equal((await call(owner2, 'POST', `/owner/orders/${order1.order_id}/accept`)).status, 403);
  assert.equal((await call(owner, 'POST', `/owner/orders/${order1.order_id}/cooked`)).status, 409);
});

console.log('[배차·배달·GPS]');
let delivery;
let mine; // 수락에 성공한 라이더
let other; // 실패한 라이더
await step('접수 → 조리완료 시 배달 1건 생성(배차대기, 배달료 3,000)', async () => {
  assert.equal((await call(owner, 'POST', `/owner/orders/${order1.order_id}/accept`)).body.order_status, '조리중');
  const r = await call(owner, 'POST', `/owner/orders/${order1.order_id}/cooked`);
  assert.equal(r.body.order_status, '조리완료');
  assert.equal(r.body.delivery_status, '배차대기');
  delivery = r.body.delivery_id;
});
await step('배차 대기 목록은 고객 연락처·상세주소를 노출하지 않음', async () => {
  const { body } = await call(rider2, 'GET', '/rider/deliveries/available');
  const d = body.find((x) => x.delivery_id === delivery);
  assert.ok(d);
  assert.equal(d.delivery_fee, 3000);
  for (const k of ['recipient_phone', 'delivery_address_detail', 'delivery_address', 'request_note']) assert.equal(d[k], undefined, k);
  assert.equal(d.delivery_area, '서울시 성북구');
});
await step('배차 전 위치 조회 → 409', async () => {
  assert.equal((await call(cust, 'GET', `/orders/${order1.order_id}/delivery/location`)).status, 409);
});
await step('두 라이더 동시 수락 → 한 명만 성공', async () => {
  const [a, b] = await Promise.all([
    call(rider, 'POST', `/rider/deliveries/${delivery}/accept`),
    call(rider2, 'POST', `/rider/deliveries/${delivery}/accept`),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  [mine, other] = a.status === 200 ? [rider, rider2] : [rider2, rider];
  const won = a.status === 200 ? a : b;
  assert.equal(won.body.recipient_phone, '010-1111-0101'); // 담당 라이더에게만 노출
});
await step('비담당 라이더 GPS·픽업 → 403, 좌표 범위 밖 → 400', async () => {
  assert.equal((await call(other, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.5, longitude: 127 })).status, 403);
  assert.equal((await call(other, 'POST', `/rider/deliveries/${delivery}/pickup`)).status, 403);
  assert.equal((await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 91, longitude: 127 })).status, 400);
  assert.equal((await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.5, longitude: -181 })).status, 400);
});
await step('담당 라이더 GPS upsert (배달당 1행) → 고객 지도 조회', async () => {
  const a = await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.5826, longitude: 127.0106 });
  assert.equal(a.status, 200);
  const b = await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.5830, longitude: 127.0110 });
  assert.equal(b.body.latitude, 37.583);
  const loc = await call(cust, 'GET', `/orders/${order1.order_id}/delivery/location`);
  assert.equal(loc.status, 200);
  assert.equal(loc.body.location.latitude, 37.583);
  assert.ok(loc.body.location.updated_at);
});
await step('#11 다른 고객 위치 조회 → 403', async () => {
  assert.equal((await call(cust2, 'GET', `/orders/${order1.order_id}/delivery/location`)).status, 403);
  assert.equal((await call(cust2, 'GET', `/orders/${order1.order_id}`)).status, 403);
});
await step('픽업(배달중) → 전달(배달완료) 주문 상태 연동', async () => {
  assert.equal((await call(mine, 'POST', `/rider/deliveries/${delivery}/complete`)).status, 409);
  const p = await call(mine, 'POST', `/rider/deliveries/${delivery}/pickup`);
  assert.equal(p.body.delivery_status, '배달중');
  assert.equal(p.body.order_status, '배달중');
  assert.equal((await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.59, longitude: 127.02 })).status, 200);
  const c = await call(mine, 'POST', `/rider/deliveries/${delivery}/complete`);
  assert.equal(c.body.delivery_status, '배달완료');
  assert.equal(c.body.order_status, '배달완료');
  assert.ok(c.body.completed_at);
});
await step('#11 배달완료 후 GPS 전송 → 409, 위치 조회 → 409', async () => {
  assert.equal((await call(mine, 'PUT', `/rider/deliveries/${delivery}/location`, { latitude: 37.6, longitude: 127.03 })).status, 409);
  assert.equal((await call(cust, 'GET', `/orders/${order1.order_id}/delivery/location`)).status, 409);
});

console.log('[리뷰]');
await step('배달완료 본인 주문 리뷰 1건, 중복 409, 평점 범위 400, 타인 403', async () => {
  assert.equal((await call(cust, 'POST', `/orders/${order1.order_id}/review`, { rating: 6 })).status, 400);
  assert.equal((await call(cust2, 'POST', `/orders/${order1.order_id}/review`, { rating: 4 })).status, 403);
  assert.equal((await call(cust, 'POST', `/orders/${order1.order_id}/review`, { rating: 5, content: '빨라요' })).status, 201);
  assert.equal((await call(cust, 'POST', `/orders/${order1.order_id}/review`, { rating: 4 })).status, 409);
  const reviews = await call(null, 'GET', '/restaurants/301/reviews');
  assert.ok(reviews.body.some((v) => v.order_id === order1.order_id && v.rating === 5));
});

console.log('[스냅샷]');
await step('#6 주문 후 메뉴 가격·배송지 수정 → 과거 주문 그대로', async () => {
  assert.equal((await call(owner, 'PATCH', '/owner/restaurants/301/menus/401', { price: 9500 })).status, 200);
  assert.equal((await call(cust, 'PATCH', '/me/addresses/601', { address: '서울시 종로구 변경로 9', address_detail: '202호', recipient_phone: '010-9999-0000' })).status, 200);
  const o = (await call(cust, 'GET', `/orders/${order1.order_id}`)).body;
  assert.equal(o.items.find((i) => i.menu_id === 401).unit_price, 9000);
  assert.equal(o.delivery_address, '서울시 성북구 예시로 1');
  assert.equal(o.recipient_phone, '010-1111-0101');
  assert.equal(o.guarantee.our_amount, 26000);
  assert.equal(o.final_amount, 24500);
  const pv = (await call(cust, 'POST', '/price-compare', { restaurant_id: 301, items: cart301 })).body;
  assert.equal(pv.our_amount, 27000); // 새 가격은 새 비교에만 반영
  // 원래대로 되돌림 (재실행 대비)
  await call(owner, 'PATCH', '/owner/restaurants/301/menus/401', { price: 9000 });
  await call(cust, 'PATCH', '/me/addresses/601', { address: '서울시 성북구 예시로 1', address_detail: '101호', recipient_phone: '010-1111-0101' });
});
await step('주문에 쓰인 배송지·메뉴 삭제 → 409', async () => {
  assert.equal((await call(cust, 'DELETE', '/me/addresses/601')).status, 409);
  assert.equal((await call(owner, 'DELETE', '/owner/restaurants/301/menus/401')).status, 409);
  assert.equal((await call(owner2, 'PATCH', '/owner/restaurants/301/menus/401', { price: 1 })).status, 403);
});

console.log('[관리자 가격 데이터]');
await step('입점하지 않은 플랫폼에 메뉴가격 등록 → 409', async () => {
  const p = await call(admin, 'POST', '/admin/platforms', { platform_name: `플랫폼 C-${Date.now() % 100000}` });
  assert.equal(p.status, 201);
  const r = await call(admin, 'PUT', '/admin/menu-prices', { menu_id: 401, platform_id: p.body.platform_id, price: 8000 });
  assert.equal(r.status, 409);
  assert.equal((await call(admin, 'DELETE', `/admin/platforms/${p.body.platform_id}`)).status, 204);
  assert.equal((await call(cust, 'GET', '/admin/platforms')).status, 403);
});

console.log('[정산]');
await step('#8 주문 1001 기준 10월 정산: 음식점 20,700 (수수료 2,300) / 라이더 3,000 / 잔여 800', async () => {
  const rs = await call(admin, 'POST', '/admin/settlements/restaurant', { restaurant_id: 301, period_start: '2026-10-01', period_end: '2026-10-31' });
  assert.equal(rs.status, 201, JSON.stringify(rs.body));
  assert.equal(rs.body.settlement_amount, 20700);
  assert.equal(rs.body.commission_total, 2300);
  assert.deepEqual(rs.body.transactions.map((t) => t.order_id), [1001]);
  const ds = await call(admin, 'POST', '/admin/settlements/rider', { rider_id: 501, period_start: '2026-10-01', period_end: '2026-10-31' });
  assert.equal(ds.status, 201);
  assert.equal(ds.body.settlement_amount, 3000);
  const rem = (await call(admin, 'GET', '/admin/remainders')).body.orders.find((o) => o.order_id === 1001);
  assert.equal(rem.platform_remainder, 800);
});
await step('#9 같은 기간 재실행 → 대상 0건, 정산 미생성 (동시 2회도 1건만)', async () => {
  const again = await call(admin, 'POST', '/admin/settlements/restaurant', { restaurant_id: 301, period_start: '2026-10-01', period_end: '2026-10-31' });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'NO_SETTLEMENT_TARGETS');
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const body = { restaurant_id: 301, period_start: '2026-11-01', period_end: today < '2026-12-31' ? '2026-12-31' : today };
  const [a, b] = await Promise.all([
    call(admin, 'POST', '/admin/settlements/restaurant', body),
    call(admin, 'POST', '/admin/settlements/restaurant', body),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
});
await step('지급대기 → 지급완료, 재처리 409, 점주·라이더 본인 정산 조회', async () => {
  const list = (await call(admin, 'GET', '/admin/settlements')).body;
  const s = list.restaurant.find((x) => x.settlement_id === 4001);
  assert.equal(s.payout_status, '지급대기');
  assert.equal((await call(admin, 'PATCH', '/admin/settlements/restaurant/4001/paid')).body.payout_status, '지급완료');
  assert.equal((await call(admin, 'PATCH', '/admin/settlements/restaurant/4001/paid')).status, 409);
  const os = (await call(owner, 'GET', '/owner/settlements')).body;
  assert.ok(os.settlements.some((x) => x.settlement_id === 4001));
  assert.equal((await call(owner2, 'GET', '/owner/settlements')).body.settlements.length, 0);
  const rs = (await call(rider, 'GET', '/rider/settlements')).body;
  assert.equal(rs.settlements[0].settlement_amount, 3000);
});

console.log('[인증]');
await step('토큰 없음 401, 역할 불일치 403, bcrypt 72바이트 초과 비밀번호 거부', async () => {
  assert.equal((await call(null, 'GET', '/orders')).status, 401);
  assert.equal((await call(rider, 'GET', '/orders')).status, 403);
  const long = await call(null, 'POST', '/auth/customer/signup', { name: '긴비번', email: `long${Date.now()}@x.com`, phone: '010-1234-5678', password: `${'가'.repeat(24)}A` });
  assert.equal(long.status, 400);
  const dup = await call(null, 'POST', '/auth/customer/signup', { name: '중복', email: 'customer@bigyo.eat', phone: '010-1234-5678', password: 'password123' });
  assert.equal(dup.status, 409);
});

console.log(`\nE2E 완료: ${passed}개 단계 통과`);
