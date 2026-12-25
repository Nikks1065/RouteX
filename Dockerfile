# Stage 1: Compile C++14/17 RouteX Algorithm Engine
FROM gcc:13 AS engine-builder
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*
WORKDIR /engine
COPY engine/ .
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build && ctest --test-dir build --output-on-failure

# Stage 2: Build React + TypeScript Frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

# Stage 3: Production Node.js Server (serves API + built UI + C++ binary)
FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV ENGINE_PATH=/app/engine/build/routex_engine
ENV DB_PATH=/app/backend/data/routex.db

COPY --from=engine-builder /engine/build/routex_engine /app/engine/build/routex_engine
COPY --from=frontend-builder /frontend/dist /app/frontend/dist
COPY backend/package*.json /app/backend/
WORKDIR /app/backend
RUN npm ci --omit=dev
COPY backend/ /app/backend/

EXPOSE 4000
CMD ["node", "src/server.js"]
