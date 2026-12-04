# 테이블·컬럼 한글 ↔ 영문 대응표

SPEC §12 결정에 따라 SQL·JS에서는 영문 snake_case를 사용한다. 원본은 `resource/테이블 정의서.docx`.

| 한글 테이블 | 영문 테이블 | 컬럼 (한글 → 영문) |
| --- | --- | --- |
| 고객 | customers | 고객ID → customer_id, 이름 → name, 비밀번호 → password_hash, 전화번호 → phone, 이메일 → email |
| 배송지 | addresses | 배송지ID → address_id, 고객ID → customer_id, 주소 → address, 상세주소 → address_detail, 수령연락처 → recipient_phone |
| 점주 | owners | 점주ID → owner_id, 이름 → name, 비밀번호 → password_hash, 연락처 → phone, 사업자등록번호 → business_registration_number |
| 라이더 | riders | 라이더ID → rider_id, 이름 → name, 비밀번호 → password_hash, 연락처 → phone, 운송수단 → transport_mode, 활동상태 → status |
| 음식점 | restaurants | 음식점ID → restaurant_id, 점주ID → owner_id, 상호명 → name, 카테고리 → category, 주소 → address, 배달팁 → delivery_tip, 이미지경로 → image_path |
| 메뉴 | menus | 메뉴ID → menu_id, 음식점ID → restaurant_id, 메뉴명 → name, 가격 → price, 이미지경로 → image_path |
| 주문 | orders | 주문ID → order_id, 고객ID → customer_id, 음식점ID → restaurant_id, 배송지ID → address_id, 음식점정산ID → restaurant_settlement_id, 주문일시 → ordered_at, 주문상태 → order_status, 결제상태 → payment_status, 결제수단 → payment_method, 메뉴금액 → menu_amount, 배달팁 → delivery_tip, 최종결제금액 → final_amount, 적용수수료율 → commission_rate, 수수료금액 → commission_amount, 요청사항 → request_note, 거절사유 → reject_reason, 배송주소 → delivery_address, 배송상세주소 → delivery_address_detail, 수령연락처 → recipient_phone |
| 주문상세 | order_items | 주문ID → order_id, 메뉴ID → menu_id, 수량 → quantity, 주문단가 → unit_price |
| 리뷰 | reviews | 리뷰ID → review_id, 주문ID → order_id, 평점 → rating, 내용 → content, 작성일시 → created_at |
| 최저가보장내역 | price_guarantees | 보장ID → guarantee_id, 주문ID → order_id, 비교플랫폼ID → compared_platform_id, 비교일시 → compared_at, 당사금액 → our_amount, 타사최저금액 → other_lowest_amount, 가격차이율 → price_diff_rate, 보장금액 → guarantee_amount, 보장여부 → is_guaranteed, 미적용사유 → no_guarantee_reason |
| 배달 | deliveries | 배달ID → delivery_id, 주문ID → order_id, 라이더ID → rider_id, 라이더정산ID → rider_settlement_id, 배달상태 → delivery_status, 완료일시 → completed_at, 배달료 → delivery_fee |
| 배달현재위치 | delivery_locations | 배달위치ID → location_id, 배달ID → delivery_id, 위도 → latitude, 경도 → longitude, 위치갱신시각 → updated_at |
| 음식점정산 | restaurant_settlements | 정산ID → settlement_id, 음식점ID → restaurant_id, 정산시작일 → period_start, 정산종료일 → period_end, 수수료합계 → commission_total, 정산금액 → settlement_amount, 지급상태 → payout_status |
| 라이더정산 | rider_settlements | 정산ID → settlement_id, 라이더ID → rider_id, 정산시작일 → period_start, 정산종료일 → period_end, 정산금액 → settlement_amount, 지급상태 → payout_status |
| 타플랫폼 | other_platforms | 플랫폼ID → platform_id, 플랫폼명 → platform_name |
| 타플랫폼입점정보 | platform_listings | 음식점ID → restaurant_id, 플랫폼ID → platform_id, 타사배달팁 → delivery_tip |
| 타플랫폼메뉴가격 | platform_menu_prices | 메뉴ID → menu_id, 플랫폼ID → platform_id, 판매가격 → price, 갱신일시 → updated_at |

ENUM 값은 정의서의 한글 값을 그대로 쓴다 (예: `order_status` = 결제완료, 조리중, …).

## 정의서와 다른 점 (의도적)

| 항목 | 정의서 | 구현 | 이유 |
| --- | --- | --- | --- |
| `orders.idempotency_key` | 없음 | VARCHAR(64) NULL, UNIQUE(customer_id, idempotency_key) | 결제 요청 중복 방지(SPEC §7.2-5). 새 업무 테이블 대신 주문 테이블의 보조 컬럼으로 둠 |
| `price_guarantees.price_diff_rate` | NUMERIC(6,2) | NUMERIC(14,2) | INTEGER 총액에서 나올 수 있는 최대 차이율(약 2.1×10¹¹ %)을 포화 없이 저장 (예: 101원 vs 1원 = 10000.00%) |
| 주문 완결성 | 비고: 주문상세 1건 이상 | 지연(DEFERRED) 제약 트리거 | 주문 커밋 시 주문상세 ≥ 1건, 최저가보장내역 1건을 DB가 확인 |
| 추가 CHECK | — | 거절⇔결제취소⇔거절사유, 배차대기⇔라이더 NULL, 배달완료⇔완료일시, 보장 판정 일관성, 사업자등록번호 형식 | 정의서 비고의 규칙을 DB 제약으로 강제 |
