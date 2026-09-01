#!/bin/sh
set -eu

npx prisma migrate deploy --schema prisma/schema.prisma
npx tsx prisma/seed.ts
exec node backend/dist/server.js
