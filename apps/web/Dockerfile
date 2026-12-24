# สร้างจาก root ของ repo: docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "@expense-planner/web..."
COPY packages/shared packages/shared
COPY apps/web apps/web
# ค่าสาธารณะที่ฝังใน build ห้ามส่งความลับผ่าน ARG
ARG NEXT_PUBLIC_APP_ZONE=prod
ARG API_INTERNAL_URL
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
RUN test -n "$API_INTERNAL_URL" && pnpm --filter "@expense-planner/web..." build

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone .
COPY --from=build --chown=node:node /repo/apps/web/.next/static apps/web/.next/static
USER node
CMD ["node", "apps/web/server.js"]
