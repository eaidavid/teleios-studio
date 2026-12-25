#!/usr/bin/env bash
# Gera um token novo para o conector do Claude e reinicia só o Radar. O link antigo para de funcionar.
set -euo pipefail
cd "$(dirname "$0")/.."
NOVO="$(openssl rand -hex 24)"
sed -i '/^MCP_TOKEN=/d' .env; [ -z "$(tail -c1 .env)" ] || echo >> .env; echo "MCP_TOKEN=$NOVO" >> .env
DC=(docker compose -p teleios-radar -f docker-compose.yml); [ ! -f docker-compose.vps.yml ] || DC+=(-f docker-compose.vps.yml); [ ! -f docker-compose.publico.yml ] || DC+=(-f docker-compose.publico.yml)
RADAR2_BACKUP_CONFIRMED=1 "${DC[@]}" up -d --no-build --no-deps radar
URL="$(grep -E '^PUBLIC_URL=' .env | tail -1 | cut -d= -f2-)"
for _ in $(seq 1 30); do
  C="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -X POST "$URL/mcp/$NOVO" -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' || true)"
  [ "$C" = 200 ] && break; sleep 2
done
[ "$C" = 200 ] && echo 'Conector respondendo.' || echo "O conector respondeu HTTP $C. Veja os registros do Radar."
echo; echo 'Cole este endereço em claude.ai → Configurações → Conectores (é uma senha, não compartilhe):'; echo "$URL/mcp/$NOVO"
