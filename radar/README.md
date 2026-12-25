# Teleios Radar

Sistema interno de prospecção da Agência Teleios: acha empresas, analisa o digital delas com IA,
aborda pelo WhatsApp com ritmo seguro e entrega as respostas quentes para a equipe.

## O caminho de uma venda

| Etapa | Onde | O que acontece |
|---|---|---|
| Achar | Campanhas | Cada campanha tem dia e hora. Uma busca por vez; nomes limpos e fora do nicho descartado |
| Escolher | Leads, Ligar agora | Nota de oportunidade com teto: menos de 15 avaliações, no máximo 50; nota abaixo de 4,3, no máximo 40 |
| Presente | Ficha do lead | Página com bio, capas, posts e Reels. As aberturas da equipe não contam |
| Abordar | WhatsApp, Ligar agora | Primeira mensagem A/B sem link, retorno nos dias 2 e 5, roteiro e resultado da ligação |
| Responder | Conversas, Hoje | A resposta é classificada, o robô para e a conversa sobe para "Precisa de você" |
| Fechar | Ficha do lead → Negócio | Proposta com aceite, contrato com registro de data, hora e IP, e link de pagamento |
| Entregar | Clientes | Checklist de 7 dias úteis, mensalidade, relatório do dia 5 e renovação |

Busca global: `Ctrl+K`. Preço, escopo, mensagens, objeções e checklist ficam em `web/src/data/comercial.js`.

Antes da primeira proposta, preencha **Configurações → Vitrine e cobrança** (nome, CNPJ, endereço e chave Pix).
Sem `ASAAS_API_KEY`, a cobrança sai só por Pix e o pagamento é marcado à mão.

## Pix e comprovante

1. A cobrança gera um link com QR do Pix e o valor certo, usando a chave de Configurações.
2. "Mandar o Pix no WhatsApp" envia o link e pede o comprovante.
3. Foto ou PDF de quem tem Pix em aberto fica guardado e entra na fila do Claude.
4. O Claude lê (`ver_comprovante`, `ler_comprovante`) e o Radar compara valor, recebedor, data e repetição.
5. A leitura nunca dá baixa. Confira o extrato e toque em "Recebi".

## Backup

- `deploy/backup.sh` roda às 3h40: banco e sessão do WhatsApp, criptografados, com 14 dias guardados.
- `BACKUP_REMOTE` (rclone) manda uma cópia para fora da VPS. Sem ele, a cópia fica só na VPS.
- Guarde `BACKUP_PASSPHRASE` em outro lugar. Sem ela, o backup não abre.
- `deploy/testar-restauracao.sh --de-fora` restaura a última cópia num banco separado e confere os números. Rode uma vez por mês.

## Manutenção

| Preciso de | Comando na VPS |
|---|---|
| Trocar o endereço do conector do Claude | `bash deploy/novo-token.sh` |
| Definir uma senha nova | `docker compose -p teleios-radar exec radar node api/src/cli.js senha <email>` |
| Ver os erros do servidor | Configurações → Erros |
| Aviso de queda | `deploy/monitor.yml` (Uptime Kuma) |

A VPS atualiza sozinha a cada 5 minutos a partir da `main`, com volta automática se a versão nova não subir.

## Servidor (VPS com Coolify)

Uma imagem só serve o painel, a API, o MCP e as páginas-prévia. O `docker-compose.yml` sobe três serviços:
- `radar`: painel, API e MCP, na porta 3000;
- `db`: Postgres 16;
- `google-maps-scraper`: o Caçador (gosom, MIT).

1. **DNS:** crie um registro A `radar` apontando para o IP da VPS.
2. **Coolify:** crie um novo recurso do tipo Docker Compose a partir deste repositório, com arquivo `radar/docker-compose.yml`. Use o domínio `https://radar.agenciateleios.com.br` no serviço `radar`, porta 3000.
3. **Environment Variables** (veja `.env.example`):
   - `POSTGRES_PASSWORD` e `ADMIN_PASSWORD`;
   - `MCP_TOKEN`, que você gera com `openssl rand -hex 24`.
4. **Deploy.** O primeiro acesso cria o usuário `eaidaviddev@gmail.com` com a senha de `ADMIN_PASSWORD`.

### Claude via MCP
Em claude.ai, vá em Configurações → Conectores → Adicionar conector personalizado e use a URL
`https://radar.agenciateleios.com.br/mcp/<MCP_TOKEN>`.

Ferramentas disponíveis:
- `buscar_leads`
- `ver_lead`
- `salvar_analise`
- `mover_etapa`
- `anotar`
- `catalogo_construtor`
- `criar_previa`, que devolve o link público `/p/<empresa>`
- `listar_previas`
- `criar_presente`, que devolve o link público `/presente/<empresa>`
- `preparar_mensagem`

**Fila do Claude:** no Radar, os botões "Pedir ao Claude" (lead, prévia, seleção em massa) e "Mandar para a fila" da Reunião da manhã guardam pedidos. No chat do Claude, diga **"Faz os pedidos do Radar"**: ele chama `ver_fila`, faz tudo e os links aparecem no painel. Ferramentas extras: `ver_fila`, `concluir_pedido`, `criar_campanha`, `status_busca`.

Exemplo de pedido livre: *"Pegue os 5 leads sem prévia com maior oportunidade, analise cada um e crie a prévia usando as cores da marca."*

### Caçador
Em Campanhas, use **Buscar agora** para rodar no Google Maps (gosom) ou **OSM** para rodar no OpenStreetMap, que é gratuito. A busca roda uma por vez, com ritmo baixo e sem rodízio de proxy. Empresas repetidas são ignoradas. Depois da busca, o Radar visita o site de cada empresa para pegar as cores da marca, o Instagram e o e-mail, além de checar celular, velocidade e agendamento.

### Rodar localmente
```
cd radar/web && npm i && VITE_BASE=/ npx vite build
cd ../api && npm i && DATABASE_URL=postgres://... ADMIN_EMAIL=... ADMIN_PASSWORD=... MCP_TOKEN=... node src/server.js
```
Sem servidor (por exemplo, no artifact), o painel cai no modo demonstração.
