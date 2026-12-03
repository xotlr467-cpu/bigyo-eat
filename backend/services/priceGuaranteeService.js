// 최저가 보장 판정 (업무분석서 B05)
// DB 없이 계산만 한다. 금액 단위는 원이다.

const LIMIT_PERCENT = 10;

// no_guarantee_reason ENUM과 같은 값
export const NO_GUARANTEE_REASON = Object.freeze({
  OWN_LOWEST: '당사최저가',
  OVER_LIMIT: '가격차이율10% 초과',
  NO_PLATFORM: '비교가능플랫폼없음',
});

// 고객이 보낸 값이 잘못된 경우. app.js가 400으로 응답한다.
// 본 플랫폼과 타 플랫폼의 가격·배달팁은 서버 데이터이므로 일반 오류(500)로 둔다.
function badRequest(message) {
  return Object.assign(new TypeError(message), { status: 400 });
}

// DB의 ID는 숫자다. 글자 "401"을 받으면 가격을 찾지 못하므로 막는다.
function isId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function assertAmount(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name}은(는) 0 이상의 정수여야 합니다.`);
  }
}

function assertItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw badRequest('주문 메뉴가 1개 이상 있어야 합니다.');
  }
  const menuIds = new Set();
  for (const item of items) {
    const { menuId, quantity, price } = item ?? {};
    if (!isId(menuId)) {
      throw badRequest('메뉴ID는 1 이상의 정수여야 합니다.');
    }
    if (menuIds.has(menuId)) {
      throw badRequest('같은 메뉴는 한 번만 넣어야 합니다.');
    }
    menuIds.add(menuId);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw badRequest('수량은 1 이상의 정수여야 합니다.');
    }
    assertAmount(price, '메뉴 가격');
  }
}

function assertPlatforms(platforms) {
  if (!Array.isArray(platforms)) {
    throw new TypeError('타 플랫폼 목록은 배열이어야 합니다.');
  }
  for (const { platformId, menuPrices } of platforms) {
    if (!isId(platformId)) {
      throw new TypeError('플랫폼ID는 1 이상의 정수여야 합니다.');
    }
    if (!(menuPrices instanceof Map) || ![...menuPrices.keys()].every(isId)) {
      throw new TypeError('타사 메뉴 가격은 메뉴ID(숫자)를 키로 쓰는 Map이어야 합니다.');
    }
  }
}

// 소수 둘째 자리까지 반올림한다. PostgreSQL NUMERIC처럼 음수도 절댓값 기준으로 반올림한다.
function toRate(difference, base) {
  const rate = Math.round((Math.abs(difference) * 10000) / base) / 100;
  return difference < 0 && rate !== 0 ? -rate : rate;
}

// 배달팁이나 메뉴 가격이 하나라도 없거나 총액이 0원이면 null(비교 제외)을 돌려준다.
function totalForPlatform(items, { platformId, deliveryTip, menuPrices }) {
  if (deliveryTip == null) return null;
  assertAmount(deliveryTip, '타사 배달팁');

  let menuAmount = 0;
  for (const { menuId, quantity } of items) {
    const price = menuPrices.get(menuId);
    if (price == null) return null;
    assertAmount(price, '타사 메뉴 가격');
    menuAmount += price * quantity;
  }

  const total = menuAmount + deliveryTip;
  return total > 0 ? { platformId, menuAmount, deliveryTip, total } : null;
}

/**
 * @param {object} order
 * @param {{menuId: number, quantity: number, price: number}[]} order.items 주문 메뉴와 본 플랫폼 가격
 * @param {number} order.deliveryTip 본 플랫폼 배달팁
 * @param {{platformId: number, deliveryTip: number|null, menuPrices: Map<number, number>}[]} order.platforms
 *   타 플랫폼별 배달팁과 메뉴 가격(메뉴ID → 판매가격)
 */
export function judgePriceGuarantee({ items, deliveryTip, platforms }) {
  assertItems(items);
  assertAmount(deliveryTip, '배달팁');
  assertPlatforms(platforms);

  const menuAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const ownTotal = menuAmount + deliveryTip;

  const comparisons = platforms
    .map((platform) => totalForPlatform(items, platform))
    .filter((comparison) => comparison !== null)
    .sort((a, b) => a.total - b.total || a.platformId - b.platformId);

  const result = {
    menuAmount,
    deliveryTip,
    ownTotal,
    comparisons,
    comparedPlatformId: null,
    lowestTotal: null,
    differenceRate: null,
    guaranteeAmount: 0,
    isGuaranteed: false,
    noGuaranteeReason: null,
    finalAmount: ownTotal,
  };

  if (comparisons.length === 0) {
    result.noGuaranteeReason = NO_GUARANTEE_REASON.NO_PLATFORM;
    return result;
  }

  const lowest = comparisons[0];
  const difference = ownTotal - lowest.total;
  result.comparedPlatformId = lowest.platformId;
  result.lowestTotal = lowest.total;
  // 저장과 표시에만 쓰는 값이다.
  result.differenceRate = toRate(difference, lowest.total);

  if (difference <= 0) {
    result.noGuaranteeReason = NO_GUARANTEE_REASON.OWN_LOWEST;
  } else if (difference * 100 > lowest.total * LIMIT_PERCENT) {
    // 반올림한 차이율이 아니라 원래 금액으로 10% 초과를 판정한다.
    result.noGuaranteeReason = NO_GUARANTEE_REASON.OVER_LIMIT;
  } else {
    result.guaranteeAmount = difference;
    result.isGuaranteed = true;
    result.finalAmount = ownTotal - difference;
  }
  return result;
}
