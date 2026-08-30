FROM node:20-bookworm-slim

WORKDIR /app

COPY package*.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY backend backend
COPY prisma prisma
RUN npx prisma generate --schema prisma/schema.prisma
RUN npm run build:backend

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "backend/dist/server.js"]
