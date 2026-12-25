// Da conversa ao dinheiro: mensagens, ligações, proposta, contrato, cobrança e cliente.
import { createHash, randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { q, tx, leadRow, registrarErro } from './db.js';
import { getSettings, botOn } from './settings.js';
import { ehEquipe } from './equipe.js';
import { completeInstagram } from './instagram.js';
import { evidence } from '../../web/src/data/intelligence.js';
import { enqueue, primeiraMensagem, registrarEnvio, retomarEnvios, sendNow, waStatus } from './whatsapp.js';
import { listarComprovantes } from './comprovantes.js';
import { agendar, cancelar, concluir, retornoRow } from './retornos.js';
import { pixCopiaECola } from './pix.js';
import { asaasLigado, avisoValido, cancelarCobrancaAsaas, clienteAsaas, cobrancaAsaas, encerrarMensalidadeAsaas, lerCobranca, mensalidadeAsaas } from './asaas.js';
import { naoAchei, paginaContrato, paginaPagar, paginaProposta, textoContrato } from './paginas.js';
import { CHECKLIST, OFERTA, RESULTADOS, agoraBR, documentoValido, motivoOk, nomeLoja, podeIniciar, problemas, proximaLigacao, somaDias, somaMeses } from '../../web/src/data/comercial.js';

const base = () => (process.env.VENDA_URL || process.env.PUBLIC_URL || '').replace(/\/$/, '');
const dia = (v) => (v ? (typeof v === 'string' ? v.slice(0, 10) : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`) : null);
const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo });
const rota = (fn) => async (req, reply) => { try { return await fn(req, reply); } catch (e) { if (!e.codigo) registrarErro(`${req.method} ${req.routeOptions?.url || 'venda'}`, e); return reply.code(e.codigo || 500).send({ error: e.codigo ? e.message : 'Não deu certo. O erro ficou registrado em Configurações.' }); } };

const lerLead = async (id) => { const { rows } = await q('select * from leads where id = $1', [Number(id)]); if (!rows[0]) throw erro(404, 'Lead não encontrado.'); return leadRow(rows[0]); };
const mudar = (id, patch, etapa) => q('update leads set data = data || $2, stage = coalesce($3, stage), updated_at = now() where id = $1', [id, patch, etapa || null]);
const registrar = (bot, texto) => q('insert into activity(bot, text) values ($1, $2)', [bot, texto]);

const propostaRow = (r) => ({ id: Number(r.id), lead: r.lead_id, url: `${base()}/proposta/${r.slug}`, status: r.status === 'enviada' && new Date(r.expires_at) < new Date() ? 'vencida' : r.status, valores: r.data.valores, problemas: r.data.problemas, aberturas: r.aberturas, criada: new Date(r.created_at).getTime(), expira: new Date(r.expires_at).getTime() });
const cobrancaRow = (r) => ({ id: Number(r.id), lead: r.lead_id, tipo: r.tipo, descricao: r.descricao, valor: Number(r.valor), vence: dia(r.vence), status: r.status, provedor: r.provedor, url: r.url || `${base()}/pagar/${r.slug}`, pagaEm: r.paga_em ? new Date(r.paga_em).getTime() : null });
const clienteRow = (r) => ({ lead: r.lead_id, feitos: r.feitos, inicio: dia(r.inicio), entregue: dia(r.entregue), vencimento: r.vencimento, renovacao: dia(r.renovacao), relatorios: r.relatorios, assinatura: !!r.assinatura_id, status: r.status, desde: new Date(r.created_at).getTime(), contrato: r.contrato_slug ? `${base()}/contrato/${r.contrato_slug}` : null });

/* Tudo que o painel precisa, junto com o estado geral */
export async function estadoComercial() {
  const [ret, lig, prop, cob, cli, pres, comprovantes] = await Promise.all([
    q("select * from retornos where status = 'pending' order by due_at limit 1000"),
    q("select id, lead_id, resultado, nota, at from ligacoes order by at desc limit 1000"),
    q('select * from propostas order by id desc limit 500'),
    q("select * from cobrancas where status <> 'cancelada' order by vence, id limit 1000"),
    q('select c.*, k.slug contrato_slug from clientes c left join contratos k on k.id = c.contrato_id order by c.created_at desc'),
    q("select p.lead_id, p.slug, p.visitas_equipe, p.updated_at, p.eventos from presentes p"),
    listarComprovantes(),
  ]);
  return {
    retornos: ret.rows.map(retornoRow),
    ligacoes: lig.rows.map((r) => ({ id: Number(r.id), lead: r.lead_id, resultado: r.resultado, nota: r.nota, at: new Date(r.at).getTime() })),
    propostas: prop.rows.map(propostaRow), cobrancas: cob.rows.map(cobrancaRow), clientes: cli.rows.map(clienteRow),
    presentes: pres.rows.map(presenteRow), asaas: asaasLigado(), comprovantes,
  };
}
export function presenteRow(r) {
  const ev = r.eventos || [], n = (t) => ev.filter((e) => e.tipo === t).length;
  return { lead: r.lead_id, aberturas: n('abriu'), copiouBio: n('copiou-bio') > 0, baixou: n('baixou') > 0, fim: n('chegou-fim') > 0, cta: n('cta') > 0, equipe: r.visitas_equipe, ultima: ev.length ? Math.max(...ev.map((e) => e.em)) : null };
}

export async function virarCliente(leadId, contratoId = null, t = q) {
  const { vitrine } = await getSettings();
  const { rowCount } = await t('insert into clientes(lead_id, contrato_id, vencimento) values ($1, $2, $3) on conflict (lead_id) do update set contrato_id = coalesce(excluded.contrato_id, clientes.contrato_id)', [leadId, contratoId, Number(vitrine.vencimento) || OFERTA.vencimento]);
  return rowCount;
}
/* Etapa Perdidas: sempre com motivo; para tudo que estava programado */
export async function perder(leadId, motivo, nota = '') {
  if (!motivoOk(motivo)) throw erro(400, 'Escolha o motivo da perda.');
  await mudar(leadId, { perda: { motivo, nota: String(nota).slice(0, 500), at: Date.now() } }, 'lost');
  await cancelar(leadId);
  await q("delete from outbox where lead_id = $1 and status = 'pending'", [leadId]);
}

async function gerarProposta(lead, { lancamento = false, problemas: escolhidos } = {}) {
  const { vitrine: v } = await getSettings();
  const falta = [['razao', 'nome ou razão social'], ['documento', 'CPF ou CNPJ'], ['endereco', 'endereço']].filter(([k]) => !String(v[k] || '').trim()).map(([, n]) => n);
  if (falta.length) throw erro(409, `Preencha em Configurações → Vitrine, para o contrato: ${falta.join(', ')}.`);
  if (lead.blocked) throw erro(409, `Lead bloqueado: ${lead.blocked}.`);
  const lista = (Array.isArray(escolhidos) ? escolhidos : problemas(lead).map((p) => p.texto)).map((x) => String(x).trim().slice(0, 240)).filter(Boolean).slice(0, 3);
  const num = (k) => { const n = Number(v[k]); if (!(n > 0)) throw erro(409, 'Confira os preços em Configurações → Vitrine.'); return Math.round(n * 100) / 100; };
  const data = {
    loja: nomeLoja(lead), criada: agoraBR().dia, problemas: lista,
    valores: { boleto: asaasLigado(), lancamento: !!lancamento, implantacao: num(lancamento ? 'implantacaoLancamento' : 'implantacao'), valorParcela: num('valorParcela'), mensalidade: num('mensalidade'), vencimento: Number(v.vencimento) || OFERTA.vencimento },
    contratada: { razao: v.razao, documento: v.documento, endereco: v.endereco }, whatsapp: soDigitos(v.whatsapp || process.env.AGENCIA_WHATSAPP),
  };
  const nome = nomeLoja(lead).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'loja';
  const row = await tx(async (t) => {
    await t('select pg_advisory_xact_lock(728195, $1)', [lead.id]);
    if ((await t("select 1 from propostas where lead_id = $1 and status = 'aceita'", [lead.id])).rows.length) throw erro(409, 'Esse lead já aceitou uma proposta.');
    await t("update propostas set status = 'cancelada' where lead_id = $1 and status = 'enviada'", [lead.id]);
    const { rows } = await t("insert into propostas(lead_id, slug, data, expires_at) values ($1, $2, $3, now() + ($4 * interval '1 day')) returning *", [lead.id, `${nome}-${randomBytes(9).toString('hex')}`, data, OFERTA.validadeDias]);
    await t("update leads set stage = case when stage = 'won' then stage else 'prop' end, updated_at = now() where id = $1", [lead.id]);
    return rows[0];
  });
  await cancelar(lead.id, { tipo: 'proposta' });
  await registrar('proposta', `proposta da ${data.loja} pronta`);
  return propostaRow(row);
}

async function aceitar(slug, corpo, req) {
  const texto = (k, n) => String(corpo?.[k] || '').trim().replace(/\s+/g, ' ').slice(0, n);
  const a = { nome: texto('nome', 120), empresa: texto('empresa', 160), documento: texto('documento', 20), email: texto('email', 160), forma: corpo?.forma === 'parcelado' ? 'parcelado' : 'avista' };
  if (a.nome.length < 5 || !a.nome.includes(' ')) throw erro(400, 'Escreva seu nome completo.');
  if (!a.empresa) throw erro(400, 'Escreva o nome da loja.');
  if (!documentoValido(a.documento)) throw erro(400, 'Confira o CPF ou CNPJ.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email)) throw erro(400, 'Confira o e-mail.');
  if (!corpo?.li) throw erro(400, 'Marque que leu e aceita o contrato.');
  const out = await tx(async (t) => {
    const { rows: [p] } = await t('select *, expires_at < now() vencida from propostas where slug = $1 for update', [slug]);
    if (!p) throw erro(404, 'Proposta não encontrada.');
    if (p.status !== 'enviada') throw erro(409, 'Esta proposta já foi respondida ou substituída.');
    if (p.vencida) throw erro(409, 'Esta proposta venceu. Peça uma nova pelo WhatsApp.');
    if (p.data.valores.lancamento) a.forma = 'avista';
    const aceite = { ...a, em: Date.now(), ip: req.ip, aparelho: String(req.headers['user-agent'] || '').slice(0, 300) };
    const contrato = textoContrato({ d: p.data, aceite, contratada: p.data.contratada });
    const hash = createHash('sha256').update(contrato).digest('hex'), cslug = randomBytes(24).toString('hex');
    const { rows: [c] } = await t('insert into contratos(lead_id, proposta_id, slug, texto, hash, aceite) values ($1, $2, $3, $4, $5, $6) returning id', [p.lead_id, p.id, cslug, contrato, hash, aceite]);
    await t("update propostas set status = 'aceita' where id = $1", [p.id]);
    await t("update leads set stage = 'won', updated_at = now() where id = $1", [p.lead_id]);
    await virarCliente(p.lead_id, c.id, t);
    return { lead: p.lead_id, loja: p.data.loja, contrato: `/contrato/${cslug}` };
  });
  await cancelar(out.lead);
  await registrar('proposta', `${out.loja} aceitou a proposta; contrato registrado`);
  return out;
}

/* Cobranças da implantação, conforme a forma aceita no contrato */
function plano(aceite, v, hoje) {
  if (aceite.forma === 'parcelado') return Array.from({ length: OFERTA.parcelas }, (_, i) => ({ tipo: `parcela${i + 1}`, descricao: `Implantação Vitrine · parcela ${i + 1} de ${OFERTA.parcelas}`, valor: v.valorParcela, vence: i ? somaMeses(hoje, i) : somaDias(hoje, 2) }));
  const metade = Math.round(v.implantacao * 50) / 100;
  return [{ tipo: 'entrada', descricao: 'Implantação Vitrine · 1ª metade', valor: metade, vence: somaDias(hoje, 2) }, { tipo: 'entrega', descricao: 'Implantação Vitrine · 2ª metade', valor: Math.round((v.implantacao - metade) * 100) / 100, vence: null }];
}
async function gerarCobranca(leadId, pedido) {
  const { rows: [k] } = await q('select k.*, p.data proposta from contratos k join propostas p on p.id = k.proposta_id where k.lead_id = $1 order by k.id desc limit 1', [leadId]);
  if (!k) throw erro(409, 'Gere a proposta e espere o aceite antes de cobrar.');
  const { rows: [cli] } = await q('select * from clientes where lead_id = $1', [leadId]);
  const { vitrine } = await getSettings();
  const lead = await lerLead(leadId), v = k.proposta.valores, hoje = agoraBR().dia;
  let item;
  if (pedido === 'mensalidade') {
    if (!cli?.entregue) throw erro(409, 'A mensalidade começa 30 dias depois da entrega. Marque a entrega primeiro.');
    if (cli.status === 'encerrado') throw erro(409, 'Esse contrato foi encerrado.');
    if (cli.assinatura_id) throw erro(409, 'A mensalidade já está recorrente na plataforma de cobrança.');
    const { rows: [ult] } = await q("select max(vence) v from cobrancas where lead_id = $1 and tipo = 'mensalidade' and status <> 'cancelada'", [leadId]);
    if (ult.v && dia(ult.v) > somaDias(hoje, 15)) throw erro(409, `A próxima mensalidade já foi gerada, para ${dia(ult.v).split('-').reverse().join('/')}.`);
    item = { tipo: 'mensalidade', descricao: 'Mensalidade Vitrine', valor: v.mensalidade, vence: ult.v ? somaMeses(dia(ult.v), 1) : primeiroVencimento(dia(cli.entregue), cli.vencimento) };
  } else {
    const itens = plano(k.aceite, v, hoje);
    item = pedido === 'implantacao' ? itens[0] : itens.find((i) => i.tipo === pedido);
    if (!item) throw erro(400, 'Essa cobrança não existe neste contrato.');
    item.vence ||= somaDias(hoje, 2);
    const { rows: [ja] } = await q("select * from cobrancas where lead_id = $1 and tipo = $2 and status <> 'cancelada'", [leadId, item.tipo]);
    if (ja) return cobrancaRow(ja);
  }
  if (!asaasLigado() && !(vitrine.pixChave && vitrine.pixNome && vitrine.pixCidade)) throw erro(409, 'Cadastre a chave Pix em Configurações → Vitrine, ou ligue o Asaas no servidor para gerar boleto.');
  if (!asaasLigado() && k.aceite.forma === 'parcelado' && pedido !== 'mensalidade') item.descricao += ' (Pix)';
  const { rows: [row] } = await q('insert into cobrancas(lead_id, contrato_id, slug, tipo, descricao, valor, vence) values ($1, $2, $3, $4, $5, $6, $7) on conflict (lead_id, tipo, vence) where status <> \'cancelada\' do update set descricao = excluded.descricao returning *', [leadId, k.id, randomBytes(12).toString('hex'), item.tipo, item.descricao, item.valor, item.vence]);
  if (!asaasLigado() || row.provedor_id) return cobrancaRow(row);
  try {
    const cliente = await clienteAsaas({ lead: leadId, nome: k.aceite.empresa, documento: soAlfa(k.aceite.documento), email: k.aceite.email, telefone: soDigitos(lead.phone).replace(/^55(?=\d{10,11}$)/, '') });
    if (pedido === 'mensalidade') {
      // recorrente: a plataforma gera e cobra todo mês; as cobranças entram aqui pelo aviso dela
      const ass = await mensalidadeAsaas({ cliente, valor: item.valor, primeira: item.vence, referencia: `mensal-${leadId}` });
      await q('update clientes set assinatura_id = $2 where lead_id = $1', [leadId, ass]);
      await q('delete from cobrancas where id = $1 and provedor_id is null', [row.id]);
      return { assinatura: true };
    }
    const p = await cobrancaAsaas({ cliente, valor: item.valor, vence: item.vence, descricao: item.descricao, referencia: `cobranca-${row.id}` });
    const { rows: [nova] } = await q("update cobrancas set provedor = 'asaas', provedor_id = $2, url = $3 where id = $1 returning *", [row.id, p.id, p.url]);
    return cobrancaRow(nova);
  } catch (e) { throw erro(502, `A cobrança não foi gerada. ${e.message}`); }
}
const soAlfa = (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
/* 1ª mensalidade: o primeiro dia de vencimento que cair 30 dias ou mais depois da entrega */
export function primeiroVencimento(entrega, vencimento) {
  const min = somaDias(entrega, 30), d = String(Math.min(28, vencimento)).padStart(2, '0');
  const mesmo = `${min.slice(0, 8)}${d}`;
  return mesmo >= min ? mesmo : somaMeses(mesmo, 1);
}
async function marcarPaga(c, paga) {
  const { rowCount } = await q(`update cobrancas set status = $2, paga_em = ${paga ? 'coalesce(paga_em, now())' : 'null'} where id = $1 and status <> $2 and status <> 'cancelada'`, [c.id, paga ? 'paga' : 'aberta']);
  if (!rowCount) return;
  if (['entrada', 'parcela1'].includes(c.tipo)) await passo(c.lead_id, 'entrada', paga);
  if (paga) { const l = await lerLead(c.lead_id); await registrar('cobranca', `${nomeLoja(l)} pagou: ${c.descricao}`); }
}
/* Checklist: o prazo de 7 dias úteis só começa com entrada, acessos e fotos */
async function passo(leadId, id, feito) {
  if (!CHECKLIST.some((c) => c.id === id)) throw erro(400, 'Passo desconhecido.');
  return tx(async (t) => {
    const { rows: [c] } = await t('select * from clientes where lead_id = $1 for update', [leadId]);
    if (!c) return null;
    const feitos = { ...c.feitos }; if (feito) feitos[id] ||= Date.now(); else delete feitos[id];
    const hoje = agoraBR().dia, inicio = dia(c.inicio) || (podeIniciar(feitos) ? hoje : null);
    const entregue = feitos.d7 ? dia(c.entregue) || hoje : null;
    const { rows } = await t("update clientes set feitos = $2, inicio = $3, entregue = $4, renovacao = $5, status = case when status = 'encerrado' then status when $4::date is not null then 'ativo' else 'implantacao' end where lead_id = $1 returning *", [leadId, feitos, inicio, entregue, inicio ? somaMeses(inicio, OFERTA.vigenciaMeses) : null]);
    return clienteRow(rows[0]);
  });
}

const contagem = new Map();
function freio(req, balde, max, janela = 36e5) {
  const k = `${req.ip}:${balde}`, agora = Date.now();
  if (contagem.size > 5000) for (const [c, v] of contagem) if (v.fim <= agora) contagem.delete(c);
  const v = contagem.get(k);
  if (!v || v.fim <= agora) { contagem.set(k, { fim: agora + janela, n: 1 }); return; }
  if (++v.n > max) throw erro(429, 'Muitas tentativas. Tente de novo daqui a pouco.');
}

export function registerComercial(app) {
  /* ---------- lead ---------- */
  app.post('/api/leads/:id/instagram', rota(async (req) => {
    const l = await lerLead(req.params.id), manual = req.body?.arroba;
    if (manual != null) {
      const h = String(manual).trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
      if (h && !/^[a-z0-9._]{2,30}$/i.test(h)) throw erro(400, 'Confira o @. Use só letras, números, ponto e sublinhado.');
      const intelligence = l.intelligence && h ? { ...l.intelligence, fields: { ...l.intelligence.fields, instagram: { ...evidence(`https://www.instagram.com/${h}/`, { source: 'manual' }), confirmedBy: 'David' } } } : l.intelligence;
      await mudar(l.id, { instagram: h ? `@${h}` : '', instagramFonte: h ? 'manual' : '', ...(intelligence ? { intelligence } : {}) });
      return { instagram: h ? `@${h}` : '', fonte: h ? 'manual' : '' };
    }
    const d = await completeInstagram(l);
    if (d.instagram && d.instagram !== l.instagram) await mudar(l.id, { instagram: d.instagram, instagramFonte: d.instagramFonte });
    return { instagram: d.instagram || '', fonte: d.instagramFonte || '' };
  }));
  /* Sugestão da 1ª mensagem, com a versão que será guardada */
  app.get('/api/leads/:id/primeira', rota(async (req) => {
    if (!(await botOn('redator'))) throw erro(409, 'O Redator está pausado em Time de robôs.');
    return primeiraMensagem(await lerLead(req.params.id));
  }));
  /* via "radar": 1ª mensagem entra na fila com ritmo; conversa em andamento sai na hora. via "celular": você já mandou */
  app.post('/api/leads/:id/mensagem', rota(async (req) => {
    const l = await lerLead(req.params.id), { via = 'radar', modelo = null, versao = null, retorno = null } = req.body || {};
    const texto = String(req.body?.texto || '').trim().slice(0, 2000);
    if (!texto) throw erro(400, 'Escreva a mensagem.');
    if (/\{(link|loja|elogio)\}/.test(texto)) throw erro(400, 'Falta completar a mensagem.');
    if (l.blocked) throw erro(409, `Não enviado: ${l.blocked}.`);
    let destino = 'enviada';
    if (via === 'celular') { await registrarEnvio(l.id, texto, { by: 'Você', modelo, versao, doCelular: true }); destino = 'registrada'; }
    else if (!l.lastContactAt && !l.lastReplyAt) { await enqueue(l.id, texto, 'Redator', { modelo, versao }); destino = 'fila'; }
    else {
      if (waStatus().state !== 'open') throw erro(409, 'WhatsApp desconectado. Conecte em Configurações ou mande pelo celular.');
      await sendNow(l.id, texto, 'Você', { modelo, versao });
      await q("insert into outbox(lead_id, text, by, status, sent_at) values ($1, $2, 'Você', 'sent', now())", [l.id, texto]);
    }
    if (retorno) await concluir(Number(retorno));
    return { ok: true, destino, whatsapp: waStatus().state };
  }));
  app.post('/api/leads/:id/ligacao', rota(async (req) => {
    const l = await lerLead(req.params.id), { resultado, nota = '', motivo } = req.body || {};
    const r = RESULTADOS.find((x) => x.id === resultado);
    if (!r) throw erro(400, 'Escolha o resultado da ligação.');
    if (resultado === 'nao_quer' && !motivoOk(motivo)) throw erro(400, 'Escolha o motivo.');
    await q('insert into ligacoes(lead_id, user_id, resultado, nota) values ($1, $2, $3, $4)', [l.id, req.user?.id || null, resultado, String(nota).slice(0, 1000)]);
    await cancelar(l.id, { tipo: 'ligar' });
    if (resultado === 'nao_quer') { await perder(l.id, motivo, nota); return { proximo: null }; }
    const etapa = resultado === 'quer_proposta' && !['prop', 'won'].includes(l.stage) ? 'qual' : resultado === 'pediu_whatsapp' && ['found', 'gift', 'sent'].includes(l.stage) ? (l.presente ? 'accepted' : 'reply') : null;
    // falou com a pessoa: o robô não manda mais nada sozinho
    if (resultado !== 'nao_atendeu') await cancelar(l.id, { soAuto: true });
    await mudar(l.id, { lastContactAt: Date.now() }, etapa);
    const p = proximaLigacao(resultado);
    const tentativas = resultado === 'nao_atendeu' ? (await q("select count(*)::int n from ligacoes where lead_id = $1 and resultado = 'nao_atendeu'", [l.id])).rows[0].n : 0;
    await cancelar(l.id, { tipo: p.tipo });
    return { proximo: await agendar(l.id, { ...p, modelo: p.tipo === 'whatsapp' ? (l.presente ? 'presente' : 'respondeu') : null, motivo: tentativas > 1 ? `Não atendeu ${tentativas} vezes` : r.label }) };
  }));
  app.post('/api/leads/:id/retorno', rota(async (req) => {
    const l = await lerLead(req.params.id), due = Number(req.body?.due), tipo = req.body?.tipo;
    if (!['ligar', 'whatsapp', 'proposta'].includes(tipo) || !(due > Date.now() - 36e5) || due > Date.now() + 366 * 864e5) throw erro(400, 'Escolha uma data para o retorno.');
    await cancelar(l.id, { tipo });
    return agendar(l.id, { tipo, due, motivo: String(req.body?.motivo || 'Combinado').slice(0, 200) });
  }));
  app.post('/api/retornos/:id/feito', rota(async (req) => { await concluir(Number(req.params.id)); return { ok: true }; }));
  app.post('/api/leads/:id/perder', rota(async (req) => { const l = await lerLead(req.params.id); await perder(l.id, req.body?.motivo, req.body?.nota); return { ok: true }; }));
  app.post('/api/whatsapp/retomar', rota(async () => { await retomarEnvios(); return { ok: true }; }));
  /* "Fui eu": tira a última abertura contada antes de o Radar reconhecer a equipe */
  app.post('/api/leads/:id/presente/fui-eu', rota(async (req) => {
    const { rows: [p] } = await q('select * from presentes where lead_id = $1', [Number(req.params.id)]);
    const i = (p?.eventos || []).findLastIndex((e) => e.tipo === 'abriu');
    if (i < 0) throw erro(409, 'Nenhuma abertura para tirar.');
    // a mesma visita também marca bio, fim e clique: sai tudo dali em diante
    const { rows: [novo] } = await q('update presentes set eventos = $2, visitas_equipe = visitas_equipe + 1 where lead_id = $1 returning *', [p.lead_id, JSON.stringify(p.eventos.slice(0, i))]);
    if (!novo.eventos.some((e) => e.tipo === 'abriu')) {
      await q("update leads set stage = case when (data->>'lastReplyAt') is not null then 'accepted' when (data->>'lastContactAt') is not null then 'sent' else 'gift' end where id = $1 and stage = 'opened'", [p.lead_id]);
      await cancelar(p.lead_id, { tipo: 'ligar' });
    }
    return presenteRow(novo);
  }));

  /* ---------- proposta, contrato e cobrança ---------- */
  app.post('/api/leads/:id/proposta', rota(async (req) => gerarProposta(await lerLead(req.params.id), req.body || {})));
  app.post('/api/leads/:id/cobranca', rota(async (req) => gerarCobranca(Number(req.params.id), String(req.body?.tipo || 'implantacao'))));
  app.post('/api/cobrancas/:id/paga', rota(async (req) => {
    const { rows: [c] } = await q('select * from cobrancas where id = $1', [Number(req.params.id)]);
    if (!c) throw erro(404, 'Cobrança não encontrada.');
    if (c.provedor !== 'pix') throw erro(409, 'Essa cobrança é confirmada pela plataforma.');
    await marcarPaga(c, req.body?.paga !== false); return { ok: true };
  }));
  app.post('/api/cobrancas/:id/cancelar', rota(async (req) => {
    const { rows: [c] } = await q("select * from cobrancas where id = $1 and status = 'aberta'", [Number(req.params.id)]);
    if (!c) throw erro(409, 'Só dá para cancelar cobrança em aberto.');
    if (c.provedor_id) await cancelarCobrancaAsaas(c.provedor_id).catch((e) => { throw erro(502, e.message); });
    await q("update cobrancas set status = 'cancelada' where id = $1", [c.id]); return { ok: true };
  }));

  /* ---------- cliente ---------- */
  app.post('/api/clientes/:id/passo', rota(async (req) => (await passo(Number(req.params.id), req.body?.passo, req.body?.feito !== false)) || Promise.reject(erro(404, 'Cliente não encontrado.'))));
  app.patch('/api/clientes/:id', rota(async (req) => {
    const id = Number(req.params.id), b = req.body || {};
    const { rows: [c] } = await q('select * from clientes where lead_id = $1', [id]);
    if (!c) throw erro(404, 'Cliente não encontrado.');
    if (b.vencimento != null) { const v = Number(b.vencimento); if (!(Number.isInteger(v) && v >= 1 && v <= 28)) throw erro(400, 'Use um dia entre 1 e 28.'); await q('update clientes set vencimento = $2 where lead_id = $1', [id, v]); }
    if (b.relatorio) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.relatorio)) throw erro(400, 'Mês inválido.'); await q(b.enviado === false ? 'update clientes set relatorios = relatorios - $2::text where lead_id = $1' : 'update clientes set relatorios = relatorios || jsonb_build_object($2::text, $3::bigint) where lead_id = $1', b.enviado === false ? [id, b.relatorio] : [id, b.relatorio, Date.now()]); }
    if (b.renovar) await q('update clientes set renovacao = $2 where lead_id = $1', [id, somaMeses(dia(c.renovacao) || agoraBR().dia, 1)]);
    if (b.encerrar) {
      if (c.assinatura_id) await encerrarMensalidadeAsaas(c.assinatura_id).catch((e) => { throw erro(502, e.message); });
      await q("update clientes set status = 'encerrado', assinatura_id = null where lead_id = $1", [id]);
    }
    return { ok: true };
  }));

  /* ---------- público ---------- */
  const html = (reply, codigo, corpo) => reply.code(codigo).type('text/html; charset=utf-8').header('cache-control', 'no-store').header('referrer-policy', 'no-referrer').header('x-robots-tag', 'noindex,nofollow').header('x-content-type-options', 'nosniff')
    .header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'").send(corpo);
  app.get('/proposta/:slug', rota(async (req, reply) => {
    freio(req, 'ver', 120);
    const { rows: [p] } = await q('select * from propostas where slug = $1', [req.params.slug]);
    if (!p) return html(reply, 404, naoAchei('Proposta não encontrada'));
    const equipe = await ehEquipe(req);
    if (!equipe && /mozilla/i.test(req.headers['user-agent'] || '') && !/bot|preview|whatsapp|facebook|kuma/i.test(req.headers['user-agent'])) {
      await q('update propostas set aberturas = aberturas + 1 where id = $1', [p.id]);
      if (!p.aberturas) await registrar('proposta', `${p.data.loja} abriu a proposta`);
    }
    return html(reply, 200, paginaProposta({ d: p.data, slug: p.slug, status: p.status, expira: new Date(p.expires_at).getTime(), vencida: new Date(p.expires_at) < new Date(), equipe }));
  }));
  app.post('/proposta/:slug/aceitar', rota(async (req) => { freio(req, 'aceitar', 15); const { contrato } = await aceitar(req.params.slug, req.body, req); return { contrato }; }));
  app.get('/contrato/:slug', rota(async (req, reply) => {
    freio(req, 'ver', 120);
    const { rows: [c] } = await q('select k.*, p.data->>\'whatsapp\' wa from contratos k join propostas p on p.id = k.proposta_id where k.slug = $1', [req.params.slug]);
    return c ? html(reply, 200, paginaContrato({ texto: c.texto, hash: c.hash, aceite: c.aceite, whatsapp: c.wa })) : html(reply, 404, naoAchei('Contrato não encontrado'));
  }));
  app.get('/pagar/:slug', rota(async (req, reply) => {
    freio(req, 'ver', 120);
    const { rows: [c] } = await q('select c.*, l.data from cobrancas c join leads l on l.id = c.lead_id where c.slug = $1', [req.params.slug]);
    if (!c) return html(reply, 404, naoAchei('Cobrança não encontrada'));
    if (c.url) return reply.redirect(c.url);
    const { vitrine: v } = await getSettings();
    const pix = v.pixChave ? pixCopiaECola({ chave: v.pixChave, nome: v.pixNome, cidade: v.pixCidade, valor: c.valor, id: `RADAR${c.id}` }) : null;
    return html(reply, 200, paginaPagar({ c: { ...c, vence: dia(c.vence), valor: Number(c.valor) }, loja: nomeLoja(c.data), pix, qr: pix ? await QRCode.toDataURL(pix, { margin: 2, width: 480 }) : '' }));
  }));
  app.post('/webhooks/asaas', async (req, reply) => {
    if (!avisoValido(req)) return reply.code(401).send({ error: 'Não autorizado.' });
    const id = String(req.body?.payment?.id || '');
    if (!asaasLigado() || !id || !String(req.body?.event || '').startsWith('PAYMENT_')) return { ok: true };
    const p = await lerCobranca(id); // não confia no corpo do aviso
    let { rows: [c] } = await q("select * from cobrancas where provedor = 'asaas' and provedor_id = $1", [p.id]);
    if (!c && p.subscription) {
      const { rows: [cli] } = await q('select * from clientes where assinatura_id = $1', [p.subscription]);
      if (cli) ({ rows: [c] } = await q("insert into cobrancas(lead_id, contrato_id, slug, tipo, descricao, valor, vence, provedor, provedor_id, url) values ($1, $2, $3, 'mensalidade', 'Mensalidade Vitrine', $4, $5, 'asaas', $6, $7) on conflict (provedor, provedor_id) where provedor_id is not null do update set url = excluded.url returning *", [cli.lead_id, cli.contrato_id, randomBytes(12).toString('hex'), p.value, p.dueDate, p.id, p.invoiceUrl]));
    }
    if (!c) return { ok: true };
    if (p.deleted) await q("update cobrancas set status = 'cancelada' where id = $1 and status = 'aberta'", [c.id]);
    else if (['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status)) await marcarPaga(c, true);
    else if (['REFUNDED', 'PENDING', 'OVERDUE'].includes(p.status)) await marcarPaga(c, false);
    return { ok: true };
  });
}
