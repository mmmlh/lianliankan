FROM node:20-bookworm

WORKDIR /app

COPY package*.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --include=dev --no-audit --no-fund

COPY backend backend
COPY prisma prisma
RUN npx prisma generate --schema prisma/schema.prisma
RUN npm run build:backend
RUN chmod +x backend/scripts/entrypoint.sh

ENV NODE_ENV=production
EXPOSE 3000

CMD ["./backend/scripts/entrypoint.sh"]
