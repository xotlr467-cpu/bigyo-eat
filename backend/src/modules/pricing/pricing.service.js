// B05 가격 비교 (미리보기와 주문 확정이 같은 함수 comparePrices 를 호출) + 관리자 가격 데이터 관리
import { MAX_QUANTITY } from '../../constants/index.js';
import { pool, query, withTransaction } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../utils/http-error.js';
import { reqInt, reqString } from '../../utils/validate.js';
import { computeComparison } from './price-guarantee.js';
import * as repo from './pricing.repository.js';

/** 장바구니 입력 검증·정규화: 양의 정수 수량, 같은 메뉴는 합산 */
export function normalizeCart(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw badRequest('장바구니가 비어 있습니다');
  if (rawItems.length > 50) throw badRequest('메뉴 종류가 너무 많습니다');
  const merged = new Map();
  for (const it of rawItems) {
    const menuId = reqInt(it?.menu_id, '메뉴ID', { min: 1, max: 2147483647 });
    const qty = reqInt(it?.quantity, '수량', { min: 1, max: MAX_QUANTITY });
    merged.set(menuId, (merged.get(menuId) || 0) + qty);
  }
  const items = [...merged.entries()].map(([menu_id, quantity]) => {
    if (quantity > MAX_QUANTITY) throw badRequest(`수량은 ${MAX_QUANTITY} 이하여야 합니다`);
    return { menu_id, quantity };
  });
  return items.sort((a, b) => a.menu_id - b.menu_id);
}

/**
 * 가격 비교 실행. db 는 pool(미리보기) 또는 주문 트랜잭션 client(확정).
 * @returns 플랫폼별 총액, 최저 플랫폼, 차이율, 보장 판정, 최종결제금액
 */
export async function comparePrices(db, restaurantIdRaw, rawItems) {
  const restaurantId = reqInt(restaurantIdRaw, '음식점ID', { min: 1, max: 2147483647 });
  const items = normalizeCart(rawItems);
  const menuIds = items.map((i) => i.menu_id);
  const snap = await repo.loadComparisonSnapshot(db, restaurantId, menuIds);
  if (!snap.restaurant) throw notFound('음식점을 찾을 수 없습니다');
  if (snap.menus.length !== menuIds.length) {
    throw badRequest('주문할 메뉴는 모두 같은 음식점의 메뉴여야 합니다 (존재하지 않는 메뉴 포함)');
  }
  const restaurant = snap.restaurant;
  const result = computeComparison({
    items,
    menus: new Map(snap.menus.map((m) => [m.menu_id, m])),
    ourDeliveryTip: restaurant.delivery_tip,
    listings: snap.listings,
    otherPrices: new Map(snap.prices.map((p) => [`${p.menu_id}:${p.platform_id}`, p.price])),
  });
  return { restaurant_id: restaurantId, restaurant_name: restaurant.name, ...result };
}

export const preview = (body) => comparePrices(pool, body?.restaurant_id, body?.items);

// ===== 관리자: 타플랫폼 =====
export async function listPlatforms() {
  const { rows } = await query(
    `SELECT p.platform_id, p.platform_name,
       (SELECT COUNT(*)::int FROM platform_listings pl WHERE pl.platform_id = p.platform_id) AS listing_count,
       (SELECT COUNT(*)::int FROM platform_menu_prices pmp WHERE pmp.platform_id = p.platform_id) AS menu_price_count
     FROM other_platforms p ORDER BY p.platform_id`,
  );
  return rows;
}

export async function createPlatform(body) {
  const name = reqString(body, 'platform_name', '플랫폼명', { max: 30 });
  const { rows } = await query('INSERT INTO other_platforms (platform_name) VALUES ($1) RETURNING platform_id, platform_name', [name]);
  return rows[0];
}

export async function updatePlatform(id, body) {
  const name = reqString(body, 'platform_name', '플랫폼명', { max: 30 });
  const { rows } = await query('UPDATE other_platforms SET platform_name = $2 WHERE platform_id = $1 RETURNING platform_id, platform_name', [id, name]);
  if (!rows[0]) throw notFound('플랫폼을 찾을 수 없습니다');
  return rows[0];
}

export async function deletePlatform(id) {
  await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT EXISTS (SELECT 1 FROM price_guarantees WHERE compared_platform_id = $1) AS used', [id]);
    if (rows[0].used) throw conflict('보장내역에 기록된 플랫폼은 삭제할 수 없습니다', 'PLATFORM_IN_USE');
    await client.query('DELETE FROM platform_menu_prices WHERE platform_id = $1', [id]);
    await client.query('DELETE FROM platform_listings WHERE platform_id = $1', [id]);
    const del = await client.query('DELETE FROM other_platforms WHERE platform_id = $1', [id]);
    if (!del.rowCount) throw notFound('플랫폼을 찾을 수 없습니다');
  });
}

// ===== 관리자: 입점정보 =====
export async function listListings(platformId) {
  const { rows } = await query(
    `SELECT pl.restaurant_id, r.name AS restaurant_name, pl.platform_id, pl.delivery_tip, r.delivery_tip AS our_delivery_tip
     FROM platform_listings pl JOIN restaurants r ON r.restaurant_id = pl.restaurant_id
     WHERE pl.platform_id = $1 ORDER BY pl.restaurant_id`,
    [platformId],
  );
  return rows;
}

export async function upsertListing(platformId, body) {
  const restaurantId = reqInt(body?.restaurant_id, '음식점ID', { min: 1, max: 2147483647 });
  const tip = reqInt(body?.delivery_tip, '타사배달팁', { min: 0, max: 1_000_000 });
  const { rows } = await query(
    `INSERT INTO platform_listings (restaurant_id, platform_id, delivery_tip) VALUES ($1, $2, $3)
     ON CONFLICT (restaurant_id, platform_id) DO UPDATE SET delivery_tip = EXCLUDED.delivery_tip
     RETURNING restaurant_id, platform_id, delivery_tip`,
    [restaurantId, platformId, tip],
  );
  return rows[0];
}

export async function deleteListing(platformId, restaurantId) {
  await withTransaction(async (client) => {
    // 입점 해제 시 해당 음식점 메뉴의 그 플랫폼 가격도 함께 삭제 (입점 없는 가격 금지)
    await client.query(
      'DELETE FROM platform_menu_prices WHERE platform_id = $1 AND menu_id IN (SELECT menu_id FROM menus WHERE restaurant_id = $2)',
      [platformId, restaurantId],
    );
    const del = await client.query('DELETE FROM platform_listings WHERE platform_id = $1 AND restaurant_id = $2', [platformId, restaurantId]);
    if (!del.rowCount) throw notFound('입점정보를 찾을 수 없습니다');
  });
}

// ===== 관리자: 메뉴가격 =====
export async function listMenuPrices(restaurantIdRaw) {
  const restaurantId = reqInt(restaurantIdRaw, '음식점ID', { min: 1, max: 2147483647 });
  const [{ rows: menus }, { rows: listings }, { rows: prices }] = await Promise.all([
    query('SELECT menu_id, name, price FROM menus WHERE restaurant_id = $1 ORDER BY menu_id', [restaurantId]),
    query(
      `SELECT pl.platform_id, p.platform_name, pl.delivery_tip FROM platform_listings pl
       JOIN other_platforms p ON p.platform_id = pl.platform_id WHERE pl.restaurant_id = $1 ORDER BY pl.platform_id`,
      [restaurantId],
    ),
    query(
      `SELECT pmp.menu_id, pmp.platform_id, pmp.price, pmp.updated_at FROM platform_menu_prices pmp
       JOIN menus m ON m.menu_id = pmp.menu_id WHERE m.restaurant_id = $1`,
      [restaurantId],
    ),
  ]);
  return { restaurant_id: restaurantId, menus, listings, prices };
}

export async function upsertMenuPrice(body) {
  const menuId = reqInt(body?.menu_id, '메뉴ID', { min: 1, max: 2147483647 });
  const platformId = reqInt(body?.platform_id, '플랫폼ID', { min: 1, max: 2147483647 });
  const price = reqInt(body?.price, '판매가격', { min: 0, max: 10_000_000 });
  // 메뉴의 음식점이 해당 플랫폼에 입점했는지 확인 (테이블 정의서 비고)
  const { rows: chk } = await query(
    `SELECT m.menu_id, EXISTS (SELECT 1 FROM platform_listings pl WHERE pl.restaurant_id = m.restaurant_id AND pl.platform_id = $2) AS listed
     FROM menus m WHERE m.menu_id = $1`,
    [menuId, platformId],
  );
  if (!chk[0]) throw notFound('메뉴를 찾을 수 없습니다');
  if (!chk[0].listed) throw conflict('음식점이 입점하지 않은 플랫폼에는 메뉴가격을 등록할 수 없습니다', 'NOT_LISTED');
  const { rows } = await query(
    `INSERT INTO platform_menu_prices (menu_id, platform_id, price, updated_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (menu_id, platform_id) DO UPDATE SET price = EXCLUDED.price, updated_at = CURRENT_TIMESTAMP
     RETURNING menu_id, platform_id, price, updated_at`,
    [menuId, platformId, price],
  );
  return rows[0];
}

export async function deleteMenuPrice(menuId, platformId) {
  const del = await query('DELETE FROM platform_menu_prices WHERE menu_id = $1 AND platform_id = $2', [menuId, platformId]);
  if (!del.rowCount) throw notFound('메뉴가격을 찾을 수 없습니다');
}

// ===== 관리자: 보장 내역 =====
export async function listGuarantees() {
  const { rows } = await query(
    `SELECT g.guarantee_id, g.order_id, g.compared_platform_id, p.platform_name AS compared_platform_name, g.compared_at,
       g.our_amount, g.other_lowest_amount, g.price_diff_rate, g.guarantee_amount, g.is_guaranteed, g.no_guarantee_reason,
       o.final_amount, o.order_status, r.name AS restaurant_name
     FROM price_guarantees g
     JOIN orders o ON o.order_id = g.order_id
     JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     LEFT JOIN other_platforms p ON p.platform_id = g.compared_platform_id
     ORDER BY g.guarantee_id DESC`,
  );
  const summary = rows.reduce(
    (s, g) => ({ count: s.count + 1, guaranteed_count: s.guaranteed_count + (g.is_guaranteed ? 1 : 0),
      guarantee_total: s.guarantee_total + (g.order_status === '거절' ? 0 : g.guarantee_amount) }),
    { count: 0, guaranteed_count: 0, guarantee_total: 0 },
  );
  return { summary, guarantees: rows };
}
