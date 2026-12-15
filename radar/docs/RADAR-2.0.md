# Radar 2.0 — implementação e operação

Atualizado em 15/12/2026. Branch: `radar-2.0`, baseada em `f3b21aa`. Somente `radar/` foi alterado. A pasta de trabalho anterior de abordagens foi preservada separadamente.

## Atualização operacional desta rodada

- A ficha reúne inteligência programática e análise complementar em uma aba. A aba Negócio separa necessidade verificada, oferta de entrada, primeiro contato e próxima ação. As sugestões antigas permanecem acessíveis; preço e orçamento não são presumidos.
- A auditoria de website ganhou resumo visual por segurança, SEO básico, contato, configuração mobile e atributo alt. As evidências e as limitações continuam expansíveis. Não atribuir nota Lighthouse ou qualidade mobile por meta viewport.
- Leads têm lista e grade, preferência de visualização no navegador, filtros combináveis de cidade, temperatura, presença e conflitos. "Não localizado" exige evidência de coleta, enquanto campo vazio é desconhecido. Temperatura é oportunidade, separada de resposta/interesse. Foto não é inventada: o cartão usa avatar de texto.
- Uma campanha existente aceita até cinco nomes de cidades na varredura e cria uma tarefa territorial por cidade. Há seleção de estado e municípios da API de Localidades do IBGE com código oficial e cache de 30 dias; entrada manual continua disponível quando a fonte falha. A geocodificação valida cada cidade durante a execução. Erro após alguma tarefa deixa o número enfileirado explícito. A API externa ainda precisa de teste real na VPS.
- Mapa ganhou camada de concentração de leads com coordenadas reais, rotulada como amostra observada. Não é estimativa de mercado nem densidade populacional.
- Testes novos cobrem ausência de campo versus ausência verificada, score provisório e contrato de municípios IBGE com resposta controlada. Build Vite e testes unitários passaram. A mudança visual ainda precisa de revisão real em 360/768/1440 px.

**Ainda pendentes deste novo planejamento:** formulário de campanha em quatro etapas; seleção de bairros sob demanda por cidade; filtros salvos e colunas configuráveis; coleta adaptativa entre motores e validação real de IBGE/OSM/Kit; auditoria profunda com Chromium/Lighthouse; descoberta social aprofundada; diagnóstico editorial com variantes por segmento e imagens reais; campanha de comunicação com autorização/descadastro/API oficial; benchmark e revisão visual em produção. Não habilitar automação de WhatsApp sem consentimento e integração oficial.

## Estado real

Há implementação executável de coleta modular, varredura, fila persistente, normalização, enriquecimento HTTP, análise de avaliações, comparação, score, diagnósticos, publicação, eventos, histórico, monitoramento e ferramentas MCP. Não foi publicada na VPS. Não declarar a especificação integralmente concluída: os critérios que dependem de scraping real, Docker, revisão visual, desempenho e produção continuam pendentes.

| Frente | Implementado | Validação / limite |
| --- | --- | --- |
| Coletores | Adaptadores independentes Google atual, Scraper Kit e OSM; progresso parcial, filtros geográficos, resultados incrementais | Contrato testado com servidor controlado. Kit real ainda não executado nesta VPS. |
| Território | Cidade/coordenadas, raio, grade limitada, bairros OSM com cache e fallback explícito, cobertura por tarefas | Não promete cobertura integral; não subdivide automaticamente células saturadas. |
| Qualidade | Identificador externo, telefone normalizado, endereço/localização, evidência por campo e conflitos | Não funde filiais pelo nome/domínio isolados. Revisão de conflitos é visível; editor específico de resolução ainda pendente. |
| Enriquecimento | HTML da página e até duas páginas institucionais, canais públicos, e-mail, links sociais, metadados, assinaturas tecnológicas | Não presume atividade de anúncios a partir de pixel. Sem login em redes sociais. |
| Avaliações | Amostra, distribuição, datas quando disponíveis, respostas quando explícitas, 12 temas, recorrências e evidências | Classificação heurística, não leitura de intenções. Não generaliza a amostra. |
| Auditoria | HTTP/TLS, título, descrição, h1, viewport, atributo alt, contato, JSON-LD e sitemap | Básica. Não há Lighthouse, Core Web Vitals, teste visual mobile, acessibilidade completa ou verificação de todos os links. |
| Score | Fórmula determinística versionada, pesos/faixas configuráveis, dimensões, cobertura, confiança e critérios explicáveis | Atividade comercial é proxy limitado, nunca faturamento. Indicadores ausentes ficam inconclusivos. |
| Nichos | Regras de pertinência e objetivo comercial para solar, planejados, estética, odontologia, psicologia, locação, confecções, imobiliárias e B2B | Playbooks precisam de calibração com operação real. Não há promessa de conversão. |
| Diagnóstico | Documento sem IA, pontos fortes, limitações, evidências e recomendações, rascunho, publicação, revogação, validade, versões | Impressão tem CSS próprio; PDF depende de “Salvar como PDF” do navegador. Não há serviço de PDF dedicado. |
| Materiais | Links opcionais para Presente e site-prévia existentes no diagnóstico; painel de materiais na ficha | Gerar diagnóstico não envia mensagem nem altera etapa comercial. |
| Interesse | Evento assinado, vínculo com visita/versão, deduplicação, filtros de bots, tempo/leitura aproximados, score separado e pesos configuráveis | Visita anônima não identifica o empresário. Métricas podem sofrer automação sofisticada; não são prova de compra. |
| Operação | SSE autenticado, pausa/retomada/cancelamento, tentativas limitadas, recuperação por lease e lock global | Exclusão remota depende do suporte do provedor. Não simula pausa se ele recusar cancelar. |
| Histórico | Snapshots quando o conteúdo muda, versões de diagnóstico e monitoramento periódico optativo por API/MCP | Monitoramento consulta o site; não reconsulta automaticamente o Maps nem obtém métricas privadas de redes. |
| Mapa | Leaflet com coordenadas reais, agrupamento, filtros e áreas pesquisadas/pendentes | Sem heatmap estatístico ou ranking comercial de regiões nesta entrega. Tiles OSM para uso leve. |
| Segurança | Autenticação existente, validação Zod, proteção de origem, URLs públicas aleatórias, DTO público restrito, escape HTML/CSP, SSRF com DNS fixado, limites de bytes/tempo e retenção | Não é uma auditoria completa de todos os endpoints antigos do produto. |

## Decisões arquiteturais

- Preservar React/Vite, Fastify, Postgres, MCP, WhatsApp, Presentes e sites-prévia. Não adicionar Redis ou outra aplicação principal.
- Usar Postgres para tarefas, leases e exclusão mútua. Um worker global do novo motor; coletores de navegador executam fora do processo da API.
- Reaproveitar Node e Cheerio para o HTML; não adicionar Scrapy, BeautifulSoup e Crawlee para repetir o mesmo trabalho. Renderização JS e Lighthouse permanecem uma frente separada, condicionada à capacidade da VPS e ao isolamento do navegador.
- Preservar os coletores antigos, impedindo intencionalmente uma busca antiga e uma nova varredura simultâneas. O Kit adicional é optativo.
- O novo modelo de análise não transforma `false`, zero ou campo ausente do legado em uma falha comprovada. Rascunhos humanos antigos não foram apagados do banco.
- Não mandar conteúdo coletado para executar comandos ou decidir operações privilegiadas. O núcleo não exige IA, API paga ou cartão.

## Referências inspecionadas

- `Willclaf/garimpo`: `garimpo.py`, `diag.py`, instalador, README e créditos. MIT. Referência de tarefas progressivas, bairros, comparação e diagnóstico. Nenhum arquivo foi copiado para o Radar.
- `Mahanaicoach/google-maps-scraper-kit`, commit `afd698eb24e510a1a07accaf6fd42fb9a9d78b6c`: engine própria Python, API `/api/v1/jobs`, progresso, download e cancelamento. A licença desse commit é **AGPL-3.0**, diferente da referência MIT antiga citada pelo Garimpo. Foi mantido como serviço independente, não modificado, com repositório/licença disponíveis no container.
- O engine atual do Kit usa Chromium Debian. Não depende do binário antigo que exigia x86-64-v3. Ainda é necessário testar a imagem na arquitetura real da VPS.
- O ZIP do diagnóstico fornecido foi localizado, mas sua materialização falhou por indisponibilidade da transferência de arquivos. Não foi inspecionado visualmente. O gerador `diag.py` foi inspecionado; o layout Teleios é próprio.

## Arquivos e contratos

| Local | Responsabilidade |
| --- | --- |
| `web/src/data/intelligence.js` | Normalização, estados, evidências, deduplicação, avaliações, concorrência, score e documento público. |
| `api/src/intelligence/network.js` | Leitura HTTP limitada, DNS e bloqueio de redes privadas, robots.txt. |
| `api/src/intelligence/audit.js` | Extração e auditoria básica; nenhuma nota Lighthouse inventada. |
| `api/src/intelligence/collectors.js` | Contrato dos três provedores, normalização e resultados progressivos. |
| `api/src/intelligence/geo.js` | Grade e bairros. |
| `api/src/intelligence/service.js` | Fila, worker, consolidação, snapshots, diagnóstico, monitoramento e configurações. |
| `api/src/intelligence/routes.js` | API autenticada, SSE, preview privado, página/eventos públicos. |
| `api/src/intelligence/diagnosis.js` | HTML público, assinatura dos eventos e script de acompanhamento. |
| `api/src/intelligence/mcp.js` | Ferramentas novas, mantendo as anteriores. |
| `web/src/components/Intelligence*.jsx` | Ficha, diagnósticos e campanhas. |
| `web/src/components/TerritoryMap.jsx` | Mapa operacional com dados geográficos reais. |
| `api/src/migrations/002-intelligence.sql` | Migration aditiva e versionada. |

Evidência: `{ value, status, source, sourceUrl, collectedAt, confidence }`. Estados: `verified`, `inferred`, `not_found`, `outdated`, `inconclusive`. Não localizado não significa inexistente. Dados antigos sem rastreabilidade só entram como inferidos.

O score usa necessidade 35%, ICP 30%, atividade estimada 20% e contato 15%. Só critérios conhecidos entram na média; cobertura e confiança ficam separadas. A pontuação é provisória quando a cobertura está incompleta. Configuração: `GET/PUT /api/intelligence/score-config`; nova versão obrigatória. Pesos somam 1. Faixas padrão: 80/65/45. Interesse: `GET/PUT /api/intelligence/interest-config`.

## API e MCP

Prefixo administrativo: `/api/intelligence`. Requer sessão existente do Radar.

- `GET /collectors`, `/jobs`, `/jobs/:id`, `/metrics`, `/territory`.
- `POST /scans`; cabeçalho `idempotency-key` opcional, sem credenciais no valor.
- `POST /jobs/:id/control`: `pause`, `resume`, `cancel`, `retry`.
- `GET /leads/:id`, `/leads/:id/history`; `POST /leads/:id/enrich`, `/leads/:id/diagnosis`.
- `PUT /leads/:id/monitoring`: `{enabled, intervalDays}`; 1 a 30 dias, optativo.
- `GET /diagnoses`, `/diagnoses/:id`, `/diagnoses/:id/preview`, `/diagnoses/:id/versions`, `/diagnoses/:id/events`.
- `PATCH /diagnoses/:id`: `{publish?, regenerate?, expiresAt?}`.
- `GET /events?campaignId=...`: SSE com progresso persistido; sair da tela não interrompe o trabalho.

Paginação por `limit` e `before`; limite máximo 100. Diagnóstico em lote disponível pelo MCP, até 30 leads por chamada. O cliente deve usar uma chave estável quando quiser idempotência.

Novas ferramentas MCP: `listar_coletores`, `criar_varredura`, `status_varredura`, `pausar_varredura`, `retomar_varredura`, `cancelar_varredura`, `repetir_tarefa`, `enriquecer_lead`, `auditar_site`, `reanalisar_lead`, `analisar_avaliacoes`, `analisar_redes`, `comparar_concorrentes`, `calcular_score`, `explicar_score`, `listar_oportunidades`, `gerar_diagnostico`, `gerar_diagnosticos_lote`, `publicar_diagnostico`, `despublicar_diagnostico`, `atualizar_diagnostico`, `ver_diagnostico`, `listar_diagnosticos`, `ver_interacoes_diagnostico`, `consultar_inteligencia_territorial`, `ver_historico_lead`, `monitorar_lead`.

As ferramentas de análise leem o resultado armazenado. Se não existir, retornam `not_analyzed` e orientam enfileirar enriquecimento. Não inventam sucesso nem aguardam scraping numa chamada longa do MCP.

## Publicação e proteção de dados

`/diagnostico/{slug}` usa 24 bytes aleatórios, `noindex`, CSP, `no-store` e publicação revogável. Uma URL pública continua sendo acesso público para quem tiver o link; não é apropriada para dados sigilosos.

O documento público é construído com lista explícita de campos. Não inclui capacidade comercial, prioridade interna, score de oportunidade, conversas, notas, nomes dos avaliadores ou contatos privados. Presença digital e interesse não são o mesmo indicador.

Eventos usam token HMAC com validade de 30 minutos, versão e visita, cookie HTTP-only, verificação de origem e limite de tráfego. Não guardam IP ou user-agent. Rate limiting mantém apenas hash efêmero em memória. Eventos são retidos por 90 dias e snapshots por 365 dias; versões publicadas são preservadas até exclusão do lead. A exclusão de lead usa os mecanismos existentes e cascatas relacionais.

HTTP externo aceita apenas HTTP(S), portas 80/443, DNS público sem resposta privada, endereço fixado na conexão, até três redirecionamentos e leitura limitada. Erro de TLS, timeout, bloqueio ou conteúdo inacessível produzem estado inconclusivo. Não desabilitar validação TLS para “resolver” uma falha.

## Validação executada

- 18 testes unitários de qualidade, municípios, filtros, score, reviews, deduplicação, segurança, HTML e eventos.
- Integração com **Postgres 17 isolado**: migration repetida, idempotência, pausa/retomada/cancelamento, snapshots, versões, publicação/revogação, controle de acesso, MCP antigo/novo, deduplicação e assinatura de eventos, ausência de mensagens na outbox.
- Integração da fila com provedor HTTP controlado: falha de um coletor não impede o outro; resultado entra progressivamente; estabelecimento fora do raio é rejeitado; término parcial fica explícito.
- Build Vite aprovado e teste de regressão de Hoje aprovado.
- Configuração Compose validada sem daemon. Imagens não foram construídas: Docker Desktop está desligado.
- O teste ampliado inicialmente excedeu 90 segundos durante execução concorrente de build. Reexecução isolada passou em aproximadamente 41 segundos, com checkpoints de teste.
- Tentativas de abrir a interface no navegador de teste falharam antes de anexar a página. **Revisão visual/responsiva não executada.**

Nenhum benchmark comparativo real ou medição de RAM/CPU da VPS foi produzido. Não há números de superioridade para reportar.

## Implantação segura

1. Concluir revisão visual em 360/768/1440px e construir/testar a imagem na VPS, verificando Chromium e recursos disponíveis. O Kit é um profile optativo com 1 CPU, 1 GB e limite de processos; esses limites precisam de observação real.
2. Confirmar branch/commit e ausência de alterações locais que seriam sobrescritas. O instalador legado ainda deve ser usado com cautela em cópias modificadas.
3. Rodar `bash radar/deploy/radar2.sh` na cópia revisada. O script valida um dump antes da troca, preserva imagem anterior e configura a primeira migration. Nenhum volume é apagado.
4. Em instalação Coolify manual, fazer backup equivalente e definir `RADAR2_BACKUP_CONFIRMED=1` **somente depois de validar o backup**. A primeira migration em produção falha sem isso.
5. Para o Kit, construir/subir o profile `maps-kit`, manter `kit-net` na rede do serviço radar e definir `MAPS_KIT_URL=http://maps-kit:8080`. Opcionalmente configurar a mesma chave em `MAPS_KIT_API_KEY`/`SCRAPER_API_KEY`. Não publicar porta do Kit nem do banco.
6. Validar health, logs, ferramentas MCP, campanha pequena real, retomada após reinício, geração de rascunho, publicação, acesso mobile, evento e revogação. Comparar com a linha de base antes de alegar melhoria.
7. Se falhar, o script restaura somente a imagem anterior e grava o log. A migration é aditiva e compatível com o código anterior; não executar drop de tabelas nem restaurar dump sobre dados novos automaticamente.

Publicação: a branch remota `radar-2.0` foi conferida no GitHub em `b0908e1`. As alterações desta rodada ainda precisam ser enviadas. O conector GitHub respondeu 403 para escrita e a autenticação do Git neste ambiente não foi concluída. Não fazer merge direto em main: a VPS acompanha main automaticamente. Antes disso, conferir backup, Docker, coletores reais e a interface no navegador.

## Aceitação ainda necessária para chamar de Radar 2.0 concluído

Scraping real com o Kit e Google atual; teste de OSM/geocodificação na região; revisão do HTML de referência; auditoria aprofundada de navegador/Lighthouse, se compatível com a VPS; calibração dos nichos e comparação entre motores; revisão visual e acessibilidade; teste das imagens e do rollback; publicação e smoke em produção. Permanecem também evoluções de heatmap/ranking territorial e resolução assistida de conflitos. Não substituir essas verificações por dados de demonstração.
