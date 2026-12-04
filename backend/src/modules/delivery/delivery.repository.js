// 배달·배달현재위치 SQL

const DELIVERY_COLS = `
  d.delivery_id, d.order_id, d.rider_id, d.delivery_status, d.completed_at, d.delivery_fee, d.rider_settlement_id,
  o.order_status, o.ordered_at, o.delivery_address, o.delivery_address_detail, o.recipient_phone, o.request_note,
  r.restaurant_id, r.name AS restaurant_name, r.address AS restaurant_address,
  (SELECT string_agg(m.name || ' x' || oi.quantity, ', ' ORDER BY m.menu_id)
     FROM order_items oi JOIN menus m ON m.menu_id = oi.menu_id WHERE oi.order_id = o.order_id) AS items_summary,
  l.latitude, l.longitude, l.updated_at AS location_updated_at`;

const DELIVERY_FROM = `
  FROM deliveries d
  JOIN orders o ON o.order_id = d.order_id
  JOIN restaurants r ON r.restaurant_id = o.restaurant_id
  LEFT JOIN delivery_locations l ON l.delivery_id = d.delivery_id`;

/**
 * 배차 대기 목록: 수락 전 라이더에게는 고객 연락처·상세 배송지·요청사항을 주지 않는다.
 * 픽업지(음식점)와 배송 지역(주소 앞 두 단어) 미리보기, 배달료만 노출.
 */
export async function listAvailable(db) {
  const { rows } = await db.query(
    `SELECT d.delivery_id, d.delivery_status, d.delivery_fee, o.ordered_at,
       r.restaurant_id, r.name AS restaurant_name, r.address AS restaurant_address,
       trim(split_part(o.delivery_address, ' ', 1) || ' ' || split_part(o.delivery_address, ' ', 2)) AS delivery_area,
       (SELECT COALESCE(SUM(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count
     FROM deliveries d
     JOIN orders o ON o.order_id = d.order_id
     JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     WHERE d.delivery_status = '배차대기' AND d.rider_id IS NULL
     ORDER BY d.delivery_id`,
  );
  return rows;
}

export async function listMine(db, riderId) {
  const { rows } = await db.query(
    `SELECT ${DELIVERY_COLS} ${DELIVERY_FROM} WHERE d.rider_id = $1
     ORDER BY CASE d.delivery_status WHEN '배차완료' THEN 0 WHEN '배달중' THEN 1 ELSE 2 END, d.delivery_id DESC`,
    [riderId],
  );
  return rows;
}

export async function findDelivery(db, deliveryId) {
  const { rows } = await db.query(`SELECT ${DELIVERY_COLS} ${DELIVERY_FROM} WHERE d.delivery_id = $1`, [deliveryId]);
  return rows[0];
}

export async function lockDelivery(db, deliveryId) {
  const { rows } = await db.query(
    'SELECT delivery_id, order_id, rider_id, delivery_status FROM deliveries WHERE delivery_id = $1 FOR UPDATE',
    [deliveryId],
  );
  return rows[0];
}

export async function findRiderStatus(db, riderId) {
  const { rows } = await db.query('SELECT status FROM riders WHERE rider_id = $1', [riderId]);
  return rows[0]?.status;
}

/** 동시 수락 시 한 명만 성공: rider_id IS NULL 조건부 갱신 */
export async function claimDelivery(db, deliveryId, riderId) {
  const { rowCount } = await db.query(
    `UPDATE deliveries SET rider_id = $2, delivery_status = '배차완료'
     WHERE delivery_id = $1 AND rider_id IS NULL AND delivery_status = '배차대기'`,
    [deliveryId, riderId],
  );
  return rowCount === 1;
}

/** 위치 upsert — 호출 전에 lockDelivery 로 배달 행을 잠그고 담당·상태를 확인해야 한다 */
export async function upsertLocation(db, deliveryId, lat, lng) {
  const { rows } = await db.query(
    `INSERT INTO delivery_locations (delivery_id, latitude, longitude, updated_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (delivery_id) DO UPDATE
       SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = EXCLUDED.updated_at
     RETURNING delivery_id, latitude, longitude, updated_at`,
    [deliveryId, lat, lng],
  );
  return rows[0];
}

export async function findOrderDelivery(db, orderId) {
  const { rows } = await db.query(
    `SELECT o.order_id, o.customer_id, o.order_status, d.delivery_id, d.delivery_status, d.completed_at,
       rd.name AS rider_name, rd.transport_mode AS rider_transport_mode,
       l.latitude, l.longitude, l.updated_at AS location_updated_at
     FROM orders o
     LEFT JOIN deliveries d ON d.order_id = o.order_id
     LEFT JOIN riders rd ON rd.rider_id = d.rider_id
     LEFT JOIN delivery_locations l ON l.delivery_id = d.delivery_id
     WHERE o.order_id = $1`,
    [orderId],
  );
  return rows[0];
}
