# Minimal Node image for NestJS
FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
# Clean any stale outputs to avoid mixing dist/src and dist/modules
RUN rm -rf dist && npx nest build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=base /app/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm prune --omit=dev
COPY --from=base /app/dist ./dist
EXPOSE 3000
CMD ["node", "dist/main.js"]
