// B08 배차·배달·GPS (SPEC §7.4)
import { DELIVERY_STATUS, RIDER_STATUS } from '../../constants/index.js';
import { pool, query, withTransaction } from '../../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../../utils/http-error.js';
import * as repo from './delivery.repository.js';

const LOCATION_VISIBLE = [DELIVERY_STATUS.ASSIGNED, DELIVERY_STATUS.DELIVERING];

const toNum = (v) => (v === null || v === undefined ? null : Number(v));
function present(d) {
  if (!d) return d;
  const { latitude, longitude, location_updated_at, ...rest } = d;
  return {
    ...rest,
    location: latitude == null ? null : { latitude: toNum(latitude), longitude: toNum(longitude), updated_at: location_updated_at },
  };
}

export async function listAvailable() {
  return repo.listAvailable(pool);
}

export async function listMine(riderId) {
  return (await repo.listMine(pool, riderId)).map(present);
}

/** 수락: 활동중 라이더만, 배차대기 + rider_id IS NULL 일 때 한 명만 성공 */
export async function acceptDelivery(riderId, deliveryId) {
  const status = await repo.findRiderStatus(pool, riderId);
  if (status !== RIDER_STATUS.ACTIVE) throw conflict('활동중 상태의 라이더만 배차를 수락할 수 있습니다', 'RIDER_INACTIVE');
  const ok = await repo.claimDelivery(pool, deliveryId, riderId);
  if (!ok) {
    const d = await repo.findDelivery(pool, deliveryId);
    if (!d) throw notFound('배달을 찾을 수 없습니다');
    throw conflict('이미 다른 라이더가 수락했거나 배차대기 상태가 아닙니다', 'ALREADY_ASSIGNED');
  }
  return present(await repo.findDelivery(pool, deliveryId));
}

async function lockAssigned(client, riderId, deliveryId) {
  const d = await repo.lockDelivery(client, deliveryId);
  if (!d) throw notFound('배달을 찾을 수 없습니다');
  if (d.rider_id !== riderId) throw forbidden('담당 라이더만 처리할 수 있습니다');
  return d;
}

/** 픽업: 배달 배차완료→배달중, 주문 조리완료→배달중 (한 트랜잭션) */
export async function pickup(riderId, deliveryId) {
  await withTransaction(async (client) => {
    const d = await lockAssigned(client, riderId, deliveryId);
    if (d.delivery_status !== DELIVERY_STATUS.ASSIGNED) {
      throw conflict(`'${d.delivery_status}' 상태에서는 픽업할 수 없습니다 ('배차완료' 상태에서만 가능)`, 'INVALID_TRANSITION');
    }
    await client.query(`UPDATE deliveries SET delivery_status = '배달중' WHERE delivery_id = $1`, [deliveryId]);
    const o = await client.query(`UPDATE orders SET order_status = '배달중' WHERE order_id = $1 AND order_status = '조리완료'`, [d.order_id]);
    if (o.rowCount !== 1) throw conflict('주문 상태가 조리완료가 아니어서 픽업할 수 없습니다', 'INVALID_TRANSITION');
  });
  return present(await repo.findDelivery(pool, deliveryId));
}

/** 전달: 배달 배달중→배달완료(완료일시 기록), 주문 배달중→배달완료 (한 트랜잭션) */
export async function complete(riderId, deliveryId) {
  await withTransaction(async (client) => {
    const d = await lockAssigned(client, riderId, deliveryId);
    if (d.delivery_status !== DELIVERY_STATUS.DELIVERING) {
      throw conflict(`'${d.delivery_status}' 상태에서는 배달완료 처리할 수 없습니다 ('배달중' 상태에서만 가능)`, 'INVALID_TRANSITION');
    }
    await client.query(
      `UPDATE deliveries SET delivery_status = '배달완료', completed_at = CURRENT_TIMESTAMP WHERE delivery_id = $1`,
      [deliveryId],
    );
    const o = await client.query(`UPDATE orders SET order_status = '배달완료' WHERE order_id = $1 AND order_status = '배달중'`, [d.order_id]);
    if (o.rowCount !== 1) throw conflict('주문 상태가 배달중이 아니어서 완료할 수 없습니다', 'INVALID_TRANSITION');
  });
  return present(await repo.findDelivery(pool, deliveryId));
}

function coord(value, label, min, max) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw badRequest(`${label}는 숫자여야 합니다`);
  if (n < min || n > max) throw badRequest(`${label}는 ${min} ~ ${max} 범위여야 합니다`);
  return Math.round(n * 1e7) / 1e7; // NUMERIC(10,7)
}

/** GPS 전송: 담당 라이더 + 배차완료·배달중일 때만 upsert, 배달완료 이후 거절 */
export async function updateLocation(riderId, deliveryId, body) {
  const lat = coord(body?.latitude, '위도', -90, 90);
  const lng = coord(body?.longitude, '경도', -180, 180);
  // 배달 행을 잠근 채 담당·상태를 확인하고 upsert → 동시에 배달완료 처리되면 완료 후 좌표가 저장되지 않음
  const row = await withTransaction(async (client) => {
    const d = await lockAssigned(client, riderId, deliveryId);
    if (!LOCATION_VISIBLE.includes(d.delivery_status)) {
      throw conflict(`'${d.delivery_status}' 상태에서는 위치를 전송할 수 없습니다 (배차완료·배달중만 가능)`, 'LOCATION_NOT_ALLOWED');
    }
    return repo.upsertLocation(client, deliveryId, lat, lng);
  });
  return { delivery_id: row.delivery_id, latitude: toNum(row.latitude), longitude: toNum(row.longitude), updated_at: row.updated_at };
}

async function ownedOrderDelivery(customerId, orderId) {
  const row = await repo.findOrderDelivery(pool, orderId);
  if (!row) throw notFound('주문을 찾을 수 없습니다');
  if (row.customer_id !== customerId) throw forbidden('본인 주문만 조회할 수 있습니다');
  return row;
}

/** 고객: 주문의 배달 상태 */
export async function getOrderDelivery(customerId, orderId) {
  const row = await ownedOrderDelivery(customerId, orderId);
  return {
    order_id: row.order_id,
    order_status: row.order_status,
    delivery_id: row.delivery_id,
    delivery_status: row.delivery_status,
    completed_at: row.completed_at,
    rider_name: row.rider_name,
    rider_transport_mode: row.rider_transport_mode,
    location_available: LOCATION_VISIBLE.includes(row.delivery_status),
  };
}

/** 고객: 라이더 현재 위치 — 본인 주문, 배차완료·배달중일 때만 */
export async function getOrderLocation(customerId, orderId) {
  const row = await ownedOrderDelivery(customerId, orderId);
  if (!row.delivery_id || !LOCATION_VISIBLE.includes(row.delivery_status)) {
    throw conflict('라이더 위치는 배차완료·배달중 상태에서만 조회할 수 있습니다', 'LOCATION_UNAVAILABLE', {
      delivery_status: row.delivery_status ?? null,
    });
  }
  const { rows } = await query('SELECT CURRENT_TIMESTAMP::timestamp AS now');
  return {
    order_id: row.order_id,
    delivery_id: row.delivery_id,
    delivery_status: row.delivery_status,
    rider_name: row.rider_name,
    location: row.latitude == null ? null : {
      latitude: toNum(row.latitude), longitude: toNum(row.longitude), updated_at: row.location_updated_at,
    },
    server_time: rows[0].now,
  };
}
