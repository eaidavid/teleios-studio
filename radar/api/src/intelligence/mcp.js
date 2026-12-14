import { z } from 'zod';
import { q } from '../db.js';
import { createScan, listCollectors, getJob, controlJob, queueLead, getRadarLead, getDiagnosis, listDiagnoses, updateDiagnosis, interactionSummary, leadHistory, territory, setMonitoring } from './service.js';

export function registerIntelligenceTools(server) {
  const id = z.number().int().positive(), limit = z.number().int().min(1).max(100).default(20);
  const register = (name, description, inputSchema, run) => server.registerTool(name, { description, inputSchema }, async (input) => {
    try { return { content: [{ type: 'text', text: JSON.stringify(await run(input)) }] }; }
    catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
  });
  register('listar_coletores', 'Disponibilidade dos coletores independentes. Não inicia busca nem envia mensagens.', {}, listCollectors);
  register('criar_varredura', 'Cria campanha territorial persistente, independente de IA. Retorna trabalho; acompanhe status_varredura. Não contorna bloqueios.', {
    cidade: z.string().min(2).max(150), segmento: z.string().min(2).max(100), palavras_chave: z.array(z.string().min(2).max(150)).min(1).max(10),
    coletores: z.array(z.enum(['google', 'kit', 'osm'])).min(1).max(3).default(['google']), bairro: z.string().max(100).default(''),
    latitude: z.number().min(-85).max(85).optional(), longitude: z.number().min(-180).max(180).optional(), raio_km: z.number().min(.5).max(100).default(10),
    modo: z.enum(['general', 'grid', 'neighborhoods']).default('general'), densidade: z.number().int().min(1).max(9).default(3), limite_pesquisas: z.number().int().min(1).max(100).default(25), profundidade: z.number().int().min(1).max(15).default(5), chave_idempotencia: z.string().max(100).optional(),
  }, (a) => createScan({ city: a.cidade, category: a.segmento, keywords: a.palavras_chave, providers: a.coletores, neighborhood: a.bairro, lat: a.latitude, lng: a.longitude, radiusKm: a.raio_km, territorial: a.modo, density: a.densidade, maxQueries: a.limite_pesquisas, depth: a.profundidade }, a.chave_idempotencia));
  register('status_varredura', 'Progresso real, zonas, resultados, duplicatas e falhas.', { id }, ({ id }) => getJob(id));
  for (const [name, action] of [['pausar_varredura', 'pause'], ['retomar_varredura', 'resume'], ['cancelar_varredura', 'cancel'], ['repetir_tarefa', 'retry']]) register(name, 'Controla trabalho persistente. Não remove leads já encontrados.', { id }, ({ id }) => controlJob(id, action));
  for (const name of ['enriquecer_lead', 'auditar_site', 'reanalisar_lead']) register(name, 'Enfileira leitura de fontes e auditoria HTTP, sem IA. Cache de 7 dias; forcar pede nova leitura. Consulte o trabalho retornado.', { lead_id: id, forcar: z.boolean().default(false) }, ({ lead_id, forcar }) => queueLead(lead_id, { force: forcar }));
  for (const [name, field] of [['analisar_avaliacoes', 'reviews'], ['analisar_redes', 'fields'], ['comparar_concorrentes', 'competition'], ['calcular_score', 'score'], ['explicar_score', 'score']]) register(name, 'Lê a última análise programática armazenada, com método, fontes e limitações. Se não existir, use enriquecer_lead e aguarde o trabalho.', { lead_id: id }, async ({ lead_id }) => (await getRadarLead(lead_id)).intelligence?.[field] || { status: 'not_analyzed', next: 'enriquecer_lead' });
  register('listar_oportunidades', 'Lista pontuações determinísticas existentes, sem tratar ausências como defeitos.', { minimo: z.number().min(0).max(100).default(45), limite: limit, antes_id: id.optional() }, async ({ minimo, limite, antes_id }) => (await q("select id,data->>'name' name,data->'intelligence'->'score' score from leads where data->'intelligence'->'score'->>'overall' is not null and (data->'intelligence'->'score'->>'overall')::numeric >= $1 and ($2::int is null or id<$2) order by id desc limit $3", [minimo, antes_id || null, limite])).rows);
  register('gerar_diagnostico', 'Enfileira enriquecimento e diagnóstico em rascunho. Não publica nem envia mensagem.', { lead_id: id, chave_idempotencia: z.string().max(100).optional() }, ({ lead_id, chave_idempotencia }) => queueLead(lead_id, { diagnosis: true, key: chave_idempotencia }));
  register('gerar_diagnosticos_lote', 'Enfileira até 30 diagnósticos em rascunho. Uma tarefa por lead; sem envio.', { leads: z.array(id).min(1).max(30), chave_idempotencia: z.string().max(100).optional() }, async ({ leads, chave_idempotencia }) => { const result = []; for (const lead of new Set(leads)) result.push(await queueLead(lead, { diagnosis: true, key: chave_idempotencia })); return result; });
  register('publicar_diagnostico', 'Publica o rascunho no link não previsível /diagnostico/slug. Dados internos não fazem parte do documento público. Não envia mensagem.', { id, validade: z.string().datetime().optional() }, ({ id, validade }) => updateDiagnosis(id, { publish: true, expiresAt: validade }));
  register('despublicar_diagnostico', 'Revoga o acesso público preservando versões e histórico.', { id }, ({ id }) => updateDiagnosis(id, { publish: false }));
  register('atualizar_diagnostico', 'Gera nova versão usando a inteligência mais recente, sem descartar versões anteriores.', { id }, ({ id }) => updateDiagnosis(id, { regenerate: true }));
  register('ver_diagnostico', 'Lê documento e estado de publicação; versão anterior é acessível somente por ferramenta autenticada.', { id, versao: id.optional() }, ({ id, versao }) => getDiagnosis(id, versao));
  register('listar_diagnosticos', 'Lista diagnósticos, publicação, validade e links. Paginação por antes_id.', { lead_id: id.optional(), limite: limit, antes_id: id.optional() }, ({ lead_id, limite, antes_id }) => listDiagnoses({ leadId: lead_id, limit: limite, before: antes_id }));
  register('ver_interacoes_diagnostico', 'Eventos anônimos deduplicados e score de interesse separado da oportunidade. Não identifica quem abriu.', { id }, ({ id }) => interactionSummary(id));
  register('consultar_inteligencia_territorial', 'Zonas pesquisadas e pendentes das últimas execuções; não promete cobertura integral do mercado.', {}, territory);
  register('ver_historico_lead', 'Snapshots de inteligência do lead; paginação por antes_id.', { lead_id: id, limite: limit, antes_id: id.optional() }, ({ lead_id, limite, antes_id }) => leadHistory(lead_id, limite, antes_id));
  register('monitorar_lead', 'Ativa ou pausa monitoramento programático, de 1 a 30 dias. Sem envio de mensagens.', { lead_id: id, ativo: z.boolean(), intervalo_dias: z.number().int().min(1).max(30).default(7) }, ({ lead_id, ativo, intervalo_dias }) => setMonitoring(lead_id, { enabled: ativo, intervalDays: intervalo_dias }));
}
