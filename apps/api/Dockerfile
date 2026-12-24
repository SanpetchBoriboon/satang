# สร้างจาก root ของ repo: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter "@expense-planner/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter "@expense-planner/api..." build \
 && pnpm --filter @expense-planner/api deploy --prod /out \
 && rm -rf /out/src /out/test

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
CMD ["node", "dist/main.js"]
