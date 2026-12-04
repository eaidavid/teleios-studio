// Assistente pelo WhatsApp: o David manda um pedido do celular pessoal para o número comercial do Radar
// ("procure 10 vagas de suporte e aplique", "como está o funil hoje?"), o Claude executa usando os MCPs
// (Radar, Vagas, site) e responde com o relatório no próprio WhatsApp.
//
// Variáveis: ANTHROPIC_API_KEY (obrigatória), ASSISTENTE_NUMEROS (números autorizados, separados por vírgula),
// MCP_TOKEN + PUBLIC_URL (MCP do próprio Radar), VAGAS_MCP_URL e SITE_MCP_URL (opcionais).
// Só números da lista dão ordens; qualquer outro remetente segue o fluxo normal de leads.
import Anthropic from '@anthropic-ai/sdk';
import { kvGet, kvSet, q } from './db.js';

const MODEL = process.env.ASSISTENTE_MODELO || 'claude-opus-5-5';
const MAX_CONTINUACOES = 8; // retomadas de pause_turn por pedido
const HISTORICO = 12; // mensagens (pedido/resposta) lembradas por número
const LIMITE_WHATSAPP = 3500;

/* ---------- quem pode dar ordens ---------- */
// Compara pelo número "núcleo": sem 55 e sem o 9 extra do celular (o WhatsApp às vezes entrega sem ele).
export function nucleo(num) {
  let d = String(num || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length === 11 && d[2] === '9') d = d.slice(0, 2) + d.slice(3);
  return d;
}
const autorizados = () => String(process.env.ASSISTENTE_NUMEROS || '').split(',').map(nucleo).filter((d) => d.length >= 10);
export const assistenteLigado = () => Boolean(process.env.ANTHROPIC_API_KEY) && autorizados().length > 0;

/** Devolve o número autorizado que mandou a mensagem (ou null). Só aceita JIDs de telefone, não grupos. */
export function remetenteAutorizado(key) {
  if (!assistenteLigado() || !key?.remoteJid || key.remoteJid.endsWith('@g.us')) return null;
  const lista = autorizados();
  const cands = [key.remoteJid, key.remoteJidAlt, key.senderPn, key.participant, key.participantAlt]
    .filter((j) => j && j.endsWith('@s.whatsapp.net'));
  for (const j of cands) if (lista.includes(nucleo(j))) return nucleo(j);
  return null;
}

/* ---------- MCPs que o Claude usa ---------- */
function servidores() {
  const lista = [];
  const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
  if (base && (process.env.MCP_TOKEN || '').length >= 24) lista.push({ type: 'url', name: 'radar', url: `${base}/mcp/${process.env.MCP_TOKEN}` });
  if (process.env.VAGAS_MCP_URL) lista.push({ type: 'url', name: 'vagas', url: process.env.VAGAS_MCP_URL });
  if (process.env.SITE_MCP_URL) lista.push({ type: 'url', name: 'site', url: process.env.SITE_MCP_URL });
  return lista;
}

const SISTEMA = `Você é o assistente pessoal do David (Agência Teleios) e recebe pedidos dele pelo WhatsApp.
Você tem ferramentas de até três sistemas dele: Radar (prospecção de clientes da agência), Vagas (busca e candidatura a vagas de emprego para ele) e o site da agência.
Como trabalhar:
- Faça o pedido até o fim com as ferramentas, sem pedir confirmação para consultar ou para o que ele pediu explicitamente. "Procure X vagas e aplique" é pedido explícito: busque (buscar_novas_vagas; acompanhe com situacao_da_busca usando aguardar_segundos de no máximo 90, repetindo se preciso), mande as melhores para o robô (aplicar_nas_melhores) e confira o robô (ver_robo).
- Ações que ele NÃO pediu e que mexem com outras pessoas ou não têm volta (mandar mensagem a lead, excluir, desligar o modo ensaio do robô de vagas, publicar o site) você não faz: descreva e pergunte.
- Se uma ferramenta falhar ou um sistema não estiver disponível, diga o que não deu e siga com o resto.
- Não invente dados. Use só o que as ferramentas devolverem.
Resposta (vai para o WhatsApp):
- Português do Brasil, tom próximo e direto, curta: comece pelo resultado, depois os itens principais em lista.
- Formatação do WhatsApp: *negrito* com um asterisco, listas com "• ", sem títulos com #, sem tabelas, sem markdown de link (cole o link puro).
- No máximo ~15 linhas, a não ser que ele peça detalhe. Termine com o próximo passo, se houver (ex.: "modo ensaio ligado: quer que eu envie de verdade?").`;

let cliente = null;
const claude = () => (cliente ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 15 * 60e3 }));

/** Roda o pedido no Claude com os MCPs, retomando pause_turn, e devolve o texto final. */
export async function executarPedido(numero, pedido, { aoProgresso } = {}) {
  const mcp = servidores();
  if (!mcp.length) return 'Nenhum MCP configurado no Radar (MCP_TOKEN/PUBLIC_URL, VAGAS_MCP_URL, SITE_MCP_URL).';
  const chave = `assistente:${numero}`;
  const anteriores = await kvGet(chave, []);
  const messages = [...anteriores, { role: 'user', content: pedido }];

  const params = {
    model: MODEL,
    max_tokens: 32000,
    betas: ['mcp-client-2025-11-20', 'server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'high' },
    system: `${SISTEMA}\nHoje é ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'full', timeStyle: 'short' })}.`,
    mcp_servers: mcp,
    tools: mcp.map((s) => ({ type: 'mcp_toolset', mcp_server_name: s.name })),
  };

  let resposta;
  const turno = [...messages];
  const ferramentas = [];
  for (let i = 0; i <= MAX_CONTINUACOES; i++) {
    resposta = await claude().beta.messages.stream({ ...params, messages: turno }).finalMessage();
    for (const b of resposta.content) if (b.type === 'mcp_tool_use') ferramentas.push(`${b.server_name}.${b.name}`);
    if (resposta.stop_reason !== 'pause_turn') break;
    // O servidor pausou um turno longo: devolve o que veio e ele continua de onde parou.
    turno.push({ role: 'assistant', content: resposta.content });
    if (i === 1) aoProgresso?.('Ainda trabalhando no seu pedido… ⏳');
  }

  let texto;
  if (resposta.stop_reason === 'refusal') texto = 'Não consegui atender esse pedido. Tenta reformular?';
  else {
    texto = resposta.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (resposta.stop_reason === 'pause_turn') texto = `${texto}\n\n(Parei por limite de tempo. Manda "continua" que eu sigo.)`.trim();
    if (resposta.stop_reason === 'max_tokens') texto = `${texto}\n\n(Resposta cortada pelo tamanho.)`.trim();
  }
  if (!texto) texto = 'Feito.';

  // Guarda só o texto (pedido e resposta) para entender o próximo pedido ("e as de QA?").
  await kvSet(chave, [...messages, { role: 'assistant', content: texto }].slice(-HISTORICO));
  await q('insert into activity(bot, text) values ($1, $2)', ['assistente', `Pedido pelo WhatsApp: "${pedido.slice(0, 80)}" (${ferramentas.length} ferramenta${ferramentas.length === 1 ? '' : 's'})`]);
  return texto;
}

/** Quebra um texto longo em mensagens de WhatsApp, cortando em fim de linha. */
export function partes(texto, max = LIMITE_WHATSAPP) {
  const out = [];
  let resto = texto;
  while (resto.length > max) {
    let corte = resto.lastIndexOf('\n', max);
    if (corte < max * 0.5) corte = max;
    out.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) out.push(resto);
  return out;
}

/* ---------- atendimento (um pedido por vez por número) ---------- */
const ocupado = new Set();

export async function atender(numero, texto, responder) {
  const t = texto.trim();
  if (/^(esquece|limpa|nova conversa|reset)$/i.test(t)) {
    await kvSet(`assistente:${numero}`, []);
    return responder('Pronto, comecei uma conversa nova.');
  }
  if (ocupado.has(numero)) return responder('Ainda estou no seu pedido anterior. Te aviso quando terminar.');
  ocupado.add(numero);
  try {
    await responder('Recebi! Já estou cuidando disso. 👍');
    const final = await executarPedido(numero, t, { aoProgresso: (m) => responder(m).catch(() => {}) });
    for (const p of partes(final)) await responder(p);
  } catch (e) {
    const status = e?.status ? ` (${e.status})` : '';
    await responder(`Deu erro ao executar o pedido${status}: ${String(e?.message || e).slice(0, 300)}`).catch(() => {});
  } finally {
    ocupado.delete(numero);
  }
}
