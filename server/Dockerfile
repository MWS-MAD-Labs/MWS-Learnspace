FROM oven/bun:1.3.14 AS build

WORKDIR /app
ENV DATABASE_URL="postgresql://learnspace:build-only@127.0.0.1:5432/mws_learnspace?schema=public"

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run db:generate

FROM oven/bun:1.3.14 AS app

WORKDIR /app
ENV NODE_ENV="production"

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/src ./src

EXPOSE 3020

CMD ["sh", "-c", "bunx prisma migrate deploy && bun run src/index.ts"]
