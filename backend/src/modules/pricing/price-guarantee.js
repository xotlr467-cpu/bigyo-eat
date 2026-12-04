// B05 최저가 보장 판정 — 순수 함수 (DB 없이 단위 테스트 가능)
import { GUARANTEE_MAX_DIFF_PERCENT, NO_GUARANTEE_REASON } from '../../constants/index.js';
import { diffRateString } from '../../utils/money.js';

/**
 * 후보 플랫폼 중 최저 총액 플랫폼을 고른다. 동률이면 platform_id 가 가장 작은 것 (SPEC §7.1).
 * @param {{platform_id:number,total:number}[]} candidates 비교 가능한 플랫폼 (총액 > 0)
 */
export function pickLowest(candidates) {
  let best = null;
  for (const c of candidates) {
    if (!best || c.total < best.total || (c.total === best.total && c.platform_id < best.platform_id)) best = c;
  }
  return best;
}

/**
 * 당사 총액과 타사 최저 후보로 보장 여부를 판정한다.
 * 10% 경계는 반올림 전 정수 비교 (당사 − 타사) × 100 ≤ 타사 × 10 으로 판정한다.
 * @param {number} ourTotal
 * @param {{platform_id:number,total:number}|null} lowest
 */
export function decideGuarantee(ourTotal, lowest) {
  if (!lowest) {
    return {
      compared_platform_id: null,
      other_lowest_amount: null,
      price_diff_rate: null,
      is_guaranteed: false,
      guarantee_amount: 0,
      no_guarantee_reason: NO_GUARANTEE_REASON.NOT_COMPARABLE,
      final_amount: ourTotal,
    };
  }
  const other = lowest.total;
  const base = {
    compared_platform_id: lowest.platform_id,
    other_lowest_amount: other,
    price_diff_rate: diffRateString(ourTotal, other),
  };
  if (ourTotal <= other) {
    return { ...base, is_guaranteed: false, guarantee_amount: 0, no_guarantee_reason: NO_GUARANTEE_REASON.OURS_LOWEST, final_amount: ourTotal };
  }
  const diff = ourTotal - other;
  if (diff * 100 <= other * GUARANTEE_MAX_DIFF_PERCENT) {
    return { ...base, is_guaranteed: true, guarantee_amount: diff, no_guarantee_reason: null, final_amount: ourTotal - diff };
  }
  return { ...base, is_guaranteed: false, guarantee_amount: 0, no_guarantee_reason: NO_GUARANTEE_REASON.OVER_LIMIT, final_amount: ourTotal };
}

/**
 * 장바구니(수량)와 가격 데이터로 플랫폼별 총액·판정 결과를 계산한다.
 * @param {object} p
 * @param {{menu_id:number,quantity:number}[]} p.items
 * @param {Map<number,{name:string,price:number}>} p.menus 본 플랫폼 메뉴
 * @param {number} p.ourDeliveryTip
 * @param {{platform_id:number,platform_name:string,delivery_tip:number}[]} p.listings 입점 플랫폼
 * @param {Map<string,number>} p.otherPrices key `${menu_id}:${platform_id}` → 판매가격
 */
export function computeComparison({ items, menus, ourDeliveryTip, listings, otherPrices }) {
  const lines = items.map(({ menu_id, quantity }) => {
    const m = menus.get(menu_id);
    return { menu_id, name: m.name, quantity, unit_price: m.price, amount: m.price * quantity };
  });
  const ourMenuAmount = lines.reduce((s, l) => s + l.amount, 0);
  const ourTotal = ourMenuAmount + ourDeliveryTip;

  const platforms = listings.map((l) => {
    let menuAmount = 0;
    const missing = [];
    for (const { menu_id, quantity } of items) {
      const price = otherPrices.get(`${menu_id}:${l.platform_id}`);
      if (price === undefined) missing.push(menu_id);
      else menuAmount += price * quantity;
    }
    if (missing.length) {
      return { platform_id: l.platform_id, platform_name: l.platform_name, menu_amount: null, delivery_tip: l.delivery_tip, total: null,
        comparable: false, excluded_reason: '일부 메뉴 가격 없음', missing_menu_ids: missing };
    }
    const total = menuAmount + l.delivery_tip;
    return { platform_id: l.platform_id, platform_name: l.platform_name, menu_amount: menuAmount, delivery_tip: l.delivery_tip, total,
      comparable: total > 0, excluded_reason: total > 0 ? null : '총액 0원' };
  });

  const lowest = pickLowest(platforms.filter((p) => p.comparable));
  const decision = decideGuarantee(ourTotal, lowest);
  return {
    items: lines,
    ours: { menu_amount: ourMenuAmount, delivery_tip: ourDeliveryTip, total: ourTotal },
    platforms,
    lowest_platform: lowest ? { platform_id: lowest.platform_id, platform_name: lowest.platform_name, total: lowest.total } : null,
    our_amount: ourTotal,
    ...decision,
  };
}
