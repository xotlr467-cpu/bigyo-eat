// B10 정산 (SPEC §7.6): 기간 내 완료·미정산 거래만 모아 정산 1건 생성 + 거래에 정산ID 기록 (한 트랜잭션)
import { PAYOUT_STATUS } from '../../constants/index.js';
import { pool, query, withTransaction } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../utils/http-error.js';
import { reqDate, reqInt } from '../../utils/validate.js';
import * as repo from './settlement.repository.js';

function period(body) {
  const start = reqDate(body?.period_start, '정산시작일');
  const end = reqDate(body?.period_end, '정산종료일');
  if (start > end) throw badRequest('정산시작일은 정산종료일보다 늦을 수 없습니다');
  return { start, end };
}

const NO_TARGETS = () => conflict('기간 안에 정산할 완료·미정산 거래가 없습니다. 정산을 만들지 않았습니다.', 'NO_SETTLEMENT_TARGETS');

export async function createRestaurantSettlement(body) {
  const restaurantId = reqInt(body?.restaurant_id, '음식점ID', { min: 1, max: 2147483647 });
  const { start, end } = period(body);
  const id = await withTransaction(async (client) => {
    const { rows: r } = await client.query('SELECT restaurant_id FROM restaurants WHERE restaurant_id = $1', [restaurantId]);
    if (!r[0]) throw notFound('음식점을 찾을 수 없습니다');
    const orders = await repo.lockUnsettledOrders(client, restaurantId, start, end);
    if (!orders.length) throw NO_TARGETS();
    const commissionTotal = orders.reduce((s, o) => s + o.commission_amount, 0);
    const amount = orders.reduce((s, o) => s + o.menu_amount, 0) - commissionTotal; // 보장 할인은 차감하지 않음
    const { rows } = await client.query(
      `INSERT INTO restaurant_settlements (restaurant_id, period_start, period_end, commission_total, settlement_amount)
       VALUES ($1, $2, $3, $4, $5) RETURNING settlement_id`,
      [restaurantId, start, end, commissionTotal, amount],
    );
    const settlementId = rows[0].settlement_id;
    const upd = await client.query(
      'UPDATE orders SET restaurant_settlement_id = $1 WHERE order_id = ANY($2::int[]) AND restaurant_settlement_id IS NULL',
      [settlementId, orders.map((o) => o.order_id)],
    );
    if (upd.rowCount !== orders.length) throw conflict('다른 정산과 충돌했습니다. 다시 시도해 주세요.', 'SETTLEMENT_CONFLICT');
    return settlementId;
  });
  return getRestaurantSettlement(id);
}

export async function createRiderSettlement(body) {
  const riderId = reqInt(body?.rider_id, '라이더ID', { min: 1, max: 2147483647 });
  const { start, end } = period(body);
  const id = await withTransaction(async (client) => {
    const { rows: r } = await client.query('SELECT rider_id FROM riders WHERE rider_id = $1', [riderId]);
    if (!r[0]) throw notFound('라이더를 찾을 수 없습니다');
    const deliveries = await repo.lockUnsettledDeliveries(client, riderId, start, end);
    if (!deliveries.length) throw NO_TARGETS();
    const amount = deliveries.reduce((s, d) => s + d.delivery_fee, 0);
    const { rows } = await client.query(
      `INSERT INTO rider_settlements (rider_id, period_start, period_end, settlement_amount)
       VALUES ($1, $2, $3, $4) RETURNING settlement_id`,
      [riderId, start, end, amount],
    );
    const settlementId = rows[0].settlement_id;
    const upd = await client.query(
      'UPDATE deliveries SET rider_settlement_id = $1 WHERE delivery_id = ANY($2::int[]) AND rider_settlement_id IS NULL',
      [settlementId, deliveries.map((d) => d.delivery_id)],
    );
    if (upd.rowCount !== deliveries.length) throw conflict('다른 정산과 충돌했습니다. 다시 시도해 주세요.', 'SETTLEMENT_CONFLICT');
    return settlementId;
  });
  return getRiderSettlement(id);
}

export async function getRestaurantSettlement(id) {
  const s = await repo.findRestaurantSettlement(pool, id);
  if (!s) throw notFound('정산을 찾을 수 없습니다');
  return { type: 'restaurant', ...s, transactions: await repo.settledOrders(pool, id) };
}

export async function getRiderSettlement(id) {
  const s = await repo.findRiderSettlement(pool, id);
  if (!s) throw notFound('정산을 찾을 수 없습니다');
  return { type: 'rider', ...s, transactions: await repo.settledDeliveries(pool, id) };
}

/** 지급대기 → 지급완료 (관리자) */
export async function markPaid(type, id) {
  const table = type === 'restaurant' ? 'restaurant_settlements' : type === 'rider' ? 'rider_settlements' : null;
  if (!table) throw notFound('정산 종류는 restaurant 또는 rider 입니다');
  const { rowCount } = await query(
    `UPDATE ${table} SET payout_status = '${PAYOUT_STATUS.PAID}' WHERE settlement_id = $1 AND payout_status = '${PAYOUT_STATUS.PENDING}'`,
    [id],
  );
  if (!rowCount) {
    const { rows } = await query(`SELECT payout_status FROM ${table} WHERE settlement_id = $1`, [id]);
    if (!rows[0]) throw notFound('정산을 찾을 수 없습니다');
    throw conflict('이미 지급완료된 정산입니다', 'INVALID_TRANSITION');
  }
  return type === 'restaurant' ? getRestaurantSettlement(id) : getRiderSettlement(id);
}

export async function listAll() {
  const [restaurant, rider] = await Promise.all([repo.listRestaurantSettlements(pool), repo.listRiderSettlements(pool)]);
  return { restaurant, rider };
}

/** 관리자: 정산 대상 선택용 — 음식점·라이더별 미정산 완료 거래 */
export async function targets() {
  const [{ rows: restaurants }, { rows: riders }] = await Promise.all([
    query(
      `SELECT r.restaurant_id, r.name,
         COUNT(o.order_id)::int AS unsettled_count,
         COALESCE(SUM(o.menu_amount - o.commission_amount), 0)::int AS unsettled_amount,
         MIN(d.completed_at) AS first_completed_at, MAX(d.completed_at) AS last_completed_at
       FROM restaurants r
       LEFT JOIN orders o ON o.restaurant_id = r.restaurant_id AND o.order_status = '배달완료' AND o.restaurant_settlement_id IS NULL
       LEFT JOIN deliveries d ON d.order_id = o.order_id
       GROUP BY r.restaurant_id ORDER BY r.restaurant_id`,
    ),
    query(
      `SELECT rd.rider_id, rd.name, rd.status,
         COUNT(d.delivery_id)::int AS unsettled_count,
         COALESCE(SUM(d.delivery_fee), 0)::int AS unsettled_amount,
         MIN(d.completed_at) AS first_completed_at, MAX(d.completed_at) AS last_completed_at
       FROM riders rd
       LEFT JOIN deliveries d ON d.rider_id = rd.rider_id AND d.delivery_status = '배달완료' AND d.rider_settlement_id IS NULL
       GROUP BY rd.rider_id ORDER BY rd.rider_id`,
    ),
  ]);
  return { restaurants, riders };
}

/**
 * 관리자: 주문별 플랫폼 잔여금액 = 최종결제금액 − 음식점 지급액 − 라이더 지급액
 *  = 수수료금액 + 배달팁 − 배달료 − 보장금액 (음수 가능). 배달완료 주문 대상.
 */
export async function remainders() {
  const { rows } = await query(
    `SELECT o.order_id, r.name AS restaurant_name, o.ordered_at, d.completed_at, o.final_amount, o.menu_amount,
       o.delivery_tip, o.commission_amount, g.guarantee_amount, d.delivery_fee,
       o.menu_amount - o.commission_amount AS restaurant_payout,
       d.delivery_fee AS rider_payout,
       o.final_amount - (o.menu_amount - o.commission_amount) - d.delivery_fee AS platform_remainder,
       o.restaurant_settlement_id, d.rider_settlement_id
     FROM orders o
     JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     JOIN deliveries d ON d.order_id = o.order_id
     JOIN price_guarantees g ON g.order_id = o.order_id
     WHERE o.order_status = '배달완료'
     ORDER BY o.order_id DESC`,
  );
  const totals = rows.reduce((t, r) => ({
    final_amount: t.final_amount + r.final_amount,
    restaurant_payout: t.restaurant_payout + r.restaurant_payout,
    rider_payout: t.rider_payout + r.rider_payout,
    guarantee_amount: t.guarantee_amount + r.guarantee_amount,
    platform_remainder: t.platform_remainder + r.platform_remainder,
  }), { final_amount: 0, restaurant_payout: 0, rider_payout: 0, guarantee_amount: 0, platform_remainder: 0 });
  return { totals, orders: rows };
}

// ===== 본인 조회 =====
export async function ownerSettlements(ownerId) {
  const list = await repo.listRestaurantSettlements(pool, { ownerId });
  const settlements = await Promise.all(list.map(async (s) => ({ ...s, transactions: await repo.settledOrders(pool, s.settlement_id) })));
  return { settlements, unsettled: await repo.unsettledOrdersOfOwner(pool, ownerId) };
}

export async function riderSettlements(riderId) {
  const list = await repo.listRiderSettlements(pool, { riderId });
  const settlements = await Promise.all(list.map(async (s) => ({ ...s, transactions: await repo.settledDeliveries(pool, s.settlement_id) })));
  return { settlements, unsettled: await repo.unsettledDeliveriesOfRider(pool, riderId) };
}
