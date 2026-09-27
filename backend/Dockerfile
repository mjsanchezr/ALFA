# Imagen del backend: sirve la API y, con otro comando, el worker de notificaciones.
# Se construye desde la raíz del repositorio: docker build -f backend/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace shared --workspace backend --include-workspace-root --ignore-scripts
COPY shared shared
COPY backend backend
RUN npm run build -w shared && npm run build -w backend

FROM node:24-alpine AS produccion
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace shared --workspace backend --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/backend/dist backend/dist
COPY backend/db backend/db
COPY docs/api/openapi.yaml docs/api/openapi.yaml
WORKDIR /app/backend
USER node
EXPOSE 3000
# Aplica migraciones pendientes y arranca la API
CMD ["sh", "-c", "node dist/scripts/migrar.js && node dist/src/server.js"]
