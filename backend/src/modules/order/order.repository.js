// 주문·주문상세·보장내역·리뷰 SQL. db 인자는 pool 또는 트랜잭션 client.

export async function findOrderIdByIdempotencyKey(db, customerId, key) {
  const { rows } = await db.query('SELECT order_id FROM orders WHERE customer_id = $1 AND idempotency_key = $2', [customerId, key]);
  return rows[0]?.order_id;
}

export async function findAddressForShare(db, addressId) {
  const { rows } = await db.query(
    'SELECT address_id, customer_id, address, address_detail, recipient_phone FROM addresses WHERE address_id = $1 FOR SHARE',
    [addressId],
  );
  return rows[0];
}

/** 멱등 키 충돌 시 아무것도 넣지 않고 undefined 반환 */
export async function insertOrderIfAbsent(db, o) {
  const { rows } = await db.query(
    `INSERT INTO orders (customer_id, restaurant_id, address_id, payment_method, menu_amount, delivery_tip, final_amount,
       commission_rate, commission_amount, request_note, delivery_address, delivery_address_detail, recipient_phone, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (customer_id, idempotency_key) DO NOTHING
     RETURNING order_id`,
    [o.customer_id, o.restaurant_id, o.address_id, o.payment_method, o.menu_amount, o.delivery_tip, o.final_amount,
      o.commission_rate, o.commission_amount, o.request_note, o.delivery_address, o.delivery_address_detail, o.recipient_phone,
      o.idempotency_key],
  );
  return rows[0]?.order_id;
}

export async function insertOrderItems(db, orderId, lines) {
  const values = [];
  const params = [orderId];
  for (const l of lines) {
    params.push(l.menu_id, l.quantity, l.unit_price);
    values.push(`($1, $${params.length - 2}, $${params.length - 1}, $${params.length})`);
  }
  await db.query(`INSERT INTO order_items (order_id, menu_id, quantity, unit_price) VALUES ${values.join(', ')}`, params);
}

export async function insertGuarantee(db, orderId, g) {
  await db.query(
    `INSERT INTO price_guarantees (order_id, compared_platform_id, our_amount, other_lowest_amount, price_diff_rate,
       guarantee_amount, is_guaranteed, no_guarantee_reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [orderId, g.compared_platform_id, g.our_amount, g.other_lowest_amount, g.price_diff_rate, g.guarantee_amount,
      g.is_guaranteed, g.no_guarantee_reason],
  );
}

const ORDER_SUMMARY_COLS = `
  o.order_id, o.customer_id, o.restaurant_id, r.name AS restaurant_name, r.image_path AS restaurant_image_path,
  o.ordered_at, o.order_status, o.payment_status, o.payment_method, o.menu_amount, o.delivery_tip, o.final_amount,
  o.commission_rate, o.commission_amount, o.request_note, o.reject_reason,
  o.address_id, o.delivery_address, o.delivery_address_detail, o.recipient_phone, o.restaurant_settlement_id,
  (SELECT string_agg(m.name || ' x' || oi.quantity, ', ' ORDER BY m.menu_id)
     FROM order_items oi JOIN menus m ON m.menu_id = oi.menu_id WHERE oi.order_id = o.order_id) AS items_summary,
  d.delivery_id, d.delivery_status, d.rider_id, d.completed_at,
  EXISTS (SELECT 1 FROM reviews v WHERE v.order_id = o.order_id) AS has_review`;

export async function listCustomerOrders(db, customerId) {
  const { rows } = await db.query(
    `SELECT ${ORDER_SUMMARY_COLS}, g.guarantee_amount, g.is_guaranteed
     FROM orders o JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     LEFT JOIN deliveries d ON d.order_id = o.order_id
     LEFT JOIN price_guarantees g ON g.order_id = o.order_id
     WHERE o.customer_id = $1 ORDER BY o.ordered_at DESC, o.order_id DESC`,
    [customerId],
  );
  return rows;
}

export async function findOrder(db, orderId) {
  const { rows } = await db.query(
    `SELECT ${ORDER_SUMMARY_COLS}, r.owner_id, c.name AS customer_name
     FROM orders o JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     JOIN customers c ON c.customer_id = o.customer_id
     LEFT JOIN deliveries d ON d.order_id = o.order_id
     WHERE o.order_id = $1`,
    [orderId],
  );
  return rows[0];
}

export async function findOrderItems(db, orderId) {
  const { rows } = await db.query(
    `SELECT oi.menu_id, m.name, oi.quantity, oi.unit_price, oi.quantity * oi.unit_price AS amount
     FROM order_items oi JOIN menus m ON m.menu_id = oi.menu_id WHERE oi.order_id = $1 ORDER BY oi.menu_id`,
    [orderId],
  );
  return rows;
}

export async function findGuarantee(db, orderId) {
  const { rows } = await db.query(
    `SELECT g.guarantee_id, g.compared_platform_id, p.platform_name AS compared_platform_name, g.compared_at, g.our_amount,
       g.other_lowest_amount, g.price_diff_rate, g.guarantee_amount, g.is_guaranteed, g.no_guarantee_reason
     FROM price_guarantees g LEFT JOIN other_platforms p ON p.platform_id = g.compared_platform_id WHERE g.order_id = $1`,
    [orderId],
  );
  return rows[0] || null;
}

export async function findReview(db, orderId) {
  const { rows } = await db.query('SELECT review_id, rating, content, created_at FROM reviews WHERE order_id = $1', [orderId]);
  return rows[0] || null;
}

/** 상태 변경용 잠금 조회 */
export async function lockOrder(db, orderId) {
  const { rows } = await db.query(
    `SELECT o.order_id, o.customer_id, o.restaurant_id, o.order_status, r.owner_id
     FROM orders o JOIN restaurants r ON r.restaurant_id = o.restaurant_id WHERE o.order_id = $1 FOR UPDATE OF o`,
    [orderId],
  );
  return rows[0];
}

export async function listOwnerOrders(db, ownerId, { status, restaurantId }) {
  const params = [ownerId];
  let where = 'r.owner_id = $1';
  if (status) { params.push(status); where += ` AND o.order_status = $${params.length}::order_status`; }
  if (restaurantId) { params.push(restaurantId); where += ` AND o.restaurant_id = $${params.length}`; }
  const { rows } = await db.query(
    `SELECT ${ORDER_SUMMARY_COLS}, c.name AS customer_name, rd.name AS rider_name
     FROM orders o JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     JOIN customers c ON c.customer_id = o.customer_id
     LEFT JOIN deliveries d ON d.order_id = o.order_id
     LEFT JOIN riders rd ON rd.rider_id = d.rider_id
     WHERE ${where}
     ORDER BY CASE o.order_status WHEN '결제완료' THEN 0 WHEN '조리중' THEN 1 WHEN '조리완료' THEN 2 WHEN '배달중' THEN 3 ELSE 4 END,
       o.ordered_at DESC, o.order_id DESC`,
    params,
  );
  return rows;
}
