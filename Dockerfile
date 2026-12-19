FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/mpp-core/package.json ./packages/mpp-core/
COPY server/package.json ./server/
COPY web/package.json ./web/
RUN npm ci
COPY packages/mpp-core ./packages/mpp-core
COPY server ./server
RUN npm --workspace=packages/mpp-core run build && npm --workspace=server run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/mpp-core ./packages/mpp-core
COPY --from=builder /app/server ./server
EXPOSE 4020
CMD ["node", "server/dist/index.js"]
