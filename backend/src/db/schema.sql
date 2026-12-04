-- 비교잇 (최저가 보장 배달 플랫폼) PostgreSQL 스키마
-- 근거: resource/테이블 정의서.docx (17개 테이블), resource/비교잇_ERD.png, SPEC.md §5
-- 테이블·컬럼명은 영문 snake_case (한글 대응표: backend/src/db/NAMING.md)
-- 생성 순서: ENUM → 회원 → 음식점/메뉴 → 타플랫폼 → 정산 → 주문 → 주문상세/보장/리뷰 → 배달 → 배달현재위치

SET client_encoding = 'UTF8';
SET client_min_messages = warning;

DROP TABLE IF EXISTS delivery_locations, deliveries, reviews, price_guarantees, order_items, orders,
  rider_settlements, restaurant_settlements, platform_menu_prices, platform_listings, other_platforms,
  menus, restaurants, riders, owners, addresses, customers CASCADE;
DROP FUNCTION IF EXISTS check_order_completeness() CASCADE;
DROP TYPE IF EXISTS order_status, payment_status, payment_method, delivery_status, payout_status,
  transport_mode, rider_status, no_guarantee_reason CASCADE;

-- ===== ENUM (SPEC §5.2) =====
CREATE TYPE order_status        AS ENUM ('결제완료', '조리중', '조리완료', '배달중', '배달완료', '거절');
CREATE TYPE payment_status      AS ENUM ('결제완료', '결제취소');
CREATE TYPE payment_method      AS ENUM ('카드', '계좌이체');
CREATE TYPE delivery_status     AS ENUM ('배차대기', '배차완료', '배달중', '배달완료');
CREATE TYPE payout_status       AS ENUM ('지급대기', '지급완료');
CREATE TYPE transport_mode      AS ENUM ('오토바이', '자전거', '도보');
CREATE TYPE rider_status        AS ENUM ('활동중', '비활동');
CREATE TYPE no_guarantee_reason AS ENUM ('당사최저가', '가격차이율10% 초과', '비교가능플랫폼없음');

-- ===== 회원 =====
-- 1. 고객
CREATE TABLE customers (
  customer_id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(30)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,
  email         VARCHAR(100) NOT NULL,
  CONSTRAINT uk_customers_email UNIQUE (email)
);

-- 2. 배송지
CREATE TABLE addresses (
  address_id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id     INTEGER      NOT NULL REFERENCES customers (customer_id),
  address         VARCHAR(200) NOT NULL,
  address_detail  VARCHAR(100) NOT NULL,
  recipient_phone VARCHAR(20)  NOT NULL
);
CREATE INDEX idx_addresses_customer ON addresses (customer_id);

-- 3. 점주
CREATE TABLE owners (
  owner_id                     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                         VARCHAR(30)  NOT NULL,
  password_hash                VARCHAR(255) NOT NULL,
  phone                        VARCHAR(20)  NOT NULL,
  business_registration_number VARCHAR(12)  NOT NULL,
  CONSTRAINT uk_owners_brn UNIQUE (business_registration_number),
  CONSTRAINT ck_owners_brn_format CHECK (business_registration_number ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$')
);

-- 4. 라이더
CREATE TABLE riders (
  rider_id       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           VARCHAR(30)    NOT NULL,
  password_hash  VARCHAR(255)   NOT NULL,
  phone          VARCHAR(20)    NOT NULL,
  transport_mode transport_mode NOT NULL,
  status         rider_status   NOT NULL DEFAULT '활동중',
  CONSTRAINT uk_riders_phone UNIQUE (phone)
);

-- ===== 음식점 =====
-- 5. 음식점
CREATE TABLE restaurants (
  restaurant_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id      INTEGER      NOT NULL REFERENCES owners (owner_id),
  name          VARCHAR(50)  NOT NULL,
  category      VARCHAR(30)  NOT NULL,
  address       VARCHAR(200) NOT NULL,
  delivery_tip  INTEGER      NOT NULL DEFAULT 0 CHECK (delivery_tip >= 0),
  image_path    VARCHAR(255) NULL
);
CREATE INDEX idx_restaurants_owner ON restaurants (owner_id);

-- 6. 메뉴
CREATE TABLE menus (
  menu_id       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id INTEGER      NOT NULL REFERENCES restaurants (restaurant_id),
  name          VARCHAR(50)  NOT NULL,
  price         INTEGER      NOT NULL CHECK (price >= 0),
  image_path    VARCHAR(255) NULL
);
CREATE INDEX idx_menus_restaurant ON menus (restaurant_id);

-- ===== 가격 비교 =====
-- 15. 타플랫폼
CREATE TABLE other_platforms (
  platform_id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform_name VARCHAR(30) NOT NULL,
  CONSTRAINT uk_other_platforms_name UNIQUE (platform_name)
);

-- 16. 타플랫폼입점정보
CREATE TABLE platform_listings (
  restaurant_id INTEGER NOT NULL REFERENCES restaurants (restaurant_id),
  platform_id   INTEGER NOT NULL REFERENCES other_platforms (platform_id),
  delivery_tip  INTEGER NOT NULL CHECK (delivery_tip >= 0),
  PRIMARY KEY (restaurant_id, platform_id)
);

-- 17. 타플랫폼메뉴가격 (입점 여부 확인은 pricing 서비스에서 수행)
CREATE TABLE platform_menu_prices (
  menu_id     INTEGER   NOT NULL REFERENCES menus (menu_id),
  platform_id INTEGER   NOT NULL REFERENCES other_platforms (platform_id),
  price       INTEGER   NOT NULL CHECK (price >= 0),
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (menu_id, platform_id)
);

-- ===== 정산 =====
-- 13. 음식점정산
CREATE TABLE restaurant_settlements (
  settlement_id     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id     INTEGER       NOT NULL REFERENCES restaurants (restaurant_id),
  period_start      DATE          NOT NULL,
  period_end        DATE          NOT NULL,
  commission_total  INTEGER       NOT NULL DEFAULT 0 CHECK (commission_total >= 0),
  settlement_amount INTEGER       NOT NULL CHECK (settlement_amount >= 0),
  payout_status     payout_status NOT NULL DEFAULT '지급대기',
  CONSTRAINT ck_restaurant_settlements_period CHECK (period_start <= period_end)
);

-- 14. 라이더정산
CREATE TABLE rider_settlements (
  settlement_id     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rider_id          INTEGER       NOT NULL REFERENCES riders (rider_id),
  period_start      DATE          NOT NULL,
  period_end        DATE          NOT NULL,
  settlement_amount INTEGER       NOT NULL CHECK (settlement_amount >= 0),
  payout_status     payout_status NOT NULL DEFAULT '지급대기',
  CONSTRAINT ck_rider_settlements_period CHECK (period_start <= period_end)
);

-- ===== 주문 =====
-- 7. 주문 (금액·수수료율·배송정보는 주문 시점 값을 복사 저장)
CREATE TABLE orders (
  order_id                 INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id              INTEGER        NOT NULL REFERENCES customers (customer_id),
  restaurant_id            INTEGER        NOT NULL REFERENCES restaurants (restaurant_id),
  address_id               INTEGER        NOT NULL REFERENCES addresses (address_id),
  restaurant_settlement_id INTEGER        NULL REFERENCES restaurant_settlements (settlement_id),
  ordered_at               TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  order_status             order_status   NOT NULL DEFAULT '결제완료',
  payment_status           payment_status NOT NULL DEFAULT '결제완료',
  payment_method           payment_method NOT NULL,
  menu_amount              INTEGER        NOT NULL CHECK (menu_amount >= 0),
  delivery_tip             INTEGER        NOT NULL CHECK (delivery_tip >= 0),
  final_amount             INTEGER        NOT NULL CHECK (final_amount >= 0),
  commission_rate          NUMERIC(5,2)   NOT NULL CHECK (commission_rate >= 0),
  commission_amount        INTEGER        NOT NULL CHECK (commission_amount >= 0),
  request_note             VARCHAR(200)   NULL,
  reject_reason            VARCHAR(200)   NULL,
  delivery_address         VARCHAR(200)   NOT NULL,
  delivery_address_detail  VARCHAR(100)   NOT NULL,
  recipient_phone          VARCHAR(20)    NOT NULL,
  -- 보조 컬럼(설계 외): 결제 요청 중복 방지용 클라이언트 요청 키. 고객별 UNIQUE.
  idempotency_key          VARCHAR(64)    NULL,
  CONSTRAINT uk_orders_customer_idempotency UNIQUE (customer_id, idempotency_key),
  CONSTRAINT ck_orders_final_amount CHECK (final_amount <= menu_amount + delivery_tip),
  CONSTRAINT ck_orders_reject CHECK (
    (order_status = '거절' AND payment_status = '결제취소' AND reject_reason IS NOT NULL)
    OR (order_status <> '거절' AND payment_status = '결제완료' AND reject_reason IS NULL)
  ),
  CONSTRAINT ck_orders_settled_only_completed CHECK (restaurant_settlement_id IS NULL OR order_status = '배달완료')
);
CREATE INDEX idx_orders_customer   ON orders (customer_id);
CREATE INDEX idx_orders_restaurant ON orders (restaurant_id, order_status);

-- 8. 주문상세
CREATE TABLE order_items (
  order_id   INTEGER NOT NULL REFERENCES orders (order_id),
  menu_id    INTEGER NOT NULL REFERENCES menus (menu_id),
  quantity   INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  PRIMARY KEY (order_id, menu_id)
);

-- 10. 최저가보장내역 (확정 주문과 1:1, 할인 0원이어도 1건)
CREATE TABLE price_guarantees (
  guarantee_id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id             INTEGER             NOT NULL REFERENCES orders (order_id),
  compared_platform_id INTEGER             NULL REFERENCES other_platforms (platform_id),
  compared_at          TIMESTAMP           NOT NULL DEFAULT CURRENT_TIMESTAMP,
  our_amount           INTEGER             NOT NULL CHECK (our_amount >= 0),
  other_lowest_amount  INTEGER             NULL CHECK (other_lowest_amount > 0),
  -- 정의서는 NUMERIC(6,2)이지만 INTEGER 총액에서 나올 수 있는 최대 차이율(약 2.1e11 %)까지 정확히 저장하려고
  -- NUMERIC(14,2)로 넓혔다 (예: 당사 101원 / 타사 1원 = 10000.00%). 판정은 반올림 전 정수 비교로 한다.
  price_diff_rate      NUMERIC(14,2)       NULL,
  guarantee_amount     INTEGER             NOT NULL DEFAULT 0 CHECK (guarantee_amount >= 0),
  is_guaranteed        BOOLEAN             NOT NULL DEFAULT FALSE,
  no_guarantee_reason  no_guarantee_reason NULL,
  CONSTRAINT uk_price_guarantees_order UNIQUE (order_id),
  CONSTRAINT ck_price_guarantees_decision CHECK (
    (is_guaranteed AND guarantee_amount > 0 AND no_guarantee_reason IS NULL)
    OR (NOT is_guaranteed AND guarantee_amount = 0 AND no_guarantee_reason IS NOT NULL)
  ),
  CONSTRAINT ck_price_guarantees_comparable CHECK (
    (no_guarantee_reason IS NOT DISTINCT FROM '비교가능플랫폼없음'
       AND compared_platform_id IS NULL AND other_lowest_amount IS NULL AND price_diff_rate IS NULL)
    OR (no_guarantee_reason IS DISTINCT FROM '비교가능플랫폼없음'
       AND compared_platform_id IS NOT NULL AND other_lowest_amount IS NOT NULL AND price_diff_rate IS NOT NULL)
  )
);

-- 9. 리뷰
CREATE TABLE reviews (
  review_id  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   INTEGER   NOT NULL REFERENCES orders (order_id),
  rating     SMALLINT  NOT NULL CHECK (rating BETWEEN 1 AND 5),
  content    TEXT      NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_reviews_order UNIQUE (order_id)
);

-- ===== 배달 =====
-- 11. 배달
CREATE TABLE deliveries (
  delivery_id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id            INTEGER         NOT NULL REFERENCES orders (order_id),
  rider_id            INTEGER         NULL REFERENCES riders (rider_id),
  rider_settlement_id INTEGER         NULL REFERENCES rider_settlements (settlement_id),
  delivery_status     delivery_status NOT NULL DEFAULT '배차대기',
  completed_at        TIMESTAMP       NULL,
  delivery_fee        INTEGER         NOT NULL CHECK (delivery_fee >= 0),
  CONSTRAINT uk_deliveries_order UNIQUE (order_id),
  CONSTRAINT ck_deliveries_rider CHECK ((delivery_status = '배차대기') = (rider_id IS NULL)),
  CONSTRAINT ck_deliveries_completed CHECK ((delivery_status = '배달완료') = (completed_at IS NOT NULL)),
  CONSTRAINT ck_deliveries_settled_only_completed CHECK (rider_settlement_id IS NULL OR delivery_status = '배달완료')
);
CREATE INDEX idx_deliveries_status ON deliveries (delivery_status);
CREATE INDEX idx_deliveries_rider  ON deliveries (rider_id);

-- 12. 배달현재위치 (배달당 1행 갱신)
CREATE TABLE delivery_locations (
  location_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  delivery_id INTEGER       NOT NULL REFERENCES deliveries (delivery_id),
  latitude    NUMERIC(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude   NUMERIC(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  updated_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_delivery_locations_delivery UNIQUE (delivery_id)
);

-- ===== 트랜잭션 종료 시점 검사 =====
-- 주문은 주문상세 1건 이상, 최저가보장내역 정확히 1건을 같은 트랜잭션에서 갖춰야 한다.
CREATE FUNCTION check_order_completeness() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = NEW.order_id) THEN
    RAISE EXCEPTION '주문 %에 주문상세가 없습니다', NEW.order_id USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM price_guarantees WHERE order_id = NEW.order_id) THEN
    RAISE EXCEPTION '주문 %에 최저가보장내역이 없습니다', NEW.order_id USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_orders_completeness
  AFTER INSERT ON orders
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_order_completeness();
