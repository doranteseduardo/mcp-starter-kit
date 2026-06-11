FROM node:22-alpine AS builder

RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY config.ts ./
COPY src/ ./src/
COPY indexer/ ./indexer/

RUN npm run build


FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY package*.json ./

# DB is downloaded at runtime — set KB_URL env var
ENV KB_URL=""

EXPOSE 3002

CMD ["node", "dist/src/index.js"]
