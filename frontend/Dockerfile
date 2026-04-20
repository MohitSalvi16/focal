FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app

RUN npm install --global --no-audit --no-fund serve@14 \
  && apk add --no-cache tini

COPY --from=build /app/dist ./dist

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

USER node

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "serve -s dist -l ${PORT}"]
