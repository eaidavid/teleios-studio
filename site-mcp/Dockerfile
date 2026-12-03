# MCP do site da Agência Teleios. Construa a partir da RAIZ do repositório:
#   docker build -f site-mcp/Dockerfile -t teleios-site-mcp .
FROM node:22-alpine
ENV NODE_ENV=production SITE_ROOT=/app PORT=3100
WORKDIR /app/site-mcp
COPY site-mcp/package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY site-mcp/src ./src
# Fontes do conteúdo (uma fonte de verdade só: o próprio site)
COPY frontend/src/content.js /app/frontend/src/content.js
COPY DESIGN.md /app/DESIGN.md
COPY brand /app/brand
EXPOSE 3100
USER node
CMD ["node", "src/http.js"]
