// 음식점·메뉴 업무 규칙 (점주는 본인 음식점만)
import { withTransaction } from '../../db/pool.js';
import { removeUpload } from '../../middlewares/upload.js';
import { conflict, forbidden, notFound } from '../../utils/http-error.js';
import { reqInt, reqString } from '../../utils/validate.js';
import * as repo from './restaurant.repository.js';

export async function listRestaurants(queryParams) {
  const category = typeof queryParams.category === 'string' && queryParams.category ? queryParams.category : null;
  const q = typeof queryParams.q === 'string' && queryParams.q.trim() ? queryParams.q.trim().slice(0, 50) : null;
  const [restaurants, categories] = await Promise.all([repo.listRestaurants({ category, q }), repo.listCategories()]);
  return { restaurants, categories };
}

export async function getRestaurant(id) {
  const r = await repo.findRestaurant(id);
  if (!r) throw notFound('음식점을 찾을 수 없습니다');
  const menus = await repo.listMenus(id);
  return { ...r, menus: menus.map(({ used_in_orders: _u, ...m }) => m) };
}

export async function listReviews(id) {
  if (!(await repo.findRestaurant(id))) throw notFound('음식점을 찾을 수 없습니다');
  return repo.listReviews(id);
}

/** 점주 본인 음식점인지 확인 */
export async function assertOwnRestaurant(ownerId, restaurantId) {
  const r = await repo.findRestaurant(restaurantId);
  if (!r) throw notFound('음식점을 찾을 수 없습니다');
  if (r.owner_id !== ownerId) throw forbidden('본인 음식점만 관리할 수 있습니다');
  return r;
}

export async function listOwnerRestaurants(ownerId) {
  const list = await repo.listOwnerRestaurants(ownerId);
  return Promise.all(list.map(async (r) => ({ ...r, menus: await repo.listMenus(r.restaurant_id) })));
}

function restaurantInput(body, partial) {
  const pick = (key, fn) => (partial && body?.[key] === undefined ? undefined : fn());
  return {
    name: pick('name', () => reqString(body, 'name', '상호명', { max: 50 })),
    category: pick('category', () => reqString(body, 'category', '카테고리', { max: 30 })),
    address: pick('address', () => reqString(body, 'address', '주소', { max: 200 })),
    delivery_tip: pick('delivery_tip', () => reqInt(body?.delivery_tip ?? (partial ? undefined : 0), '배달팁', { min: 0, max: 1_000_000 })),
  };
}

export async function createRestaurant(ownerId, body, imagePath) {
  try {
    const input = restaurantInput(body, false);
    const id = await repo.insertRestaurant(ownerId, { ...input, image_path: imagePath });
    return getRestaurant(id);
  } catch (e) {
    removeUpload(imagePath);
    throw e;
  }
}

export async function updateRestaurant(ownerId, restaurantId, body, imagePath) {
  try {
    const current = await assertOwnRestaurant(ownerId, restaurantId);
    const fields = restaurantInput(body, true);
    const removeImage = body?.remove_image === 'true' || body?.remove_image === true;
    if (imagePath) fields.image_path = imagePath;
    else if (removeImage) fields.image_path = null;
    await repo.updateRestaurant(restaurantId, fields);
    if ((imagePath || removeImage) && current.image_path) removeUpload(current.image_path);
    return getRestaurant(restaurantId);
  } catch (e) {
    removeUpload(imagePath);
    throw e;
  }
}

function menuInput(body, partial) {
  const pick = (key, fn) => (partial && body?.[key] === undefined ? undefined : fn());
  return {
    name: pick('name', () => reqString(body, 'name', '메뉴명', { max: 50 })),
    price: pick('price', () => reqInt(body?.price, '가격', { min: 0, max: 10_000_000 })),
  };
}

export async function createMenu(ownerId, restaurantId, body, imagePath) {
  try {
    await assertOwnRestaurant(ownerId, restaurantId);
    return await repo.insertMenu(restaurantId, { ...menuInput(body, false), image_path: imagePath });
  } catch (e) {
    removeUpload(imagePath);
    throw e;
  }
}

async function ownMenu(ownerId, restaurantId, menuId) {
  await assertOwnRestaurant(ownerId, restaurantId);
  const menu = await repo.findMenu(menuId);
  if (!menu || menu.restaurant_id !== restaurantId) throw notFound('메뉴를 찾을 수 없습니다');
  return menu;
}

export async function updateMenu(ownerId, restaurantId, menuId, body, imagePath) {
  try {
    const current = await ownMenu(ownerId, restaurantId, menuId);
    const fields = menuInput(body, true);
    const removeImage = body?.remove_image === 'true' || body?.remove_image === true;
    if (imagePath) fields.image_path = imagePath;
    else if (removeImage) fields.image_path = null;
    // 가격을 바꿔도 기존 주문의 주문단가는 order_items 에 복사돼 있어 영향 없음
    const updated = await repo.updateMenu(menuId, fields);
    if ((imagePath || removeImage) && current.image_path) removeUpload(current.image_path);
    return updated;
  } catch (e) {
    removeUpload(imagePath);
    throw e;
  }
}

export async function deleteMenu(ownerId, restaurantId, menuId) {
  const menu = await ownMenu(ownerId, restaurantId, menuId);
  await withTransaction(async (client) => {
    // SPEC §12: 주문에서 참조 중인 메뉴는 삭제 불가 → 409
    if (await repo.isMenuReferenced(client, menuId)) {
      throw conflict('주문에 포함된 메뉴는 삭제할 수 없습니다. 수정만 가능합니다.', 'MENU_IN_USE');
    }
    await client.query('DELETE FROM platform_menu_prices WHERE menu_id = $1', [menuId]);
    await client.query('DELETE FROM menus WHERE menu_id = $1', [menuId]);
  });
  removeUpload(menu.image_path);
}
