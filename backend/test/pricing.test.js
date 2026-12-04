// B05 가격 비교 판정 단위 테스트 (SPEC §11 시나리오 1~5 + 경계)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeComparison, decideGuarantee, pickLowest } from '../src/modules/pricing/price-guarantee.js';
import { commissionAmount, diffRateString } from '../src/utils/money.js';

const sample = () => ({
  items: [{ menu_id: 401, quantity: 2 }, { menu_id: 402, quantity: 1 }],
  menus: new Map([[401, { name: '제육덮밥', price: 9000 }], [402, { name: '만두', price: 5000 }]]),
  ourDeliveryTip: 3000,
  listings: [
    { platform_id: 1, platform_name: '플랫폼 A', delivery_tip: 2000 },
    { platform_id: 2, platform_name: '플랫폼 B', delivery_tip: 1500 },
  ],
  otherPrices: new Map([['401:1', 8500], ['401:2', 9000], ['402:1', 5500], ['402:2', 5500]]),
});

test('시나리오 1: 26,000 vs A 24,500 / B 25,000 → A, 6.12%, 보장 1,500, 결제 24,500', () => {
  const r = computeComparison(sample());
  assert.equal(r.our_amount, 26000);
  assert.deepEqual(r.platforms.map((p) => p.total), [24500, 25000]);
  assert.equal(r.compared_platform_id, 1);
  assert.equal(r.other_lowest_amount, 24500);
  assert.equal(r.price_diff_rate, '6.12');
  assert.equal(r.is_guaranteed, true);
  assert.equal(r.guarantee_amount, 1500);
  assert.equal(r.no_guarantee_reason, null);
  assert.equal(r.final_amount, 24500);
});

test('시나리오 2: 27,500 vs 25,000 → 10.00% 적용, 할인 2,500', () => {
  const d = decideGuarantee(27500, { platform_id: 1, total: 25000 });
  assert.equal(d.price_diff_rate, '10.00');
  assert.equal(d.is_guaranteed, true);
  assert.equal(d.guarantee_amount, 2500);
  assert.equal(d.final_amount, 25000);
});

test('10% 경계는 반올림 전 값으로 판정 (10.004% → 제외, 저장값은 10.00)', () => {
  // 타사 25,000 → 10.004% 는 당사 27,501
  const d = decideGuarantee(27501, { platform_id: 1, total: 25000 });
  assert.equal(d.price_diff_rate, '10.00');
  assert.equal(d.is_guaranteed, false);
  assert.equal(d.no_guarantee_reason, '가격차이율10% 초과');
});

test('시나리오 3: 28,000 vs 24,500 → 14.29% 제외, 결제 28,000', () => {
  const d = decideGuarantee(28000, { platform_id: 1, total: 24500 });
  assert.equal(d.price_diff_rate, '14.29');
  assert.equal(d.is_guaranteed, false);
  assert.equal(d.guarantee_amount, 0);
  assert.equal(d.no_guarantee_reason, '가격차이율10% 초과');
  assert.equal(d.final_amount, 28000);
});

test('시나리오 4: 당사가 가장 쌈(동액 포함) → 당사최저가', () => {
  const lower = decideGuarantee(5500, { platform_id: 1, total: 6500 });
  assert.equal(lower.no_guarantee_reason, '당사최저가');
  assert.equal(lower.price_diff_rate, '-15.38');
  assert.equal(lower.compared_platform_id, 1);
  const equal = decideGuarantee(6500, { platform_id: 1, total: 6500 });
  assert.equal(equal.no_guarantee_reason, '당사최저가');
  assert.equal(equal.price_diff_rate, '0.00');
});

test('시나리오 5: 일부 메뉴 가격이 없는 플랫폼만 → 비교가능플랫폼없음, 3개 컬럼 NULL', () => {
  const input = sample();
  input.otherPrices.delete('402:1');
  input.otherPrices.delete('401:2');
  const r = computeComparison(input);
  assert.equal(r.platforms.every((p) => !p.comparable), true);
  assert.equal(r.no_guarantee_reason, '비교가능플랫폼없음');
  assert.equal(r.compared_platform_id, null);
  assert.equal(r.other_lowest_amount, null);
  assert.equal(r.price_diff_rate, null);
  assert.equal(r.final_amount, 26000);
});

test('총액 0원 플랫폼은 비교에서 제외', () => {
  const input = sample();
  input.listings[0].delivery_tip = 0;
  input.otherPrices.set('401:1', 0);
  input.otherPrices.set('402:1', 0);
  const r = computeComparison(input);
  assert.equal(r.platforms[0].comparable, false);
  assert.equal(r.compared_platform_id, 2);
});

test('최저 총액 동률이면 platform_id 가 작은 플랫폼', () => {
  assert.equal(pickLowest([{ platform_id: 3, total: 100 }, { platform_id: 2, total: 100 }, { platform_id: 5, total: 120 }]).platform_id, 2);
});

test('플랫폼별 메뉴 최저가를 섞지 않는다', () => {
  // A: 401 싸고 402 비쌈, B: 반대 → 섞으면 더 싸지만 플랫폼 단위 총액만 비교
  const input = sample();
  input.otherPrices = new Map([['401:1', 8000], ['402:1', 7000], ['401:2', 10000], ['402:2', 4000]]);
  const r = computeComparison(input);
  assert.deepEqual(r.platforms.map((p) => p.total), [25000, 25500]);
  assert.equal(r.other_lowest_amount, 25000);
});

test('가격차이율은 NUMERIC(14,2)에 포화 없이 저장 (101 vs 1 → 10000.00)', () => {
  assert.equal(diffRateString(101, 1), '10000.00');
  assert.equal(diffRateString(2147483647, 1), '214748364600.00');
  const d = decideGuarantee(101, { platform_id: 1, total: 1 });
  assert.equal(d.price_diff_rate, '10000.00');
  assert.equal(d.no_guarantee_reason, '가격차이율10% 초과');
});

test('수수료는 원 미만 버림', () => {
  assert.equal(commissionAmount(23000, 10), 2300);
  assert.equal(commissionAmount(12345, 10), 1234);
  assert.equal(commissionAmount(9, 10), 0);
});
