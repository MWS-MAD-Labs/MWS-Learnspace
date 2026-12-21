FROM oven/bun:1.3.14 AS build

WORKDIR /app
ARG PUBLIC_HUB_BASE_URL
ARG PUBLIC_APP_BASE_PATH="/learnspace"
ENV PUBLIC_HUB_BASE_URL="${PUBLIC_HUB_BASE_URL}"
ENV PUBLIC_APP_BASE_PATH="${PUBLIC_APP_BASE_PATH}"

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 80
