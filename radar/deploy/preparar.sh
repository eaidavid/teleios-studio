#!/usr/bin/env bash
# Deixa a VPS pronta para a vFINAL. Rodar de novo é seguro.
#   preparar.sh           escreve as variáveis novas, a rota do domínio da agência e o agendamento do backup
#   preparar.sh conferir  testa a rota pública; se não responder, volta os links para o endereço do Radar
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
AGENCIA="${AGENCIA:-agenciateleios.com.br}"
[ -f .env ] || { echo 'Falta o .env do Radar.'; exit 1; }
tem() { grep -qE "^$1=." .env; }
por() { sed -i "/^$1=/d" .env; [ -z "$(tail -c1 .env)" ] || echo >> .env; printf '%s=%s\n' "$1" "$2" >> .env; }
valor() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }

if [ "${1:-}" = conferir ]; then
  [ -f docker-compose.publico.yml ] || exit 0
  for _ in $(seq 1 12); do
    if curl -sS --max-time 8 "https://$AGENCIA/presente/teste-de-rota" 2>/dev/null | grep -q 'Presente não encontrado'; then echo "Presente e proposta no ar em https://$AGENCIA"; exit 0; fi
    sleep 5
  done
  RADAR="$(valor PUBLIC_URL)"
  echo "A rota https://$AGENCIA/presente não respondeu. Os links voltam para $RADAR até a rota funcionar."
  por PRESENTE_URL "$RADAR/presente"; por VENDA_URL "$RADAR"
  DC=(docker compose -p teleios-radar -f docker-compose.yml); [ ! -f docker-compose.vps.yml ] || DC+=(-f docker-compose.vps.yml); DC+=(-f docker-compose.publico.yml)
  RADAR2_BACKUP_CONFIRMED=1 "${DC[@]}" up -d --no-build --no-deps radar
  exit 1
fi

tem BACKUP_PASSPHRASE || por BACKUP_PASSPHRASE "$(openssl rand -hex 32)"
# Rota do domínio da agência: só estes caminhos vêm para o Radar; o resto continua no site
if [ -f docker-compose.vps.yml ]; then
  EP="$(grep -oE 'routers\.radar\.entrypoints=[^ ]+' docker-compose.vps.yml | cut -d= -f2 || true)"
  RES="$(grep -oE 'routers\.radar\.tls\.certresolver=[^ ]+' docker-compose.vps.yml | cut -d= -f2 || true)"
  cat > docker-compose.publico.yml <<YML
services:
  radar:
    labels:
      - traefik.http.routers.radar-publico.rule=Host(\`$AGENCIA\`) && (PathPrefix(\`/presente/\`) || PathPrefix(\`/proposta/\`) || PathPrefix(\`/contrato/\`) || PathPrefix(\`/pagar/\`))
      - traefik.http.routers.radar-publico.priority=1000
      - traefik.http.routers.radar-publico.entrypoints=${EP:-https}
      - traefik.http.routers.radar-publico.tls=true
      - traefik.http.routers.radar-publico.tls.certresolver=${RES:-letsencrypt}
      - traefik.http.routers.radar-publico.service=radar
      - traefik.http.routers.radar.service=radar
      - traefik.http.routers.radar-http.service=radar
YML
  por PRESENTE_URL "https://$AGENCIA/presente"; por VENDA_URL "https://$AGENCIA"
fi
# Backup diário às 3h40, com registro em /var/log/teleios-radar-backup.log
if [ -d /etc/cron.d ]; then
  echo "40 3 * * * root bash $PWD/deploy/backup.sh >> /var/log/teleios-radar-backup.log 2>&1" > /etc/cron.d/teleios-radar-backup
  chmod 644 /etc/cron.d/teleios-radar-backup
fi
echo 'Preparação concluída.'
