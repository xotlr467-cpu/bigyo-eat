import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judgePriceGuarantee } from '../services/priceGuaranteeService.js';

// 총액만 정해 판정 규칙을 시험한다.
function judgeTotals(ownTotal, ...otherTotals) {
  return judgePriceGuarantee({
    items: [{ menuId: 1, quantity: 1, price: ownTotal }],
    deliveryTip: 0,
    platforms: otherTotals.map((total, index) => ({
      platformId: index + 1,
      deliveryTip: 0,
      menuPrices: new Map([[1, total]]),
    })),
  });
}

function pick({ differenceRate, guaranteeAmount, isGuaranteed, noGuaranteeReason, finalAmount }) {
  return [differenceRate, guaranteeAmount, isGuaranteed, noGuaranteeReason, finalAmount];
}

// 업무분석서 F01~F03 예시
const sample = () => ({
  items: [
    { menuId: 401, quantity: 2, price: 9000 },
    { menuId: 402, quantity: 1, price: 5000 },
  ],
  deliveryTip: 3000,
  platforms: [
    { platformId: 1, deliveryTip: 2000, menuPrices: new Map([[401, 8500], [402, 5500]]) },
    { platformId: 2, deliveryTip: 1500, menuPrices: new Map([[401, 9000], [402, 5500]]) },
  ],
});

test('문서 예시: 26,000원과 24,500원이면 1,500원 할인', () => {
  assert.deepEqual(judgePriceGuarantee(sample()), {
    menuAmount: 23000,
    deliveryTip: 3000,
    ownTotal: 26000,
    comparisons: [
      { platformId: 1, menuAmount: 22500, deliveryTip: 2000, total: 24500 },
      { platformId: 2, menuAmount: 23500, deliveryTip: 1500, total: 25000 },
    ],
    comparedPlatformId: 1,
    lowestTotal: 24500,
    differenceRate: 6.12,
    guaranteeAmount: 1500,
    isGuaranteed: true,
    noGuaranteeReason: null,
    finalAmount: 24500,
  });
});

test('딱 10%면 할인: 27,500원과 25,000원', () => {
  assert.deepEqual(pick(judgeTotals(27500, 25000)), [10, 2500, true, null, 25000]);
});

test('10%를 1원이라도 넘으면 할인 없음: 27,501원과 25,000원', () => {
  assert.deepEqual(pick(judgeTotals(27501, 25000)), [10, 0, false, '가격차이율10% 초과', 27501]);
});

test('10% 초과면 할인 없음: 28,000원과 24,500원', () => {
  assert.deepEqual(pick(judgeTotals(28000, 24500)), [14.29, 0, false, '가격차이율10% 초과', 28000]);
});

test('본 플랫폼이 더 싸면 할인 없음: 24,000원과 24,500원', () => {
  assert.deepEqual(pick(judgeTotals(24000, 24500)), [-2.04, 0, false, '당사최저가', 24000]);
});

test('가격이 같으면 할인 없음', () => {
  assert.deepEqual(pick(judgeTotals(24500, 24500)), [0, 0, false, '당사최저가', 24500]);
});

test('비교할 플랫폼이 없으면 비교 값은 null', () => {
  const result = judgeTotals(26000);
  assert.deepEqual(pick(result), [null, 0, false, '비교가능플랫폼없음', 26000]);
  assert.equal(result.comparedPlatformId, null);
  assert.equal(result.lowestTotal, null);
});

test('메뉴 가격이나 배달팁이 빠진 플랫폼은 비교하지 않음', () => {
  const order = sample();
  order.platforms[0].menuPrices.delete(402);
  order.platforms[1].deliveryTip = null;
  assert.equal(judgePriceGuarantee(order).noGuaranteeReason, '비교가능플랫폼없음');
});

test('배달팁 0원은 빠진 값이 아니므로 비교함', () => {
  const order = sample();
  order.platforms[1].deliveryTip = 0;
  assert.equal(judgePriceGuarantee(order).lowestTotal, 23500);
});

test('총액이 0원인 플랫폼은 비교하지 않음', () => {
  assert.equal(judgeTotals(26000, 0).noGuaranteeReason, '비교가능플랫폼없음');
  assert.equal(judgeTotals(26000, 0, 24500).lowestTotal, 24500);
});

test('최저 총액이 같으면 플랫폼ID가 작은 쪽을 기록', () => {
  const order = sample();
  order.platforms[1].deliveryTip = 1000;
  order.platforms.reverse();
  assert.equal(judgePriceGuarantee(order).comparedPlatformId, 1);
});

test('차이율은 -0이 아니라 0이고, 음수도 절댓값 기준으로 반올림', () => {
  assert.equal(judgeTotals(24999, 25000).differenceRate, 0);
  assert.equal(judgeTotals(19591, 20000).differenceRate, -2.05);
});

function change(fn) {
  const order = sample();
  fn(order);
  return () => judgePriceGuarantee(order);
}

test('고객이 보낸 값이 잘못되면 400', () => {
  const bad = { name: 'TypeError', status: 400 };
  assert.throws(change((o) => { o.items = []; }), bad);
  assert.throws(change((o) => { o.items = [null]; }), bad);
  assert.throws(change((o) => { o.items[0].menuId = '401'; }), bad);
  assert.throws(change((o) => { delete o.items[0].menuId; }), bad);
  assert.throws(change((o) => { o.items[1].menuId = 401; }), bad);
  assert.throws(change((o) => { o.items[0].quantity = 0; }), bad);
  assert.throws(change((o) => { o.items[0].quantity = '2'; }), bad);
});

test('서버 데이터가 잘못되면 400이 아닌 오류', () => {
  const broken = (fn, message) =>
    assert.throws(change(fn), (err) => {
      assert.ok(err instanceof TypeError);
      assert.equal(err.status, undefined);
      assert.match(err.message, message);
      return true;
    });
  broken((o) => { o.items[0].price = -1; }, /메뉴 가격/);
  broken((o) => { o.deliveryTip = 0.5; }, /배달팁/);
  broken((o) => { delete o.platforms; }, /타 플랫폼 목록/);
  broken((o) => { o.platforms[0].platformId = '1'; }, /플랫폼ID/);
  broken((o) => { o.platforms[0].menuPrices = { 401: 8500 }; }, /Map/);
  broken((o) => { o.platforms[0].menuPrices = new Map([['401', 8500]]); }, /Map/);
  broken((o) => { o.platforms[0].menuPrices.set(401, -1); }, /타사 메뉴 가격/);
});
