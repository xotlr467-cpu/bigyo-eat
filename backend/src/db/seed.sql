-- 비교잇 시연 데이터 (업무분석서 F01~F06 샘플 + 가격 비교 시나리오용 음식점 302)
-- 모든 계정의 비밀번호: password123 (bcrypt 해시 저장)
-- 정산(4001, 5001)은 시드에 넣지 않는다. 관리자가 10월 정산을 실행하면 해당 ID로 생성된다 (SPEC §11 시나리오 8).

SET client_encoding = 'UTF8';
BEGIN;

-- 고객 101 김고객, 102 박고객(권한 검사용)
INSERT INTO customers (customer_id, name, password_hash, phone, email) OVERRIDING SYSTEM VALUE VALUES
  (101, '김고객', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-1111-0101', 'customer@bigyo.eat'),
  (102, '박고객', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-1111-0102', 'customer2@bigyo.eat');

-- 배송지 601
INSERT INTO addresses (address_id, customer_id, address, address_detail, recipient_phone) OVERRIDING SYSTEM VALUE VALUES
  (601, 101, '서울시 성북구 예시로 1', '101호', '010-1111-0101'),
  (602, 102, '서울시 성북구 삼선교로 16길 116', '한성대 상상관', '010-1111-0102');

-- 점주 201 (한성분식), 202 (비교치킨)
INSERT INTO owners (owner_id, name, password_hash, phone, business_registration_number) OVERRIDING SYSTEM VALUE VALUES
  (201, '한점주', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-2222-0201', '123-45-67890'),
  (202, '최점주', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-2222-0202', '234-56-78901');

-- 라이더 501 이라이더, 502 정라이더
INSERT INTO riders (rider_id, name, password_hash, phone, transport_mode, status) OVERRIDING SYSTEM VALUE VALUES
  (501, '이라이더', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-5555-0501', '오토바이', '활동중'),
  (502, '정라이더', '$2b$10$vDIP7w42HpnOjUOeHiogauZts5jWEIOaCdObh.oKBwPz/AzdpMnLy', '010-5555-0502', '자전거', '활동중');

-- 음식점 301 한성분식 (F01), 302 비교치킨 (시나리오 2~5)
INSERT INTO restaurants (restaurant_id, owner_id, name, category, address, delivery_tip, image_path) OVERRIDING SYSTEM VALUE VALUES
  (301, 201, '한성분식', '분식', '서울시 성북구 삼선교로 16길 100', 3000, NULL),
  (302, 202, '비교치킨', '치킨', '서울시 성북구 보문로 20', 2500, NULL);

INSERT INTO menus (menu_id, restaurant_id, name, price, image_path) OVERRIDING SYSTEM VALUE VALUES
  (401, 301, '제육덮밥', 9000, NULL),
  (402, 301, '만두', 5000, NULL),
  (403, 302, '후라이드치킨', 25000, NULL),
  (404, 302, '양념치킨', 25500, NULL),
  (405, 302, '감자튀김', 3000, NULL),
  (406, 302, '콜라', 2000, NULL);

-- 타 플랫폼
INSERT INTO other_platforms (platform_id, platform_name) OVERRIDING SYSTEM VALUE VALUES
  (1, '플랫폼 A'),
  (2, '플랫폼 B');

-- 타플랫폼입점정보 (타사배달팁)
INSERT INTO platform_listings (restaurant_id, platform_id, delivery_tip) VALUES
  (301, 1, 2000), (301, 2, 1500),
  (302, 1, 2500), (302, 2, 3000);

-- 타플랫폼메뉴가격
INSERT INTO platform_menu_prices (menu_id, platform_id, price, updated_at) VALUES
  (401, 1, 8500, '2026-10-13 00:00:00'), (401, 2, 9000, '2026-10-13 00:00:00'),
  (402, 1, 5500, '2026-10-13 00:00:00'), (402, 2, 5500, '2026-10-13 00:00:00'),
  -- 후라이드 1마리: 당사 27,500 / A 25,000 / B 26,000 → 10.00% 경계, 보장 적용
  (403, 1, 22500, '2026-10-13 00:00:00'), (403, 2, 23000, '2026-10-13 00:00:00'),
  -- 양념 1마리: 당사 28,000 / A 24,500 / B 26,000 → 14.29%, 보장 제외
  (404, 1, 22000, '2026-10-13 00:00:00'), (404, 2, 23000, '2026-10-13 00:00:00'),
  -- 감자튀김 1개: 당사 5,500 / A 6,500 / B 7,500 → 당사최저가
  (405, 1, 4000, '2026-10-13 00:00:00'), (405, 2, 4500, '2026-10-13 00:00:00');
  -- 콜라(406)는 타사 가격 없음 → 콜라만 담으면 비교가능플랫폼없음

-- F02 주문 1001 (2026-10-13 12:00, 배달 완료, 미정산)
INSERT INTO orders (order_id, customer_id, restaurant_id, address_id, restaurant_settlement_id, ordered_at,
  order_status, payment_status, payment_method, menu_amount, delivery_tip, final_amount,
  commission_rate, commission_amount, request_note, reject_reason,
  delivery_address, delivery_address_detail, recipient_phone, idempotency_key) OVERRIDING SYSTEM VALUE VALUES
  (1001, 101, 301, 601, NULL, '2026-10-13 12:00:00',
   '배달완료', '결제완료', '카드', 23000, 3000, 24500,
   10.00, 2300, NULL, NULL,
   '서울시 성북구 예시로 1', '101호', '010-1111-0101', 'seed-order-1001');

INSERT INTO order_items (order_id, menu_id, quantity, unit_price) VALUES
  (1001, 401, 2, 9000),
  (1001, 402, 1, 5000);

-- F03 보장내역 2001
INSERT INTO price_guarantees (guarantee_id, order_id, compared_platform_id, compared_at, our_amount,
  other_lowest_amount, price_diff_rate, guarantee_amount, is_guaranteed, no_guarantee_reason) OVERRIDING SYSTEM VALUE VALUES
  (2001, 1001, 1, '2026-10-13 12:00:00', 26000, 24500, 6.12, 1500, TRUE, NULL);

-- F04 배달 3001 (라이더 501, 2026-10-13 12:35 완료, 배달료 3,000)
INSERT INTO deliveries (delivery_id, order_id, rider_id, rider_settlement_id, delivery_status, completed_at, delivery_fee) OVERRIDING SYSTEM VALUE VALUES
  (3001, 1001, 501, NULL, '배달완료', '2026-10-13 12:35:00', 3000);

-- IDENTITY 다음 값 맞추기
SELECT setval(pg_get_serial_sequence('customers', 'customer_id'), 102);
SELECT setval(pg_get_serial_sequence('addresses', 'address_id'), 602);
SELECT setval(pg_get_serial_sequence('owners', 'owner_id'), 202);
SELECT setval(pg_get_serial_sequence('riders', 'rider_id'), 502);
SELECT setval(pg_get_serial_sequence('restaurants', 'restaurant_id'), 302);
SELECT setval(pg_get_serial_sequence('menus', 'menu_id'), 406);
SELECT setval(pg_get_serial_sequence('other_platforms', 'platform_id'), 2);
SELECT setval(pg_get_serial_sequence('orders', 'order_id'), 1001);
SELECT setval(pg_get_serial_sequence('price_guarantees', 'guarantee_id'), 2001);
SELECT setval(pg_get_serial_sequence('deliveries', 'delivery_id'), 3001);
SELECT setval(pg_get_serial_sequence('restaurant_settlements', 'settlement_id'), 4001, false);
SELECT setval(pg_get_serial_sequence('rider_settlements', 'settlement_id'), 5001, false);
SELECT setval(pg_get_serial_sequence('reviews', 'review_id'), 7001, false);
SELECT setval(pg_get_serial_sequence('delivery_locations', 'location_id'), 8001, false);

COMMIT;
