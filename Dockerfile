# syntax=docker/dockerfile:1
# 비교잇 앱 이미지: React 빌드 결과를 Express 백엔드가 같은 포트에서 제공한다.
# 빌드: docker compose up --build (루트의 compose.yaml 참고)

ARG NODE_IMAGE=node:22-alpine
ARG POSTGRES_IMAGE=postgres:17-alpine

# 0) DB 이미지: schema.sql·seed.sql·demo-catalog.sql 을 초기화 스크립트로 포함 (데이터 볼륨이 비어 있는 첫 실행에만 이름 순서대로 실행됨)
FROM ${POSTGRES_IMAGE} AS db
COPY --chmod=0444 backend/src/db/schema.sql /docker-entrypoint-initdb.d/01-schema.sql
COPY --chmod=0444 backend/src/db/seed.sql /docker-entrypoint-initdb.d/02-seed.sql
COPY --chmod=0444 backend/src/db/demo-catalog.sql /docker-entrypoint-initdb.d/03-demo-catalog.sql

# 1) 프론트엔드 빌드 (Vite → frontend/dist)
FROM ${NODE_IMAGE} AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# 2) 백엔드 운영 의존성만 설치
FROM ${NODE_IMAGE} AS backend-deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund

# 3) 실행 이미지 (빌드 도구·소스맵·devDependencies 없음)
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app/backend
COPY --from=backend-deps /app/backend/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
COPY --from=frontend-build /app/frontend/dist /app/frontend/dist
# 업로드 폴더는 named volume 으로 마운트된다. 미리 만들어 두면 첫 마운트 때 소유권(node)이 볼륨에 복사된다.
RUN mkdir -p /app/backend/uploads && chown node:node /app/backend/uploads
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
