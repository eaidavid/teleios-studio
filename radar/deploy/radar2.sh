#!/usr/bin/env bash
# Executar a partir da cópia revisada da branch. Apenas serviços do Radar.
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
DC=(docker compose -p teleios-radar -f docker-compose.yml)
[[ ! -f docker-compose.vps.yml ]] || DC+=(-f docker-compose.vps.yml)
bash deploy/preparar.sh || echo 'Aviso: a preparação (endereço público e backup) não terminou. O Radar segue sem ela.'
[[ ! -f docker-compose.publico.yml ]] || DC+=(-f docker-compose.publico.yml)
docker info >/dev/null
[[ -f .env ]] || { echo 'Falta o .env existente do Radar. Não gere outras credenciais.'; exit 1; }
BACKUP="/data/backups/teleios-radar/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP"
chmod 700 "$BACKUP"
CONTAINER="$("${DC[@]}" ps -q radar)"
[[ -n "$CONTAINER" ]] || { echo 'Serviço radar atual não encontrado. Verifique o projeto Compose.'; exit 1; }
IMAGE="$(docker inspect --format '{{.Image}}' "$CONTAINER")"
docker image tag "$IMAGE" "teleios-radar:rollback-$(basename "$BACKUP")"
printf '%s\n' "$IMAGE" > "$BACKUP/image"
git rev-parse HEAD > "$BACKUP/commit"
"${DC[@]}" exec -T db pg_dump -U radar -d radar -Fc > "$BACKUP/radar.dump"
[[ -s "$BACKUP/radar.dump" ]] || { echo 'Backup vazio. Publicação interrompida.'; exit 1; }
"${DC[@]}" exec -T db pg_restore --list < "$BACKUP/radar.dump" > "$BACKUP/backup-index.txt"
cp -p .env "$BACKUP/env"
echo "Backup validado em $BACKUP"
rollback() {
  code=$?
  trap - ERR
  "${DC[@]}" logs --no-color --tail 120 radar > "$BACKUP/failure.log" 2>&1 || true
  echo "Falha na publicação (código $code). Restaurando somente a imagem anterior."
  cat > "$BACKUP/rollback.yml" <<YML
services:
  radar:
    image: $IMAGE
YML
  "${DC[@]}" -f "$BACKUP/rollback.yml" up -d --no-build --no-deps radar
  echo "Migration aditiva preservada; nenhum volume foi removido. Erro: $BACKUP/failure.log"
  exit "$code"
}
trap rollback ERR
"${DC[@]}" build radar
export RADAR2_BACKUP_CONFIRMED=1
"${DC[@]}" up -d --no-deps radar
for attempt in $(seq 1 40); do
  if "${DC[@]}" exec -T radar node -e 'fetch("http://127.0.0.1:3000/api/health").then(async r=>{if(!r.ok||(await r.json()).ok!==true)process.exit(1)}).catch(()=>process.exit(1))'; then OK=1; break; fi
  sleep 3
done
[[ "${OK:-0}" == 1 ]]
"${DC[@]}" logs --no-color --since 3m radar > "$BACKUP/startup.log"
"${DC[@]}" exec -T radar node --input-type=module -e 'import {q,pool} from "./api/src/db.js";try{const r=await q("select version from schema_migrations where version=any($1)",[["002-intelligence","003-vfinal"]]);if(r.rows.length!==2)process.exitCode=1;}finally{await pool.end();}'
trap - ERR
bash deploy/preparar.sh conferir || true
echo 'Radar: health e migrations confirmados. Faça o smoke de diagnóstico e MCP antes de concluir a publicação.'
