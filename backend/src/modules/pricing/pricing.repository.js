// 가격 비교 SQL. db 인자는 pool(미리보기) 또는 주문 트랜잭션 client(확정).

/**
 * 음식점·주문 메뉴·입점 플랫폼·타사 메뉴가격을 하나의 SQL 문(=하나의 스냅샷)으로 읽는다.
 * 미리보기와 주문 확정이 같은 조회를 사용한다.
 */
export async function loadComparisonSnapshot(db, restaurantId, menuIds) {
  const { rows } = await db.query(
    `WITH r AS (
       SELECT restaurant_id, name, delivery_tip FROM restaurants WHERE restaurant_id = $1
     ), m AS (
       SELECT menu_id, name, price FROM menus WHERE restaurant_id = $1 AND menu_id = ANY($2::int[])
     ), l AS (
       SELECT pl.platform_id, p.platform_name, pl.delivery_tip
       FROM platform_listings pl JOIN other_platforms p ON p.platform_id = pl.platform_id
       WHERE pl.restaurant_id = $1
     ), pr AS (
       SELECT pmp.menu_id, pmp.platform_id, pmp.price
       FROM platform_menu_prices pmp JOIN l ON l.platform_id = pmp.platform_id
       WHERE pmp.menu_id IN (SELECT menu_id FROM m)
     )
     SELECT
       (SELECT row_to_json(r) FROM r) AS restaurant,
       COALESCE((SELECT json_agg(m ORDER BY m.menu_id) FROM m), '[]'::json) AS menus,
       COALESCE((SELECT json_agg(l ORDER BY l.platform_id) FROM l), '[]'::json) AS listings,
       COALESCE((SELECT json_agg(pr) FROM pr), '[]'::json) AS prices`,
    [restaurantId, menuIds],
  );
  return rows[0];
}
