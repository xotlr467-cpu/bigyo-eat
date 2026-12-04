// SPEC §4 시연용 상수와 ENUM 값 목록

/** 최저가 보장 가격차이율 상한(%) — 이하이면 적용, 초과이면 제외 */
export const GUARANTEE_MAX_DIFF_PERCENT = 10;

/** 주문 중개 수수료율(%) — 주문 생성 시 orders.commission_rate 에 복사 */
export const COMMISSION_RATE_PERCENT = 10;

/** 라이더 지급 배달료(원) — SPEC §12 고정값 */
export const DELIVERY_FEE = 3000;

/** 라이더 화면 GPS 전송 주기(ms) — 프론트와 동일 */
export const GPS_INTERVAL_MS = 10_000;

/** 주문 수량 상한 (입력 검증용) */
export const MAX_QUANTITY = 99;

export const ORDER_STATUS = Object.freeze({
  PAID: '결제완료',
  COOKING: '조리중',
  COOKED: '조리완료',
  DELIVERING: '배달중',
  DELIVERED: '배달완료',
  REJECTED: '거절',
});

export const PAYMENT_STATUS = Object.freeze({ PAID: '결제완료', CANCELED: '결제취소' });
export const PAYMENT_METHODS = Object.freeze(['카드', '계좌이체']);

export const DELIVERY_STATUS = Object.freeze({
  WAITING: '배차대기',
  ASSIGNED: '배차완료',
  DELIVERING: '배달중',
  DELIVERED: '배달완료',
});

export const PAYOUT_STATUS = Object.freeze({ PENDING: '지급대기', PAID: '지급완료' });
export const TRANSPORT_MODES = Object.freeze(['오토바이', '자전거', '도보']);
export const RIDER_STATUS = Object.freeze({ ACTIVE: '활동중', INACTIVE: '비활동' });

export const NO_GUARANTEE_REASON = Object.freeze({
  OURS_LOWEST: '당사최저가',
  OVER_LIMIT: '가격차이율10% 초과',
  NOT_COMPARABLE: '비교가능플랫폼없음',
});

export const ROLES = Object.freeze({ CUSTOMER: 'customer', OWNER: 'owner', RIDER: 'rider', ADMIN: 'admin' });
