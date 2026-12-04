// 음식점·메뉴·리뷰 조회 SQL
import { query } from '../../db/pool.js';

const RESTAURANT_COLS = `r.restaurant_id, r.owner_id, r.name, r.category, r.address, r.delivery_tip, r.image_path`;
const RATING_COLS = `
  (SELECT ROUND(AVG(v.rating)::numeric, 1) FROM reviews v JOIN orders o ON o.order_id = v.order_id
    WHERE o.restaurant_id = r.restaurant_id) AS avg_rating,
  (SELECT COUNT(*)::int FROM reviews v JOIN orders o ON o.order_id = v.order_id
    WHERE o.restaurant_id = r.restaurant_id) AS review_count`;

export async function listRestaurants({ category, q }) {
  const params = [];
  const where = [];
  if (category) { params.push(category); where.push(`r.category = $${params.length}`); }
  if (q) { params.push(`%${q}%`); where.push(`(r.name ILIKE $${params.length} OR r.category ILIKE $${params.length})`); }
  const { rows } = await query(
    `SELECT ${RESTAURANT_COLS}, ${RATING_COLS},
       (SELECT MIN(price) FROM menus m WHERE m.restaurant_id = r.restaurant_id) AS min_menu_price,
       (SELECT COUNT(*)::int FROM platform_listings pl WHERE pl.restaurant_id = r.restaurant_id) AS listed_platform_count
     FROM restaurants r ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY r.restaurant_id`,
    params,
  );
  return rows;
}

export async function listCategories() {
  const { rows } = await query('SELECT DISTINCT category FROM restaurants ORDER BY category');
  return rows.map((r) => r.category);
}

export async function findRestaurant(id) {
  const { rows } = await query(`SELECT ${RESTAURANT_COLS}, ${RATING_COLS} FROM restaurants r WHERE r.restaurant_id = $1`, [id]);
  return rows[0];
}

export async function listMenus(restaurantId) {
  const { rows } = await query(
    `SELECT m.menu_id, m.restaurant_id, m.name, m.price, m.image_path,
       EXISTS (SELECT 1 FROM order_items oi WHERE oi.menu_id = m.menu_id) AS used_in_orders
     FROM menus m WHERE m.restaurant_id = $1 ORDER BY m.menu_id`,
    [restaurantId],
  );
  return rows;
}

export async function findMenu(menuId) {
  const { rows } = await query('SELECT menu_id, restaurant_id, name, price, image_path FROM menus WHERE menu_id = $1', [menuId]);
  return rows[0];
}

export async function listReviews(restaurantId) {
  // 리뷰 → 주문 → 음식점 조인 (SPEC §7.5)
  const { rows } = await query(
    `SELECT v.review_id, v.order_id, v.rating, v.content, v.created_at, c.name AS customer_name,
       (SELECT string_agg(m.name || ' x' || oi.quantity, ', ' ORDER BY m.menu_id)
          FROM order_items oi JOIN menus m ON m.menu_id = oi.menu_id WHERE oi.order_id = o.order_id) AS items_summary
     FROM reviews v
     JOIN orders o ON o.order_id = v.order_id
     JOIN customers c ON c.customer_id = o.customer_id
     WHERE o.restaurant_id = $1
     ORDER BY v.created_at DESC, v.review_id DESC`,
    [restaurantId],
  );
  return rows;
}

export async function listOwnerRestaurants(ownerId) {
  const { rows } = await query(`SELECT ${RESTAURANT_COLS}, ${RATING_COLS} FROM restaurants r WHERE r.owner_id = $1 ORDER BY r.restaurant_id`, [ownerId]);
  return rows;
}

export async function insertRestaurant(ownerId, r) {
  const { rows } = await query(
    `INSERT INTO restaurants (owner_id, name, category, address, delivery_tip, image_path)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING restaurant_id`,
    [ownerId, r.name, r.category, r.address, r.delivery_tip, r.image_path ?? null],
  );
  return rows[0].restaurant_id;
}

export async function updateRestaurant(id, fields) {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (!entries.length) return;
  const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
  await query(`UPDATE restaurants SET ${sets} WHERE restaurant_id = $1`, [id, ...entries.map(([, v]) => v)]);
}

export async function insertMenu(restaurantId, m) {
  const { rows } = await query(
    `INSERT INTO menus (restaurant_id, name, price, image_path) VALUES ($1, $2, $3, $4)
     RETURNING menu_id, restaurant_id, name, price, image_path`,
    [restaurantId, m.name, m.price, m.image_path ?? null],
  );
  return rows[0];
}

export async function updateMenu(menuId, fields) {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (entries.length) {
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    await query(`UPDATE menus SET ${sets} WHERE menu_id = $1`, [menuId, ...entries.map(([, v]) => v)]);
  }
  return findMenu(menuId);
}

export async function isMenuReferenced(client, menuId) {
  const { rows } = await client.query('SELECT EXISTS (SELECT 1 FROM order_items WHERE menu_id = $1) AS used', [menuId]);
  return rows[0].used;
}
