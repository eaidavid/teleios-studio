#!/usr/bin/env bash
# Cópia diária do Radar: banco + sessão do WhatsApp + .env, criptografada.
# Guarda os últimos 14 dias aqui e fora da VPS (BACKUP_REMOTE, pelo rclone).
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
exec 9>/var/lock/teleios-radar-backup.lock; flock -n 9 || { echo 'Já existe um backup rodando.'; exit 0; }
valor() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
DC=(docker compose -p teleios-radar -f docker-compose.yml); [ ! -f docker-compose.vps.yml ] || DC+=(-f docker-compose.vps.yml)
DEST="${BACKUP_DIR:-/data/backups/teleios-radar-diario}"; DIAS=14
NOME="radar-$(date -u +%Y%m%dT%H%M%SZ).tar.enc"; TMP="$(mktemp -d)"
export BACKUP_PASSPHRASE="$(valor BACKUP_PASSPHRASE)"; REMOTO="$(valor BACKUP_REMOTE)"
status() { printf '{"em":%s,"ok":%s,"fora":%s,"msg":"%s"}' "$(date +%s000)" "$1" "$2" "$3" | "${DC[@]}" exec -T radar sh -c 'cat > /data/backup-status.json' || true; }
trap 'rm -rf "$TMP"' EXIT
trap 'status false false "O backup de hoje falhou. Veja /var/log/teleios-radar-backup.log"; echo "$(date "+%F %T") FALHOU"' ERR
[ -n "$BACKUP_PASSPHRASE" ] || { echo 'Falta BACKUP_PASSPHRASE. Rode deploy/preparar.sh.'; false; }
mkdir -p "$DEST"

"${DC[@]}" exec -T db pg_dump -U radar -d radar -Fc > "$TMP/radar.dump"
"${DC[@]}" exec -T db pg_restore --list < "$TMP/radar.dump" > /dev/null
# contagem no momento da cópia: a restauração de teste compara com ela
"${DC[@]}" exec -T db psql -U radar -d radar -Atc "select (select count(*) from leads), (select count(*) from presentes), (select count(*) from contratos)" > "$TMP/contagem.txt"
"${DC[@]}" exec -T radar tar -C /data -cf - wa-auth > "$TMP/whatsapp.tar"
cp .env "$TMP/env"
tar -C "$TMP" -cf - radar.dump contagem.txt whatsapp.tar env | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$DEST/$NOME.parte"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$DEST/$NOME.parte" | tar -tf - > /dev/null
mv "$DEST/$NOME.parte" "$DEST/$NOME"

if [ -n "$REMOTO" ]; then
  command -v rclone > /dev/null || { echo 'Falta o rclone: apt-get install -y rclone && rclone config'; false; }
  rclone copyto "$DEST/$NOME" "$REMOTO/$NOME"
  [ "$(rclone lsf --format s "$REMOTO/$NOME")" = "$(stat -c %s "$DEST/$NOME")" ]
  rclone delete --min-age "${DIAS}d" --include 'radar-*.tar.enc' "$REMOTO"
  status true true "Cópia feita e enviada para fora da VPS."
else
  status true false "Cópia feita só dentro da VPS. Configure BACKUP_REMOTE para mandar para fora."
fi
find "$DEST" -name 'radar-*.tar.enc' -mtime "+$DIAS" -delete; find "$DEST" -name '*.parte' -mmin +120 -delete
echo "$(date '+%F %T') ok: $NOME"
