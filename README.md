# bigyo-eat

타 플랫폼과 주문 금액을 비교해 차액을 자동으로 할인해 주는 **최저가 보장 배달 플랫폼**입니다.
주문, 배달, 정산 업무를 함께 관리합니다.

> 데이터베이스설계 7분반 4조 프로젝트 (담당 교수: 장재영)
>
> 고객·점주·라이더·관리자 4개 역할의 웹 UI, REST API, PostgreSQL 스키마·시드가 구현되어 있습니다. 실행 방법은 [로컬 실행](#로컬-실행)을 보세요.
> 구현 명세는 [SPEC.md](SPEC.md), 설계 원본 자료는 [resource/](resource/)에 있습니다.

## 만든 이유

같은 음식점의 같은 메뉴라도 배달 플랫폼마다 메뉴 가격과 배달팁이 달라 최종 결제금액에 차이가 납니다.
고객은 가장 저렴한 주문 방법을 찾기 위해 여러 앱에서 같은 메뉴와 수량을 반복해서 확인해야 합니다.
이 플랫폼은 그 비교를 대신하고, 더 비싸면서 차이가 10% 이하인 경우 차액을 할인합니다.

## 최저가 보장 방식

동일 음식점의 동일 메뉴와 수량을 기준으로, 플랫폼별 주문 총액(메뉴금액 합계 + 배달팁)을 비교합니다.

```
가격차이율(%) = (본 플랫폼 총액 − 타 플랫폼 최저 총액) ÷ 타 플랫폼 최저 총액 × 100
최종결제금액  = 본 플랫폼 총액 − 보장금액
```

| 조건 | 보장금액 | 미적용사유 |
| --- | --- | --- |
| 본 플랫폼 총액 > 타사 최저, 가격차이율 10% 이하 | 두 총액의 차이 | 없음 (보장 적용) |
| 본 플랫폼 총액 > 타사 최저, 가격차이율 10% 초과 | 0원 | 가격차이율10% 초과 |
| 본 플랫폼 총액 ≤ 타사 최저 | 0원 | 당사최저가 |
| 비교 가능한 플랫폼 없음 | 0원 | 비교가능플랫폼없음 |

| 비교 대상 | 메뉴금액 | 배달팁 | 총액 |
| --- | ---: | ---: | ---: |
| 본 플랫폼 | 23,000 | 3,000 | 26,000 |
| 플랫폼 A | 22,500 | 2,000 | 24,500 |
| 플랫폼 B | 23,500 | 1,500 | 25,000 |

위 예시에서는 플랫폼 A가 최저이고 가격차이율이 약 6.12%이므로 보장금액은 1,500원, 최종결제금액은 24,500원입니다.
본 플랫폼 총액이 28,000원이었다면 가격차이율이 약 14.29%로 10%를 넘어 할인하지 않습니다.

- 주문한 모든 메뉴의 가격과 배달팁이 등록되어 있고 총액이 0원보다 큰 플랫폼만 비교합니다.
- 플랫폼별 메뉴 최저가를 조합하지 않고, 주문 전체 금액으로 비교합니다.
- 비교 가능한 플랫폼이 없으면 비교 불가로 표시하고 본 플랫폼 금액으로 주문합니다.
- 주문 확정 시 할인 여부와 관계없이 주문당 비교 결과 1건을 저장해, 이후 가격이 바뀌어도 당시 할인 근거를 유지합니다.
- 10% 기준은 과도한 할인 부담을 막기 위한 과제용 가정값입니다.
- 할인액은 플랫폼이 부담하므로 음식점과 라이더의 지급액에서 차감하지 않습니다.

## 사용자별 기능

| 사용자 | 주요 기능 |
| --- | --- |
| 고객 | 회원가입, 배송지 관리, 음식점·메뉴 조회, 최저가 비교 결과·보장 적용 여부 확인, 주문·모의 결제, 배달 상태 및 라이더 현재 위치 조회, 리뷰 작성 |
| 점주 | 음식점·메뉴 등록(이미지 선택), 주문 접수·거절, 조리 상태 변경, 정산 내역 조회 |
| 라이더 | 배달 수락, 픽업·배달 완료 처리, 위치 공유 동의 후 GPS 좌표 전송, 정산 내역 조회 |
| 관리자 | 타 플랫폼 가격 데이터 관리, 음식점·라이더 정산 처리 |

## 업무 흐름

```
회원·배송지 등록 → 음식점·메뉴 선택 → 가격 비교·차액 할인 → 주문·모의 결제
→ 점주 접수·조리 → 라이더 배차·GPS 위치 공유·배달 → 리뷰·정산
```

| 대상 | 정상 처리 흐름 | 관련 처리 |
| --- | --- | --- |
| 주문 | 결제완료 → 조리중 → 조리완료 → 배달중 → 배달완료 | 접수 전 거절 시 주문상태 거절, 결제상태 결제취소 |
| 배달 | 배차대기 → 배차완료 → 배달중 → 배달완료 | 픽업·완료 시 주문 상태와 연계 |
| 정산 | 지급대기 → 지급완료 | 거래 연결로 중복 정산 방지 |

## 정산 방식

| 대상 | 정산금액 |
| --- | --- |
| 음식점 | 완료 주문의 메뉴금액 합계 − 주문 중개 수수료(메뉴금액의 10%) |
| 라이더 | 완료 배달의 배달료 합계 |

- 최저가 보장 할인은 플랫폼이 부담하므로 음식점·라이더 정산액에서 빼지 않습니다.
- 주문에 음식점정산ID, 배달에 라이더정산ID를 기록해 같은 거래를 두 번 정산하지 않습니다.
- 예시 주문(결제 24,500원)은 음식점 20,700원, 라이더 3,000원, 플랫폼 잔여 800원으로 나뉩니다.
- 수수료율 10%는 시연을 위한 가정값입니다.

## 구현 범위

| 포함 | 제외 |
| --- | --- |
| 회원(고객·점주·라이더) 및 배송지 관리 | 실제 PG사 결제 연동 (결제 버튼을 누르면 결제 완료로 처리) |
| 음식점·메뉴(선택 이미지) 관리, 주문·모의 결제·배달 처리 | 타 플랫폼 실제 데이터 수집 (모의 가격 사용) |
| 배달당 라이더 현재 위치 갱신 및 고객 지도 조회 (배차완료·배달중, 라이더 동의 및 웹페이지 활성화 시) | 백그라운드 위치 추적 |
| 리뷰, 음식점·라이더 정산 | 자동 배차·경로 최적화·실시간 ETA 계산 |
| 타 플랫폼 가격 비교 및 최저가 보장 이력 | 쿠폰·멤버십 등 부가 할인 정책 |

## 데이터 모델

ERD 기준 17개 테이블입니다. 컬럼별 타입·제약은 [resource/테이블 정의서.docx](resource/), 관계도는 [resource/비교잇_ERD.png](resource/비교잇_ERD.png)를 참고하세요.

| 구분 | 테이블 | 주요 컬럼 |
| --- | --- | --- |
| 회원 | 고객 | 고객ID, 이름, 비밀번호, 전화번호, 이메일 |
| 회원 | 배송지 | 배송지ID, 고객ID, 주소, 상세주소, 수령연락처 |
| 회원 | 점주 | 점주ID, 이름, 비밀번호, 연락처, 사업자등록번호 |
| 회원 | 라이더 | 라이더ID, 이름, 비밀번호, 연락처, 운송수단, 활동상태 |
| 음식점 | 음식점 | 음식점ID, 점주ID, 상호명, 카테고리, 주소, 배달팁, 이미지경로 |
| 음식점 | 메뉴 | 메뉴ID, 음식점ID, 메뉴명, 가격, 이미지경로 |
| 주문 | 주문 | 주문ID, 고객ID, 음식점ID, 배송지ID, 음식점정산ID, 주문일시, 주문상태, 결제상태, 결제수단, 메뉴금액, 배달팁, 최종결제금액, 적용수수료율, 수수료금액, 요청사항, 거절사유, 배송주소, 배송상세주소, 수령연락처 |
| 주문 | 주문상세 | 주문ID, 메뉴ID, 수량, 주문단가 |
| 주문 | 리뷰 | 리뷰ID, 주문ID, 평점, 내용, 작성일시 |
| 배달 | 배달 | 배달ID, 주문ID, 라이더ID, 라이더정산ID, 배달상태, 완료일시, 배달료 |
| 배달 | 배달현재위치 | 배달위치ID, 배달ID, 위도, 경도, 위치갱신시각 |
| 정산 | 음식점정산 | 정산ID, 음식점ID, 정산시작일, 정산종료일, 수수료합계, 정산금액, 지급상태 |
| 정산 | 라이더정산 | 정산ID, 라이더ID, 정산시작일, 정산종료일, 정산금액, 지급상태 |
| 가격 비교 | 타플랫폼 | 플랫폼ID, 플랫폼명 |
| 가격 비교 | 타플랫폼입점정보 | 음식점ID, 플랫폼ID, 타사배달팁 |
| 가격 비교 | 타플랫폼메뉴가격 | 메뉴ID, 플랫폼ID, 판매가격, 갱신일시 |
| 가격 비교 | 최저가보장내역 | 보장ID, 주문ID, 비교플랫폼ID, 비교일시, 당사금액, 타사최저금액, 가격차이율, 보장금액, 보장여부, 미적용사유 |

## 기술 스택

| 구분 | 내용 |
| --- | --- |
| 개발 언어 | JavaScript |
| 프레임워크 | React, Node.js (Express) |
| DBMS | PostgreSQL |
| UI 환경 | Web |

## 폴더 구조

```
bigyo-eat/
├── backend/
│   └── src/
│       ├── config/        DB 접속 정보, 환경변수
│       ├── constants/     수수료율·보장 기준 등 상수
│       ├── db/            schema.sql, seed.sql, demo-catalog.sql(확장 시연 데이터), NAMING.md(한글↔영문), DB 연결·트랜잭션
│       ├── middlewares/   인증, 권한, 에러 처리
│       ├── utils/
│       └── modules/
│           ├── auth/        로그인·회원가입
│           ├── customer/    고객 정보, 배송지
│           ├── restaurant/  음식점, 메뉴, 리뷰 조회
│           ├── pricing/     타 플랫폼 가격 관리, 가격 비교·최저가 보장
│           ├── order/       주문·결제, 접수·조리, 리뷰 작성
│           ├── delivery/    배차, 배달, GPS 위치
│           └── settlement/  음식점·라이더 정산
│   ├── scripts/           db-reset.js(스키마+시드+카탈로그), db-catalog.js(기존 DB에 카탈로그만 추가), e2e.js(SPEC §11 시나리오)
│   ├── test/              가격 비교 판정 단위 테스트
│   └── uploads/           업로드 이미지 (로컬 저장)
├── frontend/              React(Vite) 웹 UI — src/pages/{customer,owner,rider,admin}
├── compose.yaml           Docker 원클릭 실행 (db + app)
├── Dockerfile             멀티 스테이지 빌드 (db 초기화 이미지, 프론트 빌드, 백엔드 실행)
├── resource/              제안서, 업무분석서, 테이블 정의서, ERD, 발표자료
└── SPEC.md                구현 명세서
```

## 로컬 실행

### 빠른 시작 (Docker, 권장)

Node.js·PostgreSQL 설치, DB 생성, `.env` 작성 없이 명령 하나로 실행합니다. Windows·macOS·Linux 모두 같은 명령입니다.

**필요:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Linux는 Docker Engine + Compose v2 플러그인). Docker를 실행해 둔 상태에서, 이 저장소 폴더(`compose.yaml`이 있는 곳)의 터미널(PowerShell, 명령 프롬프트, macOS/Linux 터미널 어디든)에서:

```
docker compose up --build -d --wait
```

명령이 끝나면 브라우저에서 **http://localhost:8080** 을 엽니다. 첫 실행은 이미지 내려받기·빌드 때문에 몇 분 걸릴 수 있습니다.

| 하고 싶은 일 | 명령 |
| --- | --- |
| 시작 / 재시작 (데이터 유지) | `docker compose up --build -d --wait` |
| 중지 (데이터 유지) | `docker compose down` |
| 상태·로그 확인 | `docker compose ps` / `docker compose logs -f app` |
| **데이터 초기화 (주문·업로드 이미지 모두 삭제)** | `docker compose down -v` 후 다시 `docker compose up --build -d --wait` |

- 구성: `db`(PostgreSQL 17) + `app`(React 빌드를 Express가 함께 제공) 두 컨테이너. 주문 데이터는 `pgdata`, 업로드 이미지는 `uploads` named volume에 저장됩니다.
- 스키마·시드·확장 카탈로그(`backend/src/db/schema.sql`, `seed.sql`, `demo-catalog.sql`)는 **DB 볼륨이 비어 있는 첫 실행에만** 적용됩니다. 이미 만들어 둔 볼륨에 카탈로그만 추가하려면 아래 [확장 시연 데이터](#확장-시연-데이터-음식점-12곳)의 Docker 명령을 쓰세요. 일반적인 `down` → `up`, 재부팅, 코드 수정 후 `--build` 재실행으로는 데이터가 초기화되지 않습니다. 시드 상태로 되돌리려면 위 표의 데이터 초기화 명령을 쓰세요.
- 앱은 DB가 준비(health check 통과)된 뒤에 시작하며, `--wait`는 두 컨테이너가 모두 healthy가 될 때까지 기다립니다.
- PostgreSQL 포트는 호스트에 공개하지 않습니다. 앱도 기본적으로 이 컴퓨터(127.0.0.1)에서만 접속됩니다.
- 로그인 계정은 아래 [시연 계정](#시연-계정-비밀번호-password123)과 같고, 관리자는 `admin` / `admin1234` 입니다. `compose.yaml`의 DB 비밀번호·JWT 비밀키·관리자 비밀번호는 **로컬 시연 전용 값**이므로 외부에 공개하는 서버에 그대로 쓰지 마세요.
- 지도 타일(OpenStreetMap)과 첫 빌드 시 이미지 내려받기에는 인터넷 연결이 필요합니다.

**포트 바꾸기** (8080을 이미 쓰고 있을 때): 변수 `BIGYO_PORT`를 지정해 같은 명령을 실행합니다. 가장 간단한 방법은 `compose.yaml` 옆에 `.env` 파일을 만들고 `BIGYO_PORT=9090` 한 줄을 넣는 것입니다 (Compose가 자동으로 읽음). 또는 현재 터미널에서만:

| 터미널 | 명령 |
| --- | --- |
| PowerShell | `$env:BIGYO_PORT="9090"; docker compose up --build -d --wait` |
| 명령 프롬프트(cmd) | `set "BIGYO_PORT=9090" && docker compose up --build -d --wait` |
| macOS / Linux | `BIGYO_PORT=9090 docker compose up --build -d --wait` |

그 뒤 http://localhost:9090 으로 접속합니다. 같은 네트워크의 다른 기기에서 접속해야 할 때만 `BIGYO_BIND=0.0.0.0` 을 같은 방식으로 지정하세요 (기본값 `127.0.0.1`).

### 직접 설치해서 실행 (대안)

Docker 없이 개발할 때의 방법입니다. 위 Docker 실행과 별개이며 둘 중 하나만 쓰면 됩니다.

필요: Node.js 20 이상, PostgreSQL 14 이상 (개발·검증은 Node 24, PostgreSQL 18).

#### 1. 데이터베이스

```bash
createdb -E UTF8 bigyo_eat                 # 또는 psql: CREATE DATABASE bigyo_eat ENCODING 'UTF8';
cd backend
npm install
cp .env.example .env                       # DATABASE_URL, JWT_SECRET, ADMIN_USERNAME/ADMIN_PASSWORD 수정
npm run db:reset                           # schema.sql + seed.sql + demo-catalog.sql 적용 (기존 테이블을 지우고 다시 만듦)
```

psql로 직접 적용해도 됩니다: `psql "$DATABASE_URL" -f src/db/schema.sql && psql "$DATABASE_URL" -f src/db/seed.sql && psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f src/db/demo-catalog.sql`

이미 쓰던 DB(주문 데이터 유지)에는 카탈로그만 추가합니다: `npm run db:catalog` (지우거나 덮어쓰지 않음, 여러 번 실행해도 같음)

#### 2. 백엔드 API (기본 http://localhost:4000/api)

```bash
cd backend
npm run dev        # 또는 npm start
```

#### 3. 프론트엔드

개발 모드 (Vite, http://localhost:5173 — `/api`, `/uploads`는 4000번으로 프록시):

```bash
cd frontend
npm install
npm run dev        # 백엔드 주소가 다르면 VITE_BACKEND_URL=http://localhost:4100 npm run dev
```

배포용 빌드: `npm run build` 후 `frontend/dist`가 있으면 백엔드가 같은 포트(4000)에서 UI도 제공합니다.

#### 4. 검증

```bash
cd backend
npm test                                   # 단위 테스트 (DB 불필요)
# 카탈로그를 실제 PostgreSQL 에서 검증 (전용 테스트 DB 권장, 그 안의 임시 스키마만 만들고 지움)
DEMO_CATALOG_TEST_DATABASE_URL=postgresql://localhost:5432/bigyo_test npm test
npm run db:reset && npm start              # 깨끗한 시드 상태에서 서버 실행 후, 다른 터미널에서
API_URL=http://localhost:4000/api npm run e2e   # SPEC §11 시나리오 1~11 (실제 API + PostgreSQL)
```

### Render 무료 배포 (팀 시연용)

루트의 `render.yaml`(Blueprint)이 무료 웹 서비스(Docker) 1개와 무료 PostgreSQL 1개를 만듭니다.

1. Render Dashboard → **New → Blueprint** → 이 GitHub 저장소와 배포할 브랜치를 선택합니다.
2. 생성 화면에서 **`DEMO_PASSCODE`**(팀 시연 비밀번호, 8자 이상)를 입력하고 **Apply** 합니다. 이 값은 저장소에 저장되지 않습니다.
3. 빌드가 끝나면 `https://<서비스명>.onrender.com` 접속 → 시연 비밀번호 입력 → 평소처럼 로그인합니다.

- **보호:** `/api/health`(헬스체크)를 제외한 화면·API·업로드 이미지 전체가 시연 비밀번호로 잠깁니다. 통과하면 7일짜리 HttpOnly·Secure 쿠키가 발급되며, 로그인(JWT)은 그대로 따로 필요합니다. 비밀번호를 바꾸면(Environment에서 수정) 기존 쿠키는 모두 무효가 됩니다.
- **관리자 계정:** 아이디 `admin`, 비밀번호는 **무작위 생성**(`admin1234` 아님). Dashboard → `bigyo-eat` 서비스 → **Environment** → `ADMIN_PASSWORD` 값을 확인해 팀에 전달하세요. 다른 시연 계정은 아래 표와 같습니다(비밀번호 `password123`).
- **DB 초기화:** 첫 시작 때 DB가 **완전히 비어 있으면** `schema.sql`+`seed.sql`+`demo-catalog.sql`을 한 트랜잭션으로 한 번 적용합니다. 이후 재배포·재시작은 기존 데이터를 그대로 씁니다(DROP 서문은 적용하지 않음). 카탈로그가 생기기 전에 만든 DB라면 다음 시작 때 카탈로그만 **한 번** 추가합니다(INSERT만, 실패해도 롤백 후 서버는 정상 시작). 스키마가 일부만 있거나 다른 객체가 있으면 데이터 보호를 위해 서버가 시작되지 않으니 로그를 확인하세요.
- **DB 보안:** 앱은 내부 주소로만 접속하고, DB 외부 접속은 차단(`ipAllowList: []`)되어 있습니다. `JWT_SECRET`도 자동 생성됩니다.
- **무료 플랜 제한:** 웹 서비스는 15분간 요청이 없으면 잠들고, 다음 접속 때 깨어나는 데 1분 정도 걸립니다(시연 직전에 한 번 열어 두기). 무료 Postgres는 생성 후 **30일 뒤 만료**(용량 1GB, 워크스페이스당 1개)되므로 시연 일정에 맞춰 만드세요. 디스크가 유지되지 않아 **업로드한 이미지는 재배포·재시작 때 사라집니다**(DB 데이터는 유지).
- 로컬 Docker·직접 실행 방식은 바뀌지 않습니다(시연 비밀번호 문은 Render에서만 켜짐).

### 시연 계정 (비밀번호 `password123`)

| 역할 | 로그인 ID | 비고 |
| --- | --- | --- |
| 고객 | `customer@bigyo.eat` (김고객 101) | 배송지 601 |
| 고객 | `customer2@bigyo.eat` (박고객 102) | 권한 검사용 |
| 점주 | `123-45-67890` (점주 201) | 음식점 301 한성분식 (업무분석서 F01) |
| 점주 | `234-56-78901` (점주 202) | 음식점 302 비교치킨 (시나리오 2~5용) |
| 라이더 | `010-5555-0501` (이라이더 501), `010-5555-0502` (정라이더 502) | |
| 관리자 | Docker 실행: `admin` / `admin1234` · 직접 실행: `backend/.env`의 `ADMIN_USERNAME` / `ADMIN_PASSWORD` · Render: `admin` / Environment의 `ADMIN_PASSWORD` | 관리자 테이블 없음 |

시드에는 업무분석서의 주문 1001(2026-10-13 배달완료, 미정산)이 들어 있어, 관리자 화면에서 2026년 10월 정산을 실행하면 음식점 20,700원 / 라이더 3,000원 / 플랫폼 잔여 800원을 확인할 수 있습니다.
가격 비교 시나리오: 음식점 302에서 후라이드치킨 1개(10.00% 경계, 보장 적용), 양념치킨 1개(14.29%, 제외), 감자튀김 1개(당사최저가), 콜라(타사 가격 없음 → 비교가능플랫폼없음).

### 확장 시연 데이터 (음식점 12곳)

`backend/src/db/demo-catalog.sql`이 원본 시드 위에 음식점 10곳과 과거 이력을 더합니다. 원본 계정·가격·주문 1001·위 시나리오는 그대로이며, `npm run e2e` 29단계가 카탈로그를 넣은 DB에서도 그대로 통과합니다.

| 음식점 | 카테고리 | 대표 메뉴 (메뉴 ID) | 배달팁 | 타 플랫폼 비교 성격 |
| --- | --- | --- | ---: | --- |
| 311 돌담비빔밥 | 한식 | 비빔밥 (4111) | 2,000 | 소량은 당사최저가, 대량 주문은 보장 |
| 312 홍운반점 | 중식 | 짜장면 (4121) | 1,500 | A만 입점, 보장과 10% 초과가 섞임 |
| 313 스시하루 | 일식 | 연어초밥 (4131) | 3,000 | 대부분 보장 |
| 314 화덕공방 | 피자 | 페퍼로니피자 (4141) | 3,500 | B만 입점, 페퍼로니는 10% 초과 |
| 315 버거스탠드 | 햄버거 | 치즈버거 (4151) | 2,500 | 항상 당사최저가 |
| 316 그린볼 | 샐러드 | 닭가슴살샐러드 (4161) | 0 | 일부 메뉴 타사 가격 없음 → 비교가능플랫폼없음 |
| 317 사이공키친 | 아시안 | 쌀국수 (4171) | 2,000 | 보장 |
| 318 달콤제작소 | 카페·디저트 | 딸기케이크 (4181) | 3,000 | 케이크는 보장, 음료는 타사 가격 없음 |
| 319 소담보쌈 | 족발·보쌈 | 보쌈 (4191) | 4,000 | 대부분 10% 초과(할인 없음) |
| 320 골목떡볶이 | 분식 | 떡볶이 (4201) | 2,500 | 소액 보장 |

- 메뉴 ID 규칙: `4` + 음식점 번호 뒤 두 자리 + `1~6` (예: 317의 메뉴는 4171~4176, 1번이 대표 메뉴). 음식점마다 메뉴 6개, 이미지 경로는 비워 두고 프론트가 ID로 대표 이미지를 고릅니다.
- 계정(비밀번호 모두 `password123`, 가상 인물·가짜 번호): 점주 211~220 = 음식점 311~320 (로그인 ID 사업자번호 `211-81-10211` ~ `220-81-10220`), 고객 151~160 (`jiwoo.seo@bigyo.eat` 등, 배송지 651~660), 라이더 511~514 (`010-5555-0511` ~ `0514`, 514는 비활동).
- 과거 주문 1101~1149 (2026-09-04 ~ 12-14): 모두 배달완료 또는 거절(2건)이며 **진행 중인 배달은 없습니다**. 음식점마다 배달완료 3건 이상, 리뷰 41건(평점 2~5). 금액·수수료·최저가 보장 판정(보장 25 / 10% 초과 10 / 당사최저가 9 / 비교불가 5)은 앱과 같은 계산으로 만들었고 테스트가 실제 DB에서 다시 확인합니다. 고객 101(`customer@bigyo.eat`)의 주문 내역에도 과거 주문 6건이 보입니다.
- 정산 이력: 9·10월 지급완료, 11월 지급대기, 12월은 미정산(관리자 정산 대상으로 보임). 정산 ID는 3901~ / 4901~ 을 써서 시나리오 8의 4001 / 5001이 그대로 생성되고, 10월 미정산 거래는 여전히 주문 1001(음식점 301·라이더 501)뿐이며 음식점 302는 정산 0건입니다.
- 안전성: 한 트랜잭션, `INSERT ... ON CONFLICT DO NOTHING`만 사용(DROP·DELETE·TRUNCATE 없음). 같은 ID가 이미 다른 데이터로 쓰이고 있으면 그 항목과 딸린 행만 건너뛰고 기존 행은 건드리지 않습니다. IDENTITY 시퀀스는 올리기만 합니다.

| 적용 대상 | 방법 |
| --- | --- |
| 새로 만드는 로컬 DB | `npm run db:reset` (스키마+시드+카탈로그) |
| 이미 쓰던 로컬 DB | `cd backend && npm run db:catalog` 또는 `psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f src/db/demo-catalog.sql` |
| Docker 새 볼륨 | 자동 (`03-demo-catalog.sql`) |
| Docker 기존 볼륨 | `docker compose cp backend/src/db/demo-catalog.sql db:/tmp/demo-catalog.sql` 후 `docker compose exec db psql -v ON_ERROR_STOP=1 -U bigyo -d bigyo_eat -f /tmp/demo-catalog.sql` (PowerShell·cmd·macOS 공통) |
| Render | 자동 (빈 DB면 함께, 기존 DB면 카탈로그가 없을 때 한 번) |

### 구현 시 결정한 사항 (SPEC §12)

- 관리자: 테이블 없이 환경변수 계정 1개, JWT(역할·ID 포함) 인증
- 배달료: 고정 3,000원 (`backend/src/constants`), 수수료율 10%, 수수료는 원 미만 버림
- 점주 로그인 ID: 사업자등록번호 / 라이더: 연락처 / 고객: 이메일
- 테이블·컬럼명: 영문 snake_case ([대응표](backend/src/db/NAMING.md))
- 주문에 쓰인 배송지·메뉴 삭제는 409 (수정은 가능, 과거 주문은 복사본 유지)
- 이미지: `backend/uploads/`에 저장, DB에는 `/uploads/파일명`만
- 결제 중복 방지: 클라이언트 요청 키 → `orders.idempotency_key` (고객별 UNIQUE)
- 가격 비교 미리보기·주문 확정은 같은 함수(`pricing.service.comparePrices`)와 같은 단일 SQL 스냅샷을 쓰며, 확정 시 금액이 다르면 409 `PRICE_CHANGED`와 새 금액을 돌려줌
- 정산 대상이 0건이면 409 `NO_SETTLEMENT_TARGETS` (정산 미생성)
- 라이더 위치: 동의 + 페이지가 보이는 동안만 약 10초 주기 전송, 30초보다 오래된 GPS 값은 보내지 않음. 배차 대기 목록에는 고객 연락처·상세 주소를 노출하지 않음
- 지도: Leaflet + OpenStreetMap 타일 (인터넷 연결 필요)

### API 요약

모든 경로는 `/api` 아래입니다. 오류 응답은 `{ "error": { "code", "message", "details?" } }`.

| 모듈 | 경로 |
| --- | --- |
| auth | `POST /auth/{customer\|owner\|rider}/signup`, `POST /auth/{customer\|owner\|rider\|admin}/login` |
| customer | `GET·PATCH /me`, `GET·POST /me/addresses`, `PATCH·DELETE /me/addresses/:id` |
| restaurant | `GET /restaurants`, `GET /restaurants/:id`, `GET /restaurants/:id/reviews`, `GET·POST /owner/restaurants`, `PATCH /owner/restaurants/:id`, `POST /owner/restaurants/:id/menus`, `PATCH·DELETE /owner/restaurants/:id/menus/:menuId` (multipart `image`) |
| pricing | `POST /price-compare`, `GET·POST /admin/platforms`, `PATCH·DELETE /admin/platforms/:id`, `GET·PUT /admin/platforms/:id/listings`, `DELETE /admin/platforms/:id/listings/:restaurantId`, `GET·PUT /admin/menu-prices`, `DELETE /admin/menu-prices/:menuId/:platformId`, `GET /admin/guarantees` |
| order | `POST·GET /orders`, `GET /orders/:id`, `POST /orders/:id/review`, `GET /owner/orders`, `POST /owner/orders/:id/{accept\|reject\|cooked}` |
| delivery | `GET /rider/deliveries/{available\|mine}`, `POST /rider/deliveries/:id/{accept\|pickup\|complete}`, `PUT /rider/deliveries/:id/location`, `GET /orders/:id/delivery`, `GET /orders/:id/delivery/location` |
| settlement | `POST /admin/settlements/{restaurant\|rider}`, `PATCH /admin/settlements/:type/:id/paid`, `GET /admin/settlements`, `GET /admin/settlement-targets`, `GET /admin/remainders`, `GET /owner/settlements`, `GET /rider/settlements` |

## 팀원

| 이름 | 역할 |
| --- | --- |
| 유태식 (팀장) | DB 설계, 백엔드, 일정 관리 |
| 윤진영 | DB 설계, 백엔드 |
| 양재웅 | DB 설계, 백엔드 |
| 신태현 | DB 설계, 프론트엔드 |
| 왕혜영 | DB 설계, 프론트엔드 |

## 확인이 필요한 설계 사항

- **관리자:** 사용자 역할에는 있지만 ERD에는 관리자 테이블이 없습니다. → 구현은 SPEC §12 제안대로 환경변수 계정 1개를 사용합니다.
- **배달료:** 배달 생성 시 라이더 지급 배달료를 기록하지만 금액을 정하는 규칙이 없습니다. → 구현은 시연용 고정값 3,000원을 사용합니다.

그 밖의 결정 사항과 제안안은 [SPEC.md](SPEC.md) 12장에 정리되어 있습니다.
