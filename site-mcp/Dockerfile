# MCP do site da Agência Teleios. Construa a partir da RAIZ do repositório:
#   docker build -f site-mcp/Dockerfile -t teleios-site-mcp .
FROM node:22-alpine
RUN apk add --no-cache git
ENV NODE_ENV=production SITE_ROOT=/app PORT=3100 WORK_DIR=/data/repo
WORKDIR /app/site-mcp
COPY site-mcp/package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY site-mcp/src ./src
# Conteúdo para o modo só leitura (sem GITHUB_TOKEN). Com GITHUB_TOKEN, lê da cópia em /data/repo.
COPY frontend/src/content.js /app/frontend/src/content.js
COPY DESIGN.md /app/DESIGN.md
COPY brand /app/brand
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3100
USER node
CMD ["node", "src/http.js"]
