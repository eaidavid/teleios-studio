// Operações do dia a dia do Radar pelo MCP: o que o painel faz e o MCP ainda não fazia.
// Conversas, aprovações, fila de envio, WhatsApp, robôs, configurações, leads em massa e campanhas.
// Registrado em mcp.js (registrarOperacoes). Mesma lógica das rotas do painel (routes.js).
import { z } from 'zod';
import { q, kvGet, kvSet } from './db.js';
import { analyze } from '../../web/src/data/analysis.js';
import { seedBots, seedSettings, STAGES } from '../../web/src/data/seed.js';
import { hunt, huntStatus } from './cacador.js';
import { getLead, patchLead, logActivity, mergeBots, previewUrl } from './routes.js';
import { waStatus, sendNow, enqueue, sentTodayCount } from './whatsapp.js';

const text = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });
const fail = (m) => ({ content: [{ type: 'text', text: m }], isError: true });
const STAGE_IDS = STAGES.map((s) => s.id);
const STAGE_NAME = Object.fromEntries(STAGES.map((s) => [s.id, s.name]));
const quando = (ms) => (ms ? new Date(Number(ms)).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : null);
const WA = { open: 'conectado', qr: 'aguardando leitura do QR code no painel', connecting: 'conectando', off: 'desconectado', error: 'com erro' };

// Seções de configuração que a IA pode ajustar (WhatsApp/conexão fica só no painel).
const SECOES = ['limits', 'messages', 'ai', 'integrations', 'data'];

const ultimaMsg = (msgs = []) => [...msgs].reverse().find((m) => !m.sys);

async function conversas() {
  const { rows } = await q("select c.lead_id, c.control, c.messages, l.data->>'name' as nome, l.stage from conversations c join leads l on l.id = c.lead_id");
  return rows.map((r) => {
    const u = ultimaMsg(r.messages);
    return {
      lead_id: r.lead_id, empresa: r.nome, etapa: STAGE_NAME[r.stage] || r.stage,
      controle: r.control === 'me' ? 'você' : r.control === 'done' ? 'resolvida' : 'robô',
      precisa_de_voce: r.control === 'me' && u?.t === 'in',
      ultima: u ? { de: u.t === 'in' ? 'lead' : u.by || 'nós', texto: u.text, quando: quando(u.at), at: u.at } : null,
      mensagens: r.messages.length,
    };
  }).sort((a, b) => (b.ultima?.at || 0) - (a.ultima?.at || 0));
}

export function registrarOperacoes(server) {
  const tool = (nome, config, fn) => server.registerTool(nome, { inputSchema: {}, ...config }, async (args) => {
    try { return await fn(args); } catch (e) { return fail(e.message); }
  });
  const leitura = { readOnlyHint: true, openWorldHint: false };
  const escrita = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const envia = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
  const apaga = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

  /* ---------------------------------------------------------------- Hoje */

  tool('resumo_do_dia', {
    description: 'A tela "Hoje" do Radar: respostas que precisam do David, números do funil, mensagens enviadas hoje, aprovações e fila de envio pendentes, pedidos da fila do Claude, WhatsApp e atividade recente dos robôs. Bom para relatórios.',
    annotations: leitura,
  }, async () => {
    const [funil, conv, aprov, fila, pedidos, atividade, enviadas] = await Promise.all([
      q('select stage, count(*)::int as n from leads group by stage'),
      conversas(),
      kvGet('approvals', []),
      q("select count(*)::int as n from outbox where status = 'pending'"),
      q("select kind, count(*)::int as n from requests where status = 'pending' group by kind"),
      q('select bot, text, extract(epoch from at) * 1000 as at from activity order by at desc limit 12'),
      sentTodayCount(),
    ]);
    const st = waStatus();
    return text({
      precisam_de_voce: conv.filter((c) => c.precisa_de_voce).map(({ lead_id, empresa, ultima }) => ({ lead_id, empresa, mensagem: ultima?.texto, quando: ultima?.quando })),
      funil: Object.fromEntries(STAGES.map((s) => [s.name, funil.rows.find((r) => r.stage === s.id)?.n || 0])),
      enviadas_hoje: enviadas,
      aguardando_aprovacao: aprov.length,
      na_fila_de_envio: fila.rows[0].n,
      pedidos_pendentes: Object.fromEntries(pedidos.rows.map((r) => [r.kind, r.n])),
      whatsapp: WA[st.state] || st.state,
      atividade: atividade.rows.map((a) => `${quando(a.at)} · ${a.bot}: ${a.text}`),
    });
  });

  /* ---------------------------------------------------------------- Conversas */

  tool('ver_conversas', {
    description: 'Caixa de entrada do Radar: conversas de WhatsApp com leads, da mais recente para a mais antiga. Filtro "precisam_de_voce" mostra quem respondeu e espera retorno.',
    inputSchema: {
      filtro: z.enum(['precisam_de_voce', 'com_voce', 'com_robo', 'resolvidas', 'todas']).optional(),
      limite: z.number().int().min(1).max(100).optional(),
    },
    annotations: leitura,
  }, async ({ filtro = 'todas', limite = 30 }) => {
    const f = { precisam_de_voce: (c) => c.precisa_de_voce, com_voce: (c) => c.controle === 'você', com_robo: (c) => c.controle === 'robô', resolvidas: (c) => c.controle === 'resolvida', todas: () => true }[filtro];
    const lista = (await conversas()).filter(f).slice(0, limite).map(({ ultima, ...c }) => ({ ...c, ultima: ultima && { de: ultima.de, texto: ultima.texto, quando: ultima.quando } }));
    return text(lista.length ? lista : 'Nenhuma conversa nesse filtro.');
  });

  tool('ver_conversa', {
    description: 'Mostra a conversa inteira de WhatsApp com um lead.',
    inputSchema: { lead_id: z.number().int() },
    annotations: leitura,
  }, async ({ lead_id }) => {
    const l = await getLead(lead_id);
    if (!l) return fail('Lead não existe.');
    const { rows } = await q('select control, messages from conversations where lead_id = $1', [lead_id]);
    if (!rows[0]) return text(`Ainda não há conversa com ${l.name}.`);
    return text({
      empresa: l.name, telefone: l.phone, controle: rows[0].control, bloqueado: l.blocked || false,
      mensagens: rows[0].messages.map((m) => (m.sys ? `· ${m.text}` : `[${quando(m.at)}] ${m.t === 'in' ? l.name : m.by || 'Nós'}: ${m.text}`)),
    });
  });

  tool('responder_lead', {
    description: 'ENVIA AGORA uma mensagem de WhatsApp para um lead, pelo número comercial (sem fila, sem aprovação). Use só quando o David pediu ou aprovou o texto. Escreva curto e no tom da Teleios. Exige confirmacao="enviar".',
    inputSchema: { lead_id: z.number().int(), texto: z.string().min(1).max(2000), confirmacao: z.literal('enviar') },
    annotations: envia,
  }, async ({ lead_id, texto }) => {
    await sendNow(lead_id, texto, 'Claude');
    await logActivity('triagem', `Claude respondeu lead ${lead_id}`);
    return text('Mensagem enviada.');
  });

  tool('assumir_conversa', {
    description: 'Define quem cuida da conversa: "voce" (o robô para de mandar mensagem) ou "robo" (devolve aos robôs de follow-up).',
    inputSchema: { lead_id: z.number().int(), quem: z.enum(['voce', 'robo']) },
    annotations: escrita,
  }, async ({ lead_id, quem }) => {
    const who = quem === 'voce' ? 'me' : 'bot';
    const msg = { sys: true, text: who === 'me' ? 'Você assumiu · o robô parou' : 'Devolvida ao robô', at: Date.now() };
    await q(`insert into conversations(lead_id, control, messages) values ($1, $3, jsonb_build_array($2::jsonb))
             on conflict (lead_id) do update set messages = conversations.messages || jsonb_build_array($2::jsonb), control = $3`, [lead_id, msg, who]);
    return text(who === 'me' ? 'Conversa com você; o robô parou.' : 'Conversa devolvida ao robô.');
  });

  tool('resolver_conversa', {
    description: 'Marca a conversa com o lead como resolvida (sai da caixa de entrada).',
    inputSchema: { lead_id: z.number().int() },
    annotations: escrita,
  }, async ({ lead_id }) => {
    const { rowCount } = await q("update conversations set control = 'done' where lead_id = $1", [lead_id]);
    return rowCount ? text('Conversa resolvida.') : fail('Não há conversa com esse lead.');
  });

  /* ---------------------------------------------------------------- Aprovações e envio */

  tool('ver_aprovacoes', {
    description: 'Mensagens de primeiro contato esperando aprovação (tela Hoje → "Aprovar antes de enviar").',
    annotations: leitura,
  }, async () => {
    const lista = await kvGet('approvals', []);
    if (!lista.length) return text('Nada esperando aprovação.');
    const nomes = (await q("select id, data->>'name' as nome from leads where id = any($1)", [lista.map((a) => a.lead)])).rows;
    return text(lista.map((a) => ({ lead_id: a.lead, empresa: nomes.find((n) => n.id === a.lead)?.nome, texto: a.text, por: a.by, quando: quando(a.at) })));
  });

  tool('aprovar_mensagem', {
    description: 'Aprova a mensagem de um lead e coloca na fila de envio (que respeita limite diário, intervalo e horário comercial). Pode mandar "texto" para ajustar antes. Só aprove com o aval do David.',
    inputSchema: { lead_id: z.number().int(), texto: z.string().optional() },
    annotations: envia,
  }, async ({ lead_id, texto }) => {
    const lista = await kvGet('approvals', []);
    const item = lista.find((a) => a.lead === lead_id);
    const msg = String(texto || item?.text || '').trim();
    if (!msg) return fail('Não há mensagem para esse lead. Use preparar_mensagem antes.');
    const l = await getLead(lead_id);
    if (l?.blocked) return fail(`Não aprovado: ${l.blocked}.`);
    await enqueue(lead_id, msg, item?.by || 'Claude');
    await kvSet('approvals', lista.filter((a) => a.lead !== lead_id));
    return text({ ok: true, destino: 'fila de envio', whatsapp: WA[waStatus().state] });
  });

  tool('rejeitar_mensagem', {
    description: 'Descarta a mensagem que esperava aprovação.',
    inputSchema: { lead_id: z.number().int() },
    annotations: escrita,
  }, async ({ lead_id }) => {
    const lista = await kvGet('approvals', []);
    await kvSet('approvals', lista.filter((a) => a.lead !== lead_id));
    return text('Mensagem descartada.');
  });

  tool('ver_fila_de_envio', {
    description: 'Mensagens na fila de envio do WhatsApp (pendentes, enviadas e falhas dos últimos 2 dias) e quando sai a próxima.',
    annotations: leitura,
  }, async () => {
    const { rows } = await q("select o.id, o.lead_id, l.data->>'name' as nome, o.text, o.status, o.error, extract(epoch from o.created_at) * 1000 as at from outbox o join leads l on l.id = o.lead_id where o.status = 'pending' or o.created_at > now() - interval '2 days' order by o.created_at desc limit 100");
    const st = waStatus();
    return text({
      whatsapp: WA[st.state] || st.state,
      proxima_saida: st.nextAt ? quando(st.nextAt) : 'assim que estiver no horário e no limite',
      enviadas_hoje: await sentTodayCount(),
      itens: rows.map((r) => ({ id: r.id, lead_id: r.lead_id, empresa: r.nome, situacao: { pending: 'na fila', sent: 'enviada', failed: 'falhou' }[r.status] || r.status, erro: r.error || undefined, texto: r.text, criada: quando(r.at) })),
    });
  });

  tool('cancelar_envio', {
    description: 'Tira uma mensagem pendente da fila de envio (pelo id de ver_fila_de_envio).',
    inputSchema: { id: z.number().int() },
    annotations: apaga,
  }, async ({ id }) => {
    const { rowCount } = await q("delete from outbox where id = $1 and status = 'pending'", [id]);
    return rowCount ? text('Envio cancelado.') : fail('Não achei essa mensagem pendente.');
  });

  tool('status_whatsapp', {
    description: 'Situação do WhatsApp comercial do Radar (conectado, número, enviadas hoje). Conectar/desconectar é só pelo painel, porque precisa ler o QR code.',
    annotations: leitura,
  }, async () => {
    const st = waStatus();
    return text({ situacao: WA[st.state] || st.state, numero: st.number ? `+${st.number}` : null, erro: st.error || undefined, enviadas_hoje: await sentTodayCount() });
  });

  /* ---------------------------------------------------------------- Robôs e configurações */

  tool('ver_robos', {
    description: 'Os robôs do Radar (Caçador, Analista, Webdesigner, Redator, Follow-up, Triagem): ligados ou pausados, instruções e regras.',
    annotations: leitura,
  }, async () => text(mergeBots(await kvGet('bots', seedBots)).map((b) => ({ id: b.id, nome: b.name, funcao: b.role, ligado: b.on, descricao: b.desc, instrucoes: b.instructions || '', regras: b.rules || [] }))));

  tool('ajustar_robo', {
    description: 'Liga/pausa um robô ou muda as instruções e regras dele (como na tela Time de robôs). Envie só o que quer mudar.',
    inputSchema: {
      id: z.enum(seedBots.map((b) => b.id)),
      ligado: z.boolean().optional(),
      instrucoes: z.string().optional().describe('Substitui as instruções do David para esse robô'),
      regras: z.array(z.string()).optional().describe('Substitui a lista de regras'),
    },
    annotations: escrita,
  }, async ({ id, ligado, instrucoes, regras }) => {
    const bots = mergeBots(await kvGet('bots', seedBots));
    const patch = Object.fromEntries(Object.entries({ on: ligado, instructions: instrucoes, rules: regras }).filter(([, v]) => v !== undefined));
    if (!Object.keys(patch).length) return fail('Nada para mudar.');
    await kvSet('bots', bots.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    await logActivity(id, `Claude ajustou o robô (${Object.keys(patch).join(', ')})`);
    return text('Robô atualizado.');
  });

  tool('ver_configuracoes', {
    description: 'Configurações do Radar: limites e horários de envio, mensagens (tom, assinatura, opt-out, envio direto), IA, integrações e dados/LGPD.',
    annotations: leitura,
  }, async () => {
    const s = await kvGet('settings', seedSettings);
    return text(Object.fromEntries(SECOES.map((k) => [k, s[k] ?? seedSettings[k]])));
  });

  tool('ajustar_configuracoes', {
    description: 'Muda configurações do Radar numa seção (limits, messages, ai, integrations, data). Só aceita campos que já existem na seção. Ex.: {"secao":"limits","valores":{"daily":30}}. Mudanças sensíveis (envio direto, limites) só com pedido do David.',
    inputSchema: { secao: z.enum(SECOES), valores: z.record(z.any()) },
    annotations: escrita,
  }, async ({ secao, valores }) => {
    const s = await kvGet('settings', seedSettings);
    const atual = { ...seedSettings[secao], ...(s[secao] || {}) };
    const invalidos = Object.keys(valores).filter((k) => !(k in atual));
    if (invalidos.length) return fail(`Campos que não existem em ${secao}: ${invalidos.join(', ')}. Campos: ${Object.keys(atual).join(', ')}`);
    await kvSet('settings', { ...s, [secao]: { ...atual, ...valores } });
    return text({ ok: true, [secao]: { ...atual, ...valores } });
  });

  /* ---------------------------------------------------------------- Leads */

  tool('criar_lead', {
    description: 'Cadastra uma empresa no funil do Radar manualmente (ex.: indicação).',
    inputSchema: {
      nome: z.string().min(2), telefone: z.string().optional(), categoria: z.string().optional(), cidade: z.string().optional(), bairro: z.string().optional(),
      site: z.string().optional(), instagram: z.string().optional(), email: z.string().optional(), observacao: z.string().optional(),
      etapa: z.enum(STAGE_IDS).optional(), campanha_id: z.number().int().optional(),
    },
    annotations: escrita,
  }, async (a) => {
    const lead = {
      name: a.nome, phone: a.telefone || '', category: a.categoria || '', city: a.cidade || '', neighborhood: a.bairro || '',
      website: a.site || '', instagram: a.instagram || '', email: a.email || '', source: 'manual', tags: [], analysis: null,
      notes: a.observacao ? [{ id: Date.now(), text: a.observacao, at: Date.now(), by: 'Claude' }] : [],
    };
    const { rows } = await q('insert into leads(stage, campaign_id, data) values ($1, $2, $3) returning *', [a.etapa || 'found', a.campanha_id ?? null, lead]);
    await logActivity('cacador', `Claude cadastrou ${a.nome}`);
    return text({ ok: true, lead_id: rows[0].id });
  });

  tool('atualizar_lead', {
    description: 'Corrige dados de um lead (nome de marca, telefone, site, Instagram, e-mail, cidade, bairro, categoria).',
    inputSchema: {
      id: z.number().int(), nome_da_marca: z.string().optional(), telefone: z.string().optional(), site: z.string().optional(),
      instagram: z.string().optional(), email: z.string().optional(), cidade: z.string().optional(), bairro: z.string().optional(), categoria: z.string().optional(),
    },
    annotations: escrita,
  }, async ({ id, ...a }) => {
    const map = { nome_da_marca: 'brandName', telefone: 'phone', site: 'website', instagram: 'instagram', email: 'email', cidade: 'city', bairro: 'neighborhood', categoria: 'category' };
    const patch = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined).map(([k, v]) => [map[k], v]));
    if (patch.phone) { patch.waJid = null; patch.waLid = null; }
    return (await patchLead(id, patch)) ? text('Lead atualizado.') : fail('Lead não existe.');
  });

  tool('leads_em_massa', {
    description: 'Ação em vários leads de uma vez: mover de etapa, pôr etiqueta ou bloquear contato (opt-out manual).',
    inputSchema: {
      ids: z.array(z.number().int()).min(1).max(500),
      acao: z.enum(['mover', 'etiquetar', 'bloquear']),
      etapa: z.enum(STAGE_IDS).optional(), etiqueta: z.string().optional(), motivo: z.string().optional(),
    },
    annotations: escrita,
  }, async ({ ids, acao, etapa, etiqueta, motivo }) => {
    if (acao === 'mover' && !etapa) return fail('Informe a etapa.');
    if (acao === 'etiquetar' && !etiqueta) return fail('Informe a etiqueta.');
    let n = 0;
    for (const id of ids) {
      const l = await getLead(id);
      if (!l) continue;
      if (acao === 'mover') await patchLead(id, { stage: etapa, lastContactAt: Date.now() });
      if (acao === 'etiquetar' && !l.tags?.includes(etiqueta)) await patchLead(id, { tags: [...(l.tags || []), etiqueta] });
      if (acao === 'bloquear') {
        await patchLead(id, { blocked: motivo || 'Bloqueado manualmente' });
        await q("delete from outbox where lead_id = $1 and status = 'pending'", [id]);
      }
      n++;
    }
    return text(`${n} lead(s) atualizados.`);
  });

  tool('excluir_leads', {
    description: 'Apaga leads do Radar (com conversa e prévia). Não tem desfazer pelo MCP. Só com pedido explícito do David. Exige confirmacao="excluir".',
    inputSchema: { ids: z.array(z.number().int()).min(1).max(200), confirmacao: z.literal('excluir') },
    annotations: apaga,
  }, async ({ ids }) => {
    const { rows } = await q("delete from leads where id = any($1) returning data->>'name' as nome", [ids]);
    await logActivity('cacador', `Claude excluiu ${rows.length} lead(s)`);
    return text(`Excluídos: ${rows.map((r) => r.nome).join(', ') || 'nenhum'}.`);
  });

  tool('analise_automatica', {
    description: 'Roda a análise automática por regras do Radar (nota de oportunidade, lacunas, serviços) num lead. Para uma análise sua, use salvar_analise.',
    inputSchema: { lead_id: z.number().int() },
    annotations: escrita,
  }, async ({ lead_id }) => {
    const l = await getLead(lead_id);
    if (!l) return fail('Lead não existe.');
    const a = { ...analyze(l), by: 'regras' };
    await patchLead(lead_id, { analysis: a });
    return text({ ok: true, oportunidade: a.opportunity, resumo: a.summary });
  });

  tool('marcar_previa_enviada', {
    description: 'Marca a prévia de um lead como enviada ao cliente.',
    inputSchema: { lead_id: z.number().int() },
    annotations: escrita,
  }, async ({ lead_id }) => {
    const { rows } = await q('update sites set sent_at = now() where lead_id = $1 returning slug', [lead_id]);
    return rows[0] ? text(`Marcada como enviada (${previewUrl(rows[0].slug)}).`) : fail('Esse lead não tem prévia.');
  });

  /* ---------------------------------------------------------------- Campanhas */

  tool('listar_campanhas', {
    description: 'Campanhas de prospecção com situação, busca, cidade, quantidade de leads e andamento do Caçador.',
    annotations: leitura,
  }, async () => {
    const { rows } = await q("select c.id, c.data, (select count(*)::int from leads l where l.campaign_id = c.id) as leads from campaigns c order by c.created_at desc");
    return text(rows.map((r) => ({
      id: r.id, nome: r.data.name, busca: r.data.query, cidade: r.data.city, segmento: r.data.category, situacao: r.data.status === 'paused' ? 'pausada' : 'ativa',
      leads: r.leads, cacador: huntStatus(r.id)?.state || r.data.lastHunt?.state || 'parado',
    })));
  });

  tool('atualizar_campanha', {
    description: 'Pausa, retoma ou ajusta uma campanha (nome, busca, cidade, filtros).',
    inputSchema: {
      id: z.number().int(), situacao: z.enum(['ativa', 'pausada']).optional(), nome: z.string().optional(), busca: z.string().optional(),
      cidade: z.string().optional(), filtros: z.array(z.string()).optional(),
    },
    annotations: escrita,
  }, async ({ id, situacao, nome, busca, cidade, filtros }) => {
    const patch = Object.fromEntries(Object.entries({ status: situacao && (situacao === 'pausada' ? 'paused' : 'running'), name: nome, query: busca, city: cidade, filters: filtros }).filter(([, v]) => v !== undefined));
    const { rowCount } = await q('update campaigns set data = data || $2 where id = $1', [id, patch]);
    return rowCount ? text('Campanha atualizada.') : fail('Campanha não existe.');
  });

  tool('buscar_agora', {
    description: 'Dispara o Caçador de uma campanha que já existe (Google Maps ou OSM). Acompanhe com status_busca.',
    inputSchema: { campanha_id: z.number().int(), motor: z.enum(['google', 'osm']).optional() },
    annotations: { ...envia, openWorldHint: true },
  }, async ({ campanha_id, motor = 'google' }) => {
    const { rows } = await q('select * from campaigns where id = $1', [campanha_id]);
    if (!rows[0]) return fail('Campanha não existe.');
    await hunt({ ...rows[0].data, id: rows[0].id }, { engine: motor, log: (t) => logActivity('cacador', t) });
    return text('Busca iniciada. Leva alguns minutos; acompanhe com status_busca.');
  });

  tool('excluir_campanha', {
    description: 'Apaga uma campanha (os leads continuam no funil). Exige confirmacao="excluir".',
    inputSchema: { id: z.number().int(), confirmacao: z.literal('excluir') },
    annotations: apaga,
  }, async ({ id }) => {
    const { rowCount } = await q('delete from campaigns where id = $1', [id]);
    return rowCount ? text('Campanha excluída.') : fail('Campanha não existe.');
  });

}
