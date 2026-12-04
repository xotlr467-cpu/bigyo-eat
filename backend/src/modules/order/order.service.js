// B06 주문 등록·모의 결제, B07 접수·조리, B09 리뷰
import { COMMISSION_RATE_PERCENT, DELIVERY_FEE, ORDER_STATUS, PAYMENT_METHODS } from '../../constants/index.js';
import { pool, withTransaction } from '../../db/pool.js';
import { conflict, forbidden, notFound } from '../../utils/http-error.js';
import { commissionAmount } from '../../utils/money.js';
import { oneOf, optString, reqInt, reqString } from '../../utils/validate.js';
import { comparePrices } from '../pricing/pricing.service.js';
import * as repo from './order.repository.js';

const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * 주문 생성 (SPEC §7.2).
 * - 서버가 가격 비교를 다시 계산해 클라이언트가 본 최종결제금액과 다르면 409 PRICE_CHANGED + 새 미리보기.
 * - 같은 idempotency_key 재요청은 기존 주문을 그대로 돌려준다 (orders(customer_id, idempotency_key) UNIQUE).
 * @returns {{ created: boolean, order: object }}
 */
export async function createOrder(customerId, body) {
  const idempotencyKey = reqString(body, 'idempotency_key', '요청 키', { max: 64, pattern: KEY_RE, patternMsg: '요청 키 형식이 올바르지 않습니다' });
  const addressId = reqInt(body?.address_id, '배송지ID', { min: 1, max: 2147483647 });
  const paymentMethod = oneOf(body?.payment_method, PAYMENT_METHODS, '결제수단');
  const requestNote = optString(body, 'request_note', '요청사항', { max: 200 });
  const expectedFinal = reqInt(body?.expected_final_amount, '확인한 최종결제금액', { min: 0 });

  // 이미 처리된 결제 요청이면 재계산 없이 기존 주문 반환 (연타·재전송)
  const existing = await repo.findOrderIdByIdempotencyKey(pool, customerId, idempotencyKey);
  if (existing) return { created: false, order: await getCustomerOrder(customerId, existing) };

  const result = await withTransaction(async (client) => {
    const address = await repo.findAddressForShare(client, addressId);
    if (!address) throw notFound('배송지를 찾을 수 없습니다');
    if (address.customer_id !== customerId) throw forbidden('본인 배송지로만 주문할 수 있습니다');

    const cmp = await comparePrices(client, body?.restaurant_id, body?.items);
    if (cmp.final_amount !== expectedFinal) {
      throw conflict('가격 정보가 변경되었습니다. 새 금액을 확인한 뒤 다시 결제해 주세요.', 'PRICE_CHANGED', {
        expected_final_amount: expectedFinal,
        preview: cmp,
      });
    }

    const orderId = await repo.insertOrderIfAbsent(client, {
      customer_id: customerId,
      restaurant_id: cmp.restaurant_id,
      address_id: address.address_id,
      payment_method: paymentMethod,
      menu_amount: cmp.ours.menu_amount,
      delivery_tip: cmp.ours.delivery_tip,
      final_amount: cmp.final_amount,
      commission_rate: COMMISSION_RATE_PERCENT,
      commission_amount: commissionAmount(cmp.ours.menu_amount, COMMISSION_RATE_PERCENT),
      request_note: requestNote,
      delivery_address: address.address,
      delivery_address_detail: address.address_detail,
      recipient_phone: address.recipient_phone,
      idempotency_key: idempotencyKey,
    });
    if (!orderId) {
      // 동시에 들어온 같은 키 요청이 먼저 커밋됨 → 이 트랜잭션은 아무것도 만들지 않는다
      return { created: false, orderId: await repo.findOrderIdByIdempotencyKey(client, customerId, idempotencyKey) };
    }
    await repo.insertOrderItems(client, orderId, cmp.items);
    await repo.insertGuarantee(client, orderId, cmp); // 할인 0원이어도 1건
    return { created: true, orderId };
  });
  return { created: result.created, order: await getCustomerOrder(customerId, result.orderId) };
}

export async function listCustomerOrders(customerId) {
  return repo.listCustomerOrders(pool, customerId);
}

async function orderDetail(order) {
  const [items, guarantee, review] = await Promise.all([
    repo.findOrderItems(pool, order.order_id),
    repo.findGuarantee(pool, order.order_id),
    repo.findReview(pool, order.order_id),
  ]);
  const { owner_id: _o, ...rest } = order;
  return { ...rest, items, guarantee, review };
}

export async function getCustomerOrder(customerId, orderId) {
  const order = await repo.findOrder(pool, orderId);
  if (!order) throw notFound('주문을 찾을 수 없습니다');
  if (order.customer_id !== customerId) throw forbidden('본인 주문만 조회할 수 있습니다');
  return orderDetail(order);
}

// ===== 점주 =====
export async function listOwnerOrders(ownerId, q) {
  const status = q.status ? oneOf(q.status, Object.values(ORDER_STATUS), '주문상태') : null;
  const restaurantId = q.restaurant_id ? reqInt(q.restaurant_id, '음식점ID', { min: 1, max: 2147483647 }) : null;
  const orders = await repo.listOwnerOrders(pool, ownerId, { status, restaurantId });
  return Promise.all(orders.map(async (o) => ({ ...o, items: await repo.findOrderItems(pool, o.order_id) })));
}

async function lockOwnedOrder(client, ownerId, orderId) {
  const order = await repo.lockOrder(client, orderId);
  if (!order) throw notFound('주문을 찾을 수 없습니다');
  if (order.owner_id !== ownerId) throw forbidden('본인 음식점 주문만 처리할 수 있습니다');
  return order;
}

function assertStatus(order, expected, action) {
  if (order.order_status !== expected) {
    throw conflict(`'${order.order_status}' 상태의 주문은 ${action}할 수 없습니다 ('${expected}' 상태에서만 가능)`, 'INVALID_TRANSITION');
  }
}

async function ownerDetail(orderId) {
  const order = await repo.findOrder(pool, orderId);
  return orderDetail(order);
}

/** 접수: 결제완료 → 조리중 */
export async function acceptOrder(ownerId, orderId) {
  await withTransaction(async (client) => {
    const order = await lockOwnedOrder(client, ownerId, orderId);
    assertStatus(order, ORDER_STATUS.PAID, '접수');
    await client.query(`UPDATE orders SET order_status = '조리중' WHERE order_id = $1`, [orderId]);
  });
  return ownerDetail(orderId);
}

/** 거절: 결제완료에서만, 사유 필수 → 거절 + 결제취소 */
export async function rejectOrder(ownerId, orderId, body) {
  const reason = reqString(body, 'reject_reason', '거절사유', { max: 200 });
  await withTransaction(async (client) => {
    const order = await lockOwnedOrder(client, ownerId, orderId);
    assertStatus(order, ORDER_STATUS.PAID, '거절');
    await client.query(
      `UPDATE orders SET order_status = '거절', payment_status = '결제취소', reject_reason = $2 WHERE order_id = $1`,
      [orderId, reason],
    );
  });
  return ownerDetail(orderId);
}

/** 조리완료: 조리중 → 조리완료 + 배달 1건 생성(배차대기, 라이더 NULL, 배달료 고정) — 같은 트랜잭션 */
export async function markCooked(ownerId, orderId) {
  await withTransaction(async (client) => {
    const order = await lockOwnedOrder(client, ownerId, orderId);
    assertStatus(order, ORDER_STATUS.COOKING, '조리완료 처리');
    await client.query(`UPDATE orders SET order_status = '조리완료' WHERE order_id = $1`, [orderId]);
    await client.query('INSERT INTO deliveries (order_id, delivery_fee) VALUES ($1, $2)', [orderId, DELIVERY_FEE]);
  });
  return ownerDetail(orderId);
}

// ===== 리뷰 =====
export async function createReview(customerId, orderId, body) {
  const rating = reqInt(body?.rating, '평점', { min: 1, max: 5 });
  const content = optString(body, 'content', '내용', { max: 2000 });
  return withTransaction(async (client) => {
    const order = await repo.lockOrder(client, orderId);
    if (!order) throw notFound('주문을 찾을 수 없습니다');
    if (order.customer_id !== customerId) throw forbidden('본인 주문에만 리뷰를 작성할 수 있습니다');
    if (order.order_status !== ORDER_STATUS.DELIVERED) throw conflict('배달완료된 주문에만 리뷰를 작성할 수 있습니다', 'REVIEW_NOT_ALLOWED');
    if (await repo.findReview(client, orderId)) throw conflict('이미 리뷰를 작성한 주문입니다', 'DUPLICATE');
    const { rows } = await client.query(
      'INSERT INTO reviews (order_id, rating, content) VALUES ($1, $2, $3) RETURNING review_id, order_id, rating, content, created_at',
      [orderId, rating, content],
    );
    return rows[0];
  });
}
