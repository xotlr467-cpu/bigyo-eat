// 음식점·라이더 정산 SQL

/** 기간 내 완료·미정산 주문을 잠그며 조회 (동시 실행 시 두 번째는 대기 후 재평가되어 제외됨) */
export async function lockUnsettledOrders(db, restaurantId, start, end) {
  const { rows } = await db.query(
    `SELECT o.order_id, o.menu_amount, o.commission_amount
     FROM orders o JOIN deliveries d ON d.order_id = o.order_id
     WHERE o.restaurant_id = $1 AND o.order_status = '배달완료' AND o.restaurant_settlement_id IS NULL
       AND d.completed_at >= $2::date AND d.completed_at < ($3::date + 1)
     ORDER BY o.order_id
     FOR UPDATE OF o`,
    [restaurantId, start, end],
  );
  return rows;
}

export async function lockUnsettledDeliveries(db, riderId, start, end) {
  const { rows } = await db.query(
    `SELECT d.delivery_id, d.delivery_fee
     FROM deliveries d
     WHERE d.rider_id = $1 AND d.delivery_status = '배달완료' AND d.rider_settlement_id IS NULL
       AND d.completed_at >= $2::date AND d.completed_at < ($3::date + 1)
     ORDER BY d.delivery_id
     FOR UPDATE`,
    [riderId, start, end],
  );
  return rows;
}

const RS_COLS = `s.settlement_id, s.restaurant_id, r.name AS restaurant_name, s.period_start, s.period_end,
  s.commission_total, s.settlement_amount, s.payout_status,
  (SELECT COUNT(*)::int FROM orders o WHERE o.restaurant_settlement_id = s.settlement_id) AS transaction_count,
  (SELECT COALESCE(SUM(o.menu_amount), 0)::int FROM orders o WHERE o.restaurant_settlement_id = s.settlement_id) AS menu_amount_total`;
const DS_COLS = `s.settlement_id, s.rider_id, rd.name AS rider_name, s.period_start, s.period_end,
  s.settlement_amount, s.payout_status,
  (SELECT COUNT(*)::int FROM deliveries d WHERE d.rider_settlement_id = s.settlement_id) AS transaction_count`;

export async function listRestaurantSettlements(db, { ownerId } = {}) {
  const params = [];
  let where = '';
  if (ownerId) { params.push(ownerId); where = 'WHERE r.owner_id = $1'; }
  const { rows } = await db.query(
    `SELECT ${RS_COLS} FROM restaurant_settlements s JOIN restaurants r ON r.restaurant_id = s.restaurant_id
     ${where} ORDER BY s.settlement_id DESC`,
    params,
  );
  return rows;
}

export async function listRiderSettlements(db, { riderId } = {}) {
  const params = [];
  let where = '';
  if (riderId) { params.push(riderId); where = 'WHERE s.rider_id = $1'; }
  const { rows } = await db.query(
    `SELECT ${DS_COLS} FROM rider_settlements s JOIN riders rd ON rd.rider_id = s.rider_id
     ${where} ORDER BY s.settlement_id DESC`,
    params,
  );
  return rows;
}

export async function findRestaurantSettlement(db, id) {
  const { rows } = await db.query(
    `SELECT ${RS_COLS} FROM restaurant_settlements s JOIN restaurants r ON r.restaurant_id = s.restaurant_id WHERE s.settlement_id = $1`,
    [id],
  );
  return rows[0];
}

export async function findRiderSettlement(db, id) {
  const { rows } = await db.query(
    `SELECT ${DS_COLS} FROM rider_settlements s JOIN riders rd ON rd.rider_id = s.rider_id WHERE s.settlement_id = $1`,
    [id],
  );
  return rows[0];
}

export async function settledOrders(db, settlementId) {
  const { rows } = await db.query(
    `SELECT o.order_id, o.ordered_at, d.completed_at, o.menu_amount, o.commission_rate, o.commission_amount,
       o.menu_amount - o.commission_amount AS payout_amount
     FROM orders o JOIN deliveries d ON d.order_id = o.order_id
     WHERE o.restaurant_settlement_id = $1 ORDER BY o.order_id`,
    [settlementId],
  );
  return rows;
}

export async function settledDeliveries(db, settlementId) {
  const { rows } = await db.query(
    `SELECT d.delivery_id, d.order_id, d.completed_at, d.delivery_fee, r.name AS restaurant_name
     FROM deliveries d JOIN orders o ON o.order_id = d.order_id JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     WHERE d.rider_settlement_id = $1 ORDER BY d.delivery_id`,
    [settlementId],
  );
  return rows;
}

export async function unsettledOrdersOfOwner(db, ownerId) {
  const { rows } = await db.query(
    `SELECT o.order_id, o.restaurant_id, r.name AS restaurant_name, d.completed_at, o.menu_amount, o.commission_amount,
       o.menu_amount - o.commission_amount AS payout_amount
     FROM orders o JOIN restaurants r ON r.restaurant_id = o.restaurant_id JOIN deliveries d ON d.order_id = o.order_id
     WHERE r.owner_id = $1 AND o.order_status = '배달완료' AND o.restaurant_settlement_id IS NULL
     ORDER BY d.completed_at`,
    [ownerId],
  );
  return rows;
}

export async function unsettledDeliveriesOfRider(db, riderId) {
  const { rows } = await db.query(
    `SELECT d.delivery_id, d.order_id, d.completed_at, d.delivery_fee
     FROM deliveries d WHERE d.rider_id = $1 AND d.delivery_status = '배달완료' AND d.rider_settlement_id IS NULL
     ORDER BY d.completed_at`,
    [riderId],
  );
  return rows;
}
