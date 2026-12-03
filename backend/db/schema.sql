-- 비교잇 테이블 정의 (PostgreSQL)
-- 테이블 정의서와 ERD 기준: ENUM 8개, 테이블 17개
-- 비어 있는 DB에서 한 번만 실행한다.
--
-- PostgreSQL은 따옴표 없는 영문 대문자를 소문자로 바꾼다.
-- 그래서 ID가 들어간 컬럼은 "고객ID"처럼 큰따옴표로 감싼다.

BEGIN;

-- ENUM
CREATE TYPE transport_mode AS ENUM ('오토바이', '자전거', '도보');
CREATE TYPE rider_status AS ENUM ('활동중', '비활동');
CREATE TYPE order_status AS ENUM ('결제완료', '조리중', '조리완료', '배달중', '배달완료', '거절');
CREATE TYPE payment_status AS ENUM ('결제완료', '결제취소');
CREATE TYPE payment_method AS ENUM ('카드', '계좌이체');
CREATE TYPE delivery_status AS ENUM ('배차대기', '배차완료', '배달중', '배달완료');
CREATE TYPE payout_status AS ENUM ('지급대기', '지급완료');
CREATE TYPE no_guarantee_reason AS ENUM ('당사최저가', '가격차이율10% 초과', '비교가능플랫폼없음');

-- 1. 고객
CREATE TABLE 고객 (
  "고객ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  이름 VARCHAR(30) NOT NULL,
  비밀번호 VARCHAR(255) NOT NULL,
  전화번호 VARCHAR(20) NOT NULL,
  이메일 VARCHAR(100) NOT NULL UNIQUE
);

-- 2. 배송지
CREATE TABLE 배송지 (
  "배송지ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "고객ID" INTEGER NOT NULL REFERENCES 고객 ("고객ID"),
  주소 VARCHAR(200) NOT NULL,
  상세주소 VARCHAR(100) NOT NULL,
  수령연락처 VARCHAR(20) NOT NULL
);

-- 3. 점주
CREATE TABLE 점주 (
  "점주ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  이름 VARCHAR(30) NOT NULL,
  비밀번호 VARCHAR(255) NOT NULL,
  연락처 VARCHAR(20) NOT NULL,
  사업자등록번호 VARCHAR(12) NOT NULL UNIQUE
);

-- 4. 라이더
CREATE TABLE 라이더 (
  "라이더ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  이름 VARCHAR(30) NOT NULL,
  비밀번호 VARCHAR(255) NOT NULL,
  연락처 VARCHAR(20) NOT NULL UNIQUE,
  운송수단 transport_mode NOT NULL,
  활동상태 rider_status NOT NULL DEFAULT '활동중'
);

-- 5. 음식점
CREATE TABLE 음식점 (
  "음식점ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "점주ID" INTEGER NOT NULL REFERENCES 점주 ("점주ID"),
  상호명 VARCHAR(50) NOT NULL,
  카테고리 VARCHAR(30) NOT NULL,
  주소 VARCHAR(200) NOT NULL,
  배달팁 INTEGER NOT NULL DEFAULT 0 CHECK (배달팁 >= 0),
  이미지경로 VARCHAR(255)
);

-- 6. 메뉴
CREATE TABLE 메뉴 (
  "메뉴ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "음식점ID" INTEGER NOT NULL REFERENCES 음식점 ("음식점ID"),
  메뉴명 VARCHAR(50) NOT NULL,
  가격 INTEGER NOT NULL CHECK (가격 >= 0),
  이미지경로 VARCHAR(255)
);

-- 13. 음식점정산 (주문이 참조하므로 먼저 만든다)
CREATE TABLE 음식점정산 (
  "정산ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "음식점ID" INTEGER NOT NULL REFERENCES 음식점 ("음식점ID"),
  정산시작일 DATE NOT NULL,
  정산종료일 DATE NOT NULL,
  수수료합계 INTEGER NOT NULL DEFAULT 0 CHECK (수수료합계 >= 0),
  정산금액 INTEGER NOT NULL CHECK (정산금액 >= 0),
  지급상태 payout_status NOT NULL DEFAULT '지급대기',
  CHECK (정산시작일 <= 정산종료일)
);

-- 14. 라이더정산 (배달이 참조하므로 먼저 만든다)
CREATE TABLE 라이더정산 (
  "정산ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "라이더ID" INTEGER NOT NULL REFERENCES 라이더 ("라이더ID"),
  정산시작일 DATE NOT NULL,
  정산종료일 DATE NOT NULL,
  정산금액 INTEGER NOT NULL CHECK (정산금액 >= 0),
  지급상태 payout_status NOT NULL DEFAULT '지급대기',
  CHECK (정산시작일 <= 정산종료일)
);

-- 7. 주문
CREATE TABLE 주문 (
  "주문ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "고객ID" INTEGER NOT NULL REFERENCES 고객 ("고객ID"),
  "음식점ID" INTEGER NOT NULL REFERENCES 음식점 ("음식점ID"),
  "배송지ID" INTEGER NOT NULL REFERENCES 배송지 ("배송지ID"),
  "음식점정산ID" INTEGER REFERENCES 음식점정산 ("정산ID"),
  주문일시 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  주문상태 order_status NOT NULL DEFAULT '결제완료',
  결제상태 payment_status NOT NULL DEFAULT '결제완료',
  결제수단 payment_method NOT NULL,
  메뉴금액 INTEGER NOT NULL CHECK (메뉴금액 >= 0),
  배달팁 INTEGER NOT NULL CHECK (배달팁 >= 0),
  최종결제금액 INTEGER NOT NULL CHECK (최종결제금액 >= 0),
  적용수수료율 NUMERIC(5,2) NOT NULL,
  수수료금액 INTEGER NOT NULL CHECK (수수료금액 >= 0),
  요청사항 VARCHAR(200),
  거절사유 VARCHAR(200),
  배송주소 VARCHAR(200) NOT NULL,
  배송상세주소 VARCHAR(100) NOT NULL,
  수령연락처 VARCHAR(20) NOT NULL
);

-- 8. 주문상세
CREATE TABLE 주문상세 (
  "주문ID" INTEGER NOT NULL REFERENCES 주문 ("주문ID"),
  "메뉴ID" INTEGER NOT NULL REFERENCES 메뉴 ("메뉴ID"),
  수량 INTEGER NOT NULL DEFAULT 1 CHECK (수량 >= 1),
  주문단가 INTEGER NOT NULL CHECK (주문단가 >= 0),
  PRIMARY KEY ("주문ID", "메뉴ID")
);

-- 9. 리뷰
CREATE TABLE 리뷰 (
  "리뷰ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "주문ID" INTEGER NOT NULL UNIQUE REFERENCES 주문 ("주문ID"),
  평점 SMALLINT NOT NULL CHECK (평점 BETWEEN 1 AND 5),
  내용 TEXT,
  작성일시 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 15. 타플랫폼 (최저가보장내역이 참조하므로 먼저 만든다)
CREATE TABLE 타플랫폼 (
  "플랫폼ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  플랫폼명 VARCHAR(30) NOT NULL UNIQUE
);

-- 10. 최저가보장내역
CREATE TABLE 최저가보장내역 (
  "보장ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "주문ID" INTEGER NOT NULL UNIQUE REFERENCES 주문 ("주문ID"),
  "비교플랫폼ID" INTEGER REFERENCES 타플랫폼 ("플랫폼ID"),
  비교일시 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  당사금액 INTEGER NOT NULL CHECK (당사금액 >= 0),
  타사최저금액 INTEGER CHECK (타사최저금액 >= 0),
  가격차이율 NUMERIC(6,2),
  보장금액 INTEGER NOT NULL DEFAULT 0 CHECK (보장금액 >= 0),
  보장여부 BOOLEAN NOT NULL DEFAULT FALSE,
  미적용사유 no_guarantee_reason
);

-- 11. 배달
CREATE TABLE 배달 (
  "배달ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "주문ID" INTEGER NOT NULL UNIQUE REFERENCES 주문 ("주문ID"),
  "라이더ID" INTEGER REFERENCES 라이더 ("라이더ID"),
  "라이더정산ID" INTEGER REFERENCES 라이더정산 ("정산ID"),
  배달상태 delivery_status NOT NULL DEFAULT '배차대기',
  완료일시 TIMESTAMP,
  배달료 INTEGER NOT NULL CHECK (배달료 >= 0)
);

-- 12. 배달현재위치
CREATE TABLE 배달현재위치 (
  "배달위치ID" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "배달ID" INTEGER NOT NULL UNIQUE REFERENCES 배달 ("배달ID"),
  위도 NUMERIC(10,7) NOT NULL CHECK (위도 BETWEEN -90 AND 90),
  경도 NUMERIC(10,7) NOT NULL CHECK (경도 BETWEEN -180 AND 180),
  위치갱신시각 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 16. 타플랫폼입점정보
CREATE TABLE 타플랫폼입점정보 (
  "음식점ID" INTEGER NOT NULL REFERENCES 음식점 ("음식점ID"),
  "플랫폼ID" INTEGER NOT NULL REFERENCES 타플랫폼 ("플랫폼ID"),
  타사배달팁 INTEGER NOT NULL CHECK (타사배달팁 >= 0),
  PRIMARY KEY ("음식점ID", "플랫폼ID")
);

-- 17. 타플랫폼메뉴가격
CREATE TABLE 타플랫폼메뉴가격 (
  "메뉴ID" INTEGER NOT NULL REFERENCES 메뉴 ("메뉴ID"),
  "플랫폼ID" INTEGER NOT NULL REFERENCES 타플랫폼 ("플랫폼ID"),
  판매가격 INTEGER NOT NULL CHECK (판매가격 >= 0),
  갱신일시 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("메뉴ID", "플랫폼ID")
);

COMMIT;
