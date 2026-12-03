// 수수료와 정산금액 계산 (업무분석서 B10)
// DB 없이 계산만 한다. 금액 단위는 원이다.

const COMPLETED = '배달완료';
const ORDER_STATUSES = ['결제완료', '조리중', '조리완료', '배달중', COMPLETED, '거절'];
const PAYMENT_STATUSES = ['결제완료', '결제취소'];
const DELIVERY_STATUSES = ['배차대기', '배차완료', '배달중', COMPLETED];

// 관리자가 보낸 값이 잘못된 경우. app.js가 400으로 응답한다.
// 주문·배달 데이터가 잘못된 경우는 서버 쪽 문제이므로 일반 오류(500)로 둔다.
function badRequest(message) {
  return Object.assign(new TypeError(message), { status: 400 });
}

function assertId(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${name}은(는) 1 이상의 정수여야 합니다.`);
  }
}

function assertAmount(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name}은(는) 0 이상의 정수여야 합니다.`);
  }
}

function toDateText(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isDateText(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function assertPeriod(startDate, endDate) {
  if (!isDateText(startDate) || !isDateText(endDate)) {
    throw badRequest('정산 기간은 YYYY-MM-DD 형식의 날짜여야 합니다.');
  }
  if (startDate > endDate) {
    throw badRequest('정산시작일은 정산종료일과 같거나 이전이어야 합니다.');
  }
}

// 완료됐고, 아직 정산하지 않았고, 완료일시가 기간 안에 있는 거래만 고른다.
function selectTargets(rows, { idKey, idName, statuses, startDate, endDate }) {
  const ids = new Set();
  return rows.filter((row) => {
    assertId(row[idKey], idName);
    if (ids.has(row[idKey])) {
      throw new TypeError(`${idName}가 중복되었습니다: ${row[idKey]}`);
    }
    ids.add(row[idKey]);
    if (!statuses.includes(row.status)) {
      throw new TypeError(`알 수 없는 상태입니다: ${row.status}`);
    }
    // 값이 빠진 것(undefined)을 미정산으로 보면 두 번 정산할 수 있다.
    if (row.settlementId !== null) assertId(row.settlementId, '정산ID');

    if (row.status !== COMPLETED || row.settlementId !== null) return false;

    if (row.completedAt == null) {
      throw new TypeError(`완료일시가 없습니다: ${idName} ${row[idKey]}`);
    }
    if (!(row.completedAt instanceof Date) || Number.isNaN(row.completedAt.getTime())) {
      throw new TypeError(`완료일시는 올바른 Date여야 합니다: ${idName} ${row[idKey]}`);
    }
    const completedDate = toDateText(row.completedAt);
    return startDate <= completedDate && completedDate <= endDate;
  });
}

/**
 * 주문할 때 저장할 수수료금액. 1원 미만은 버린다.
 * @param {number} menuAmount 메뉴금액
 * @param {number} ratePercent 적용수수료율(%), 소수 둘째 자리까지
 */
export function calculateCommission(menuAmount, ratePercent) {
  assertAmount(menuAmount, '메뉴금액');
  // 소수 계산 오차를 피하려고 수수료율을 100배 한 정수로 바꿔 계산한다.
  const rate = typeof ratePercent === 'number' ? Math.round(ratePercent * 100) : NaN;
  if (!(rate >= 0 && rate <= 10000) || rate / 100 !== ratePercent) {
    throw new TypeError('수수료율은 0~100 사이의 숫자이고 소수 둘째 자리까지여야 합니다.');
  }
  return Math.floor((menuAmount * rate) / 10000);
}

/**
 * 음식점별 정산금액 = 메뉴금액 합계 − 수수료합계
 * 결제가 취소된 주문은 정산하지 않는다.
 * @param {{orderId: number, restaurantId: number, status: string, paymentStatus: string,
 *   completedAt: Date|null, settlementId: number|null, menuAmount: number,
 *   commissionAmount: number}[]} orders
 *   completedAt은 배달의 완료일시, settlementId는 음식점정산ID
 * @param {string} startDate 정산시작일(YYYY-MM-DD)
 * @param {string} endDate 정산종료일(YYYY-MM-DD, 그날까지 포함)
 */
export function settleRestaurants(orders, startDate, endDate) {
  assertPeriod(startDate, endDate);
  const targets = selectTargets(orders, {
    idKey: 'orderId',
    idName: '주문ID',
    statuses: ORDER_STATUSES,
    startDate,
    endDate,
  }).filter(({ paymentStatus }) => {
    if (!PAYMENT_STATUSES.includes(paymentStatus)) {
      throw new TypeError(`알 수 없는 결제상태입니다: ${paymentStatus}`);
    }
    return paymentStatus === '결제완료';
  });

  const settlements = new Map();
  for (const { orderId, restaurantId, menuAmount, commissionAmount } of targets) {
    assertId(restaurantId, '음식점ID');
    assertAmount(menuAmount, '메뉴금액');
    assertAmount(commissionAmount, '수수료금액');
    if (commissionAmount > menuAmount) {
      throw new TypeError(`수수료금액이 메뉴금액보다 큽니다: 주문ID ${orderId}`);
    }

    const settlement = settlements.get(restaurantId) ?? {
      restaurantId,
      startDate,
      endDate,
      orderIds: [],
      menuAmountTotal: 0,
      commissionTotal: 0,
      settlementAmount: 0,
    };
    settlement.orderIds.push(orderId);
    settlement.menuAmountTotal += menuAmount;
    settlement.commissionTotal += commissionAmount;
    settlement.settlementAmount += menuAmount - commissionAmount;
    settlements.set(restaurantId, settlement);
  }
  return [...settlements.values()].sort((a, b) => a.restaurantId - b.restaurantId);
}

/**
 * 라이더별 정산금액 = 배달료 합계
 * @param {{deliveryId: number, riderId: number|null, status: string, completedAt: Date|null,
 *   settlementId: number|null, deliveryFee: number}[]} deliveries
 *   settlementId는 라이더정산ID
 * @param {string} startDate 정산시작일(YYYY-MM-DD)
 * @param {string} endDate 정산종료일(YYYY-MM-DD, 그날까지 포함)
 */
export function settleRiders(deliveries, startDate, endDate) {
  assertPeriod(startDate, endDate);
  const targets = selectTargets(deliveries, {
    idKey: 'deliveryId',
    idName: '배달ID',
    statuses: DELIVERY_STATUSES,
    startDate,
    endDate,
  });

  const settlements = new Map();
  for (const { deliveryId, riderId, deliveryFee } of targets) {
    assertId(riderId, '라이더ID');
    assertAmount(deliveryFee, '배달료');

    const settlement = settlements.get(riderId) ?? {
      riderId,
      startDate,
      endDate,
      deliveryIds: [],
      settlementAmount: 0,
    };
    settlement.deliveryIds.push(deliveryId);
    settlement.settlementAmount += deliveryFee;
    settlements.set(riderId, settlement);
  }
  return [...settlements.values()].sort((a, b) => a.riderId - b.riderId);
}

/**
 * 완료 주문 한 건의 결제금액을 음식점·라이더·플랫폼 몫으로 나눈다.
 * 플랫폼 잔여금액은 음수일 수 있다.
 */
export function splitPayment({
  menuAmount,
  deliveryTip,
  guaranteeAmount,
  finalAmount,
  commissionAmount,
  deliveryFee,
}) {
  assertAmount(menuAmount, '메뉴금액');
  assertAmount(deliveryTip, '배달팁');
  assertAmount(guaranteeAmount, '보장금액');
  assertAmount(finalAmount, '최종결제금액');
  assertAmount(commissionAmount, '수수료금액');
  assertAmount(deliveryFee, '배달료');
  if (commissionAmount > menuAmount) {
    throw new TypeError('수수료금액이 메뉴금액보다 큽니다.');
  }
  if (finalAmount !== menuAmount + deliveryTip - guaranteeAmount) {
    throw new TypeError('최종결제금액이 메뉴금액 + 배달팁 − 보장금액과 다릅니다.');
  }

  const restaurantAmount = menuAmount - commissionAmount;
  return {
    finalAmount,
    restaurantAmount,
    riderAmount: deliveryFee,
    platformAmount: finalAmount - restaurantAmount - deliveryFee,
  };
}
