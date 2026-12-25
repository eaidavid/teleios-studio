#!/usr/bin/env bash
# Restaura um backup num Postgres descartável e confere os dados. Não toca no Radar que está no ar.
#   bash deploy/testar-restauracao.sh             usa a cópia mais nova da VPS
#   bash deploy/testar-restauracao.sh --de-fora   baixa a mais nova de BACKUP_REMOTE (o teste que vale)
set -Eeuo pipefail
umask 077
cd "$(dirname "$0")/.."
valor() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
export BACKUP_PASSPHRASE="${BACKUP_PASSPHRASE:-$(valor BACKUP_PASSPHRASE)}"
DEST="${BACKUP_DIR:-/data/backups/teleios-radar-diario}"; TMP="$(mktemp -d)"; NOME="radar-restauracao-$$"
trap 'docker rm -f "$NOME" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
if [ "${1:-}" = --de-fora ]; then
  R="$(valor BACKUP_REMOTE)"; U="$(rclone lsf "$R" --include 'radar-*.tar.enc' | sort | tail -1)"; [ -n "$U" ] || { echo 'Nenhuma cópia fora da VPS.'; exit 1; }
  rclone copyto "$R/$U" "$TMP/b.enc"; echo "Cópia de fora: $U"
else
  U="$(ls -1 "$DEST"/radar-*.tar.enc 2>/dev/null | tail -1)"; [ -n "$U" ] || { echo 'Nenhuma cópia encontrada.'; exit 1; }
  cp "$U" "$TMP/b.enc"; echo "Cópia: $(basename "$U")"
fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$TMP/b.enc" | tar -C "$TMP" -xf -
docker run -d --name "$NOME" --network none -e POSTGRES_USER=radar -e POSTGRES_DB=radar -e POSTGRES_PASSWORD=teste postgres:16-alpine >/dev/null
for _ in $(seq 1 60); do docker exec "$NOME" pg_isready -h 127.0.0.1 -U radar >/dev/null 2>&1 && break; sleep 1; done
docker exec -i "$NOME" pg_restore -U radar -d radar --exit-on-error < "$TMP/radar.dump"
VEIO="$(docker exec "$NOME" psql -U radar -d radar -Atc "select (select count(*) from leads), (select count(*) from presentes), (select count(*) from contratos)")"
ERA="$(cat "$TMP/contagem.txt")"
tar -tf "$TMP/whatsapp.tar" | grep -q 'wa-auth/creds.json' && echo 'Sessão do WhatsApp: está na cópia' || echo 'Sessão do WhatsApp: não havia número conectado na hora da cópia'
echo "Leads | presentes | contratos na cópia: $ERA · restaurados: $VEIO"
# A contagem é tirada logo depois do dump: um lead que entrou nesse segundo aparece como diferença
[ "$ERA" = "$VEIO" ] && echo 'Restauração conferida.' || { echo 'As contagens não batem. Confira antes de confiar nesta cópia.'; exit 1; }
