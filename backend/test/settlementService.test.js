import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateCommission,
  settleRestaurants,
  settleRiders,
  splitPayment,
} from '../services/settlementService.js';

const START = '2026-10-01';
const END = '2026-10-31';

// 업무분석서 F04~F06 예시
const order = (changes) => ({
  orderId: 1001,
  restaurantId: 301,
  status: '배달완료',
  paymentStatus: '결제완료',
  completedAt: new Date(2026, 9, 13, 12, 35),
  settlementId: null,
  menuAmount: 23000,
  commissionAmount: 2300,
  ...changes,
});

const delivery = (changes) => ({
  deliveryId: 3001,
  riderId: 501,
  status: '배달완료',
  completedAt: new Date(2026, 9, 13, 12, 35),
  settlementId: null,
  deliveryFee: 3000,
  ...changes,
});

const payment = (changes) => ({
  menuAmount: 23000,
  deliveryTip: 3000,
  guaranteeAmount: 1500,
  finalAmount: 24500,
  commissionAmount: 2300,
  deliveryFee: 3000,
  ...changes,
});

const serverError = (message) => (err) => {
  assert.ok(err instanceof TypeError);
  assert.equal(err.status, undefined);
  assert.match(err.message, message);
  return true;
};

test('수수료: 23,000원의 10%는 2,300원', () => {
  assert.equal(calculateCommission(23000, 10), 2300);
  assert.equal(calculateCommission(0, 10), 0);
  assert.equal(calculateCommission(23000, 0), 0);
  assert.equal(calculateCommission(23000, 100), 23000);
});

test('수수료: 1원 미만은 버림', () => {
  assert.equal(calculateCommission(9999, 10), 999);
});

test('수수료: 소수 수수료율도 오차 없이 계산', () => {
  assert.equal(calculateCommission(10000, 0.29), 29);
  assert.equal(calculateCommission(10000, 8.2), 820);
});

test('수수료: 잘못된 값은 거부', () => {
  for (const rate of [-1, 100.01, 1.234, NaN, Infinity, '10.00', null, undefined]) {
    assert.throws(() => calculateCommission(23000, rate), serverError(/수수료율/));
  }
  assert.throws(() => calculateCommission(-1, 10), serverError(/메뉴금액/));
  assert.throws(() => calculateCommission(0.5, 10), serverError(/메뉴금액/));
});

test('문서 예시: 음식점 정산 20,700원', () => {
  assert.deepEqual(settleRestaurants([order()], START, END), [
    {
      restaurantId: 301,
      startDate: START,
      endDate: END,
      orderIds: [1001],
      menuAmountTotal: 23000,
      commissionTotal: 2300,
      settlementAmount: 20700,
    },
  ]);
});

test('문서 예시: 라이더 정산 3,000원', () => {
  assert.deepEqual(settleRiders([delivery()], START, END), [
    { riderId: 501, startDate: START, endDate: END, deliveryIds: [3001], settlementAmount: 3000 },
  ]);
});

test('문서 예시: 24,500원은 20,700원, 3,000원, 800원으로 나뉨', () => {
  assert.deepEqual(splitPayment(payment()), {
    finalAmount: 24500,
    restaurantAmount: 20700,
    riderAmount: 3000,
    platformAmount: 800,
  });
});

test('음식점별로 합산', () => {
  const result = settleRestaurants(
    [
      order({ orderId: 1, restaurantId: 302, menuAmount: 10000, commissionAmount: 1000 }),
      order({ orderId: 2 }),
      order({ orderId: 3, menuAmount: 7000, commissionAmount: 500 }),
    ],
    START,
    END,
  );
  assert.deepEqual(
    result.map((r) => [
      r.restaurantId, r.orderIds, r.menuAmountTotal, r.commissionTotal, r.settlementAmount,
    ]),
    [
      [301, [2, 3], 30000, 2800, 27200],
      [302, [1], 10000, 1000, 9000],
    ],
  );
});

test('라이더별로 합산', () => {
  const result = settleRiders(
    [
      delivery({ deliveryId: 1, riderId: 502, deliveryFee: 4000 }),
      delivery({ deliveryId: 2 }),
      delivery({ deliveryId: 3, deliveryFee: 3500 }),
    ],
    START,
    END,
  );
  assert.deepEqual(
    result.map((r) => [r.riderId, r.deliveryIds, r.settlementAmount]),
    [[501, [2, 3], 6500], [502, [1], 4000]],
  );
});

test('완료되지 않았거나 거절된 거래는 제외', () => {
  for (const status of ['결제완료', '조리중', '조리완료', '배달중', '거절']) {
    assert.deepEqual(settleRestaurants([order({ status, completedAt: null })], START, END), []);
  }
  for (const status of ['배차대기', '배차완료', '배달중']) {
    const row = delivery({ status, completedAt: null, riderId: null });
    assert.deepEqual(settleRiders([row], START, END), []);
  }
});

test('결제가 취소된 주문은 제외', () => {
  const rows = [order({ paymentStatus: '결제취소' }), order({ orderId: 1002 })];
  assert.deepEqual(settleRestaurants(rows, START, END)[0].orderIds, [1002]);
});

test('이미 정산한 거래는 제외', () => {
  assert.deepEqual(settleRestaurants([order({ settlementId: 4001 })], START, END), []);
  assert.deepEqual(settleRiders([delivery({ settlementId: 5001 })], START, END), []);
});

test('기간의 첫날 0시부터 마지막 날 끝까지 포함', () => {
  const cases = [
    [new Date(2026, 8, 30, 23, 59, 59, 999), 0],
    [new Date(2026, 9, 1, 0, 0, 0, 0), 1],
    [new Date(2026, 9, 31, 23, 59, 59, 999), 1],
    [new Date(2026, 10, 1, 0, 0, 0, 0), 0],
  ];
  for (const [completedAt, count] of cases) {
    assert.equal(settleRestaurants([order({ completedAt })], START, END).length, count);
    assert.equal(settleRiders([delivery({ completedAt })], START, END).length, count);
  }
});

test('하루만 정산할 수 있음', () => {
  assert.equal(settleRestaurants([order()], '2026-10-13', '2026-10-13').length, 1);
});

test('대상이 없으면 빈 목록', () => {
  assert.deepEqual(settleRestaurants([], START, END), []);
  assert.deepEqual(settleRiders([], START, END), []);
});

test('잘못된 정산 기간은 400', () => {
  const bad = { name: 'TypeError', status: 400 };
  for (const settle of [settleRestaurants, settleRiders]) {
    assert.throws(() => settle([], END, START), bad);
    for (const date of ['2026-02-30', '2026-13-01', '2026-1-1', '', null, undefined, new Date()]) {
      assert.throws(() => settle([], date, END), bad);
      assert.throws(() => settle([], START, date), bad);
    }
  }
});

test('잘못된 주문·배달 데이터는 400이 아닌 오류', () => {
  const orders = (rows, message) =>
    assert.throws(() => settleRestaurants(rows, START, END), serverError(message));
  const deliveries = (rows, message) =>
    assert.throws(() => settleRiders(rows, START, END), serverError(message));

  orders([order(), order()], /중복/);
  orders([order({ orderId: '1001' })], /주문ID/);
  orders([order({ settlementId: undefined })], /정산ID/);
  orders([order({ status: '완료' })], /상태/);
  orders([order({ paymentStatus: undefined })], /결제상태/);
  orders([order({ paymentStatus: '취소' })], /결제상태/);
  orders([order({ completedAt: null })], /완료일시가 없습니다/);
  orders([order({ completedAt: '2026-10-13 12:35:00' })], /올바른 Date/);
  orders([order({ completedAt: new Date('x') })], /올바른 Date/);
  orders([order({ restaurantId: null })], /음식점ID/);
  orders([order({ menuAmount: '23000' })], /메뉴금액/);
  orders([order({ commissionAmount: -1 })], /수수료금액/);
  orders([order({ commissionAmount: 23001 })], /수수료금액이 메뉴금액보다/);
  deliveries([delivery(), delivery()], /중복/);
  deliveries([delivery({ settlementId: undefined })], /정산ID/);
  deliveries([delivery({ status: '거절' })], /상태/);
  deliveries([delivery({ riderId: null })], /라이더ID/);
  deliveries([delivery({ deliveryFee: -1 })], /배달료/);
});

test('플랫폼 잔여금액은 음수일 수 있음', () => {
  assert.equal(splitPayment(payment({ deliveryFee: 5000 })).platformAmount, -1200);
});

test('나눈 금액을 더하면 결제금액과 같음', () => {
  for (const deliveryFee of [0, 3000, 9999]) {
    const r = splitPayment(payment({ deliveryFee }));
    assert.equal(r.restaurantAmount + r.riderAmount + r.platformAmount, r.finalAmount);
  }
});

test('나눌 금액이 0 이상의 정수가 아니면 오류', () => {
  const broken = (changes, message) =>
    assert.throws(() => splitPayment(payment(changes)), serverError(message));

  // 다른 검사에 걸리지 않도록 나머지 금액을 맞춘다.
  broken({ menuAmount: 0.5, guaranteeAmount: 0, finalAmount: 3000.5, commissionAmount: 0 }, /^메뉴금액은/);
  broken({ deliveryTip: -1, finalAmount: 21499 }, /^배달팁은/);
  broken({ guaranteeAmount: -1, finalAmount: 26001 }, /^보장금액은/);
  broken({ guaranteeAmount: 26001, finalAmount: -1 }, /^최종결제금액은/);
  broken({ commissionAmount: -1 }, /^수수료금액은/);
  broken({ deliveryFee: -1 }, /^배달료은/);
  broken({ deliveryFee: '3000' }, /^배달료은/);
});

test('결제금액이 맞지 않으면 오류', () => {
  assert.throws(() => splitPayment(payment({ finalAmount: 26000 })), serverError(/최종결제금액/));
  assert.throws(
    () => splitPayment(payment({ commissionAmount: 23001 })),
    serverError(/수수료금액이 메뉴금액보다/),
  );
});
