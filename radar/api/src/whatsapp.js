// WhatsApp do número comercial (Baileys: conecta como "aparelho conectado", igual ao WhatsApp Web).
// Envio com ritmo humano: limite diário, intervalo aleatório, só em horário comercial,
// para no primeiro "não" e passa a conversa para você quando o lead responde.
import { mkdirSync } from 'node:fs';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, { DisconnectReason, downloadMediaMessage, fetchLatestBaileysVersion, useMultiFileAuthState, Browsers } from '@whiskeysockets/baileys';
import { q, tx, kvGet, kvSet, leadRow } from './db.js';
import { getSettings, patchSettings, botOn } from './settings.js';
import { agoraBR, classificar, feriado, modelo, pediuParaParar, preencher } from '../../web/src/data/comercial.js';
import { LIMITE, guardarComprovante, temCobrancaPix, tipoAceito } from './comprovantes.js';
import { cancelar, programarSeguimento, rodarFollowup } from './retornos.js';

const AUTH_DIR = process.env.WA_AUTH_DIR || '/data/wa-auth';
const log = pino({ level: 'warn' });

const wa = { sock: null, state: 'off', qr: null, number: null, error: null, nextAt: 0 };
export const waStatus = () => ({ state: wa.state, qr: wa.qr, number: wa.number, error: wa.error, nextAt: wa.nextAt || null });

/* ---------- números ---------- */
export function toDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d;
}
const jidDigits = (jid) => String(jid || '').split('@')[0].split(':')[0];

const setWaSettings = (patch) => patchSettings('whatsapp', patch);

/* ---------- conexão ---------- */
export async function connect() {
  if (wa.sock && ['connecting', 'qr', 'open'].includes(wa.state)) return waStatus();
  mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  wa.state = 'connecting'; wa.error = null;
  const sock = makeWASocket({ version, auth: state, logger: log, browser: Browsers.ubuntu('Teleios Radar'), markOnlineOnConnect: false, syncFullHistory: false });
  wa.sock = sock;
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async (u) => {
    if (u.qr) { wa.state = 'qr'; wa.qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 280 }); }
    if (u.connection === 'open') {
      wa.state = 'open'; wa.qr = null;
      wa.number = jidDigits(sock.user?.id);
      await setWaSettings({ connected: true, number: `+${wa.number}` });
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      wa.sock = null; wa.qr = null;
      if (code === DisconnectReason.loggedOut) {
        wa.state = 'off'; wa.number = null;
        await setWaSettings({ connected: false, number: '' });
      } else {
        wa.state = 'connecting';
        setTimeout(() => connect().catch((e) => { wa.state = 'error'; wa.error = e.message; }), 4000);
      }
    }
  });
  // "append" é o que chegou enquanto o Radar estava fora do ar (reinício, atualização, queda)
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!['notify', 'append'].includes(type)) return;
    for (const m of messages) await onIncoming(m).catch((e) => log.warn(e)); // uma por vez, na ordem
  });
  // status 3 ou mais = chegou no aparelho do cliente
  sock.ev.on('messages.update', (lista) => {
    for (const { key, update } of lista) if (key?.fromMe && key.id && Number(update?.status) >= 3) q('update outbox set entregue_at = coalesce(entregue_at, now()) where wa_id = $1', [key.id]).catch((e) => log.warn(e));
  });
  return waStatus();
}

export async function logout() {
  try { await wa.sock?.logout(); } catch { /* já desconectado */ }
  wa.sock = null; wa.state = 'off'; wa.qr = null; wa.number = null;
  await setWaSettings({ connected: false, number: '' });
  const { rm } = await import('node:fs/promises');
  await rm(AUTH_DIR, { recursive: true, force: true });
}

/* Ao subir o servidor: reconecta se já havia sessão salva */
export async function resume() {
  const { existsSync } = await import('node:fs');
  if (existsSync(`${AUTH_DIR}/creds.json`)) connect().catch((e) => { wa.state = 'error'; wa.error = e.message; });
  setInterval(() => tick().catch((e) => log.warn(e)), 30e3).unref();
}

/* ---------- conversa ---------- */
async function pushMsg(lead, msg, control) {
  await q(`insert into conversations(lead_id, control, messages) values ($1, coalesce($3, 'bot'), jsonb_build_array($2::jsonb))
           on conflict (lead_id) do update set messages = conversations.messages || jsonb_build_array($2::jsonb), control = coalesce($3, conversations.control)`, [lead, msg, control ?? null]);
}

/* Descobre o JID real do número (alguns celulares antigos não têm o 9) */
async function resolveJid(phone) {
  const d = toDigits(phone);
  if (d.length < 12) throw new Error('Telefone inválido.');
  const [r] = await wa.sock.onWhatsApp(d);
  if (!r?.exists) throw new Error('Esse número não tem WhatsApp.');
  return r;
}

/* Envia agora (respostas suas dentro da conversa) */
export async function sendNow(leadId, text, by = 'Você', extra = {}) {
  if (wa.state !== 'open') throw new Error('WhatsApp desconectado. Conecte em Configurações.');
  const { rows } = await q('select * from leads where id = $1', [leadId]);
  if (!rows[0]) throw new Error('Lead não existe.');
  const lead = leadRow(rows[0]);
  if (lead.blocked) throw new Error(`Não enviado: ${lead.blocked}.`);
  const r = lead.waJid ? { jid: lead.waJid, lid: lead.waLid } : await resolveJid(lead.phone);
  const sent = await wa.sock.sendMessage(r.jid, { text });
  await q('update leads set data = data || $2 where id = $1', [leadId, { waJid: r.jid, waLid: r.lid || lead.waLid || null, waSentJid: sent?.key?.remoteJid || null }]);
  await registrarEnvio(leadId, text, { by, ...extra });
  return { ok: true, waId: sent?.key?.id || null };
}

/* Uma mensagem saiu (pelo Radar ou pelo seu celular): guarda na conversa e programa os retornos */
export async function registrarEnvio(leadId, text, { by = 'Você', modelo: m = null, versao = null, doCelular = false } = {}) {
  const { rows } = await q('select l.*, c.control from leads l left join conversations c on c.lead_id = l.id where l.id = $1', [leadId]);
  if (!rows[0]) return;
  const antes = rows[0].data;
  const slug = String(antes.presente || '').split('/').pop();
  const mandouLink = !!slug && text.includes(`/presente/${slug}`);
  const patch = { lastContactAt: Date.now(), ...(m === 'primeira' && !antes.abordagem ? { abordagem: { versao: versao || 'A', at: Date.now() } } : {}), ...(mandouLink ? { presenteEnviado: Date.now() } : {}) };
  await q("update leads set data = data || $2, stage = case when stage in ('found','gift') then 'sent' else stage end, updated_at = now() where id = $1", [leadId, patch]);
  await pushMsg(leadId, { t: 'out', by, me: by === 'Você', text, at: Date.now(), modelo: m || undefined, versao: versao || undefined });
  if (by === 'Follow-up') return;
  const primeira = !antes.lastContactAt && !antes.lastReplyAt;
  if (mandouLink || primeira) await programarSeguimento(leadId, { link: mandouLink, manual: doCelular || (!primeira && rows[0].control === 'me') });
  else await cancelar(leadId, { tipo: 'whatsapp' });
}

async function findLeadByJid(m) {
  const k = m.key;
  const cands = [k.remoteJid, k.remoteJidAlt, k.senderPn, k.participant, k.participantAlt].filter(Boolean);
  for (const j of cands) {
    const { rows } = await q("select * from leads where data->>'waJid' = $1 or data->>'waLid' = $1 or data->>'waSentJid' = $1 limit 1", [j]);
    if (rows[0]) return rows[0];
  }
  for (const j of cands.filter((x) => x.endsWith('@s.whatsapp.net'))) {
    const d = jidDigits(j);
    const tail = d.slice(-8); // compara pelo final (com ou sem o 9)
    const { rows } = await q("select * from leads where regexp_replace(coalesce(data->>'phone',''), '\\D', '', 'g') like '%' || $1 limit 1", [tail]);
    if (rows[0]) return rows[0];
  }
  return null;
}

/* Mensagem temporária, de ver uma vez e documento com legenda vêm embrulhadas */
export function conteudo(message) {
  let c = message;
  for (let i = 0; i < 5 && c; i++) {
    const dentro = c.ephemeralMessage || c.viewOnceMessage || c.viewOnceMessageV2 || c.viewOnceMessageV2Extension || c.documentWithCaptionMessage;
    if (!dentro) break;
    c = dentro.message;
  }
  return c || null;
}
/* Texto que vai para a conversa. Vazio = aviso interno do WhatsApp (apagou, editou, mudou a chave), que não é resposta */
export function textoDe(c) {
  if (!c) return '';
  if (c.reactionMessage) return c.reactionMessage.text ? `reagiu com ${c.reactionMessage.text}` : '';
  const t = c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption || c.videoMessage?.caption || c.documentMessage?.caption || c.buttonsResponseMessage?.selectedDisplayText || c.templateButtonReplyMessage?.selectedDisplayText || c.listResponseMessage?.title;
  if (t) return t;
  const tipos = { audioMessage: '[áudio]', imageMessage: '[imagem]', videoMessage: '[vídeo]', documentMessage: '[documento]', stickerMessage: '[figurinha]', contactMessage: '[contato]', contactsArrayMessage: '[contato]', locationMessage: '[localização]', liveLocationMessage: '[localização]' };
  const k = Object.keys(tipos).find((x) => c[x]);
  if (k) return tipos[k];
  const internos = ['protocolMessage', 'senderKeyDistributionMessage', 'messageContextInfo', 'keepInChatMessage', 'pinInChatMessage', 'encReactionMessage', 'pollUpdateMessage'];
  return Object.keys(c).some((x) => c[x] && !internos.includes(x)) ? '[mensagem]' : '';
}

async function onIncoming(m) {
  if (m.key.fromMe || !m.message || m.key.remoteJid?.endsWith('@g.us') || /@(broadcast|newsletter)$/.test(m.key.remoteJid || '')) return;
  const c = conteudo(m.message), text = textoDe(c);
  if (!text) return;
  const at = Number(m.messageTimestamp) * 1000 || Date.now();
  if (at < Date.now() - 7 * 864e5) return; // histórico antigo não vira resposta nova
  const row = await findLeadByJid(m);
  if (!row) return; // não é lead do Radar: ignora (o WhatsApp do celular continua normal)
  if (m.key.id && (await q('select 1 from conversations where lead_id = $1 and messages @> $2::jsonb', [row.id, JSON.stringify([{ wid: m.key.id }])])).rows[0]) return; // já entrou
  if (!row.data.waLid && m.key.remoteJid?.endsWith('@lid')) await q('update leads set data = data || $2 where id = $1', [row.id, { waLid: m.key.remoteJid }]);
  await receber(row.id, text, { wid: m.key.id, at });
  // foto ou PDF de quem tem Pix em aberto: guarda para o Claude ler
  const midia = c.imageMessage || c.documentMessage;
  if (midia && tipoAceito(midia.mimetype) && Number(midia.fileLength || 0) <= LIMITE && await temCobrancaPix(row.id)) {
    const nome = row.data.brandName || row.data.name;
    try {
      const arquivo = await downloadMediaMessage(m, 'buffer', {}, { logger: log, reuploadRequest: wa.sock?.updateMediaMessage });
      if (await guardarComprovante(row.id, arquivo)) await q("insert into activity(bot, text) values ('cobranca', $1)", [`${nome} mandou um arquivo que pode ser o comprovante`]);
    } catch (e) { log.warn(e); await q("insert into activity(bot, text) values ('cobranca', $1)", [`Não consegui baixar o arquivo de ${nome}. Veja no celular.`]); }
  }
}

/* Triagem: separa a resposta por intenção, tira o robô da conversa e para os retornos */
export async function receber(leadId, text, { wid, at = Date.now() } = {}) {
  const { rows: [row] } = await q('select * from leads where id = $1', [leadId]);
  if (!row) return null;
  const { messages } = await getSettings();
  // pedir para parar vale sempre, mesmo com a Triagem pausada
  const isOut = pediuParaParar(text, messages.optOut);
  const intent = isOut ? 'sem_interesse' : (await botOn('triagem')) ? classificar(text, messages.optOut) : 'neutro';
  await pushMsg(leadId, { t: 'in', text, at, intent, wid: wid || undefined }, 'me');
  const patch = { lastReplyAt: at, intencao: intent, ...(isOut ? { blocked: 'Pediu para não ser contatado' } : {}) };
  await q("update leads set data = data || $2, stage = case when stage in ('found','gift','sent') then (case when $3 = 'interessado' and exists (select 1 from presentes p where p.lead_id = leads.id) then 'accepted' else 'reply' end) when stage = 'opened' then 'reply' else stage end, updated_at = now() where id = $1", [leadId, patch, intent]);
  await q("delete from outbox where lead_id = $1 and status = 'pending'", [leadId]); // não insiste depois da resposta
  await cancelar(leadId, isOut ? {} : { tipo: 'whatsapp' });
  if (isOut) await kvSet('approvals', (await kvGet('approvals', [])).filter((a) => a.lead !== leadId));
  const FRASE = { interessado: 'quer conversar', duvida: 'tem uma dúvida', ligacao: 'pediu uma ligação', sem_interesse: isOut ? 'pediu para parar' : 'não quer agora', neutro: 'respondeu' };
  await q('insert into activity(bot, text) values ($1, $2)', ['triagem', `${row.data.brandName || row.data.name} ${FRASE[intent]}`]);
  return intent;
}

/* ---------- fila de envio com ritmo ---------- */
export function inWindow(limits, now = Date.now()) {
  const br = agoraBR(now), hm = br.hora * 60 + br.min;
  const [sh, sm] = String(limits.start || '09:00').split(':').map(Number);
  const [eh, em] = String(limits.end || '18:00').split(':').map(Number);
  if (limits.skipHolidays !== false && feriado(br.dia)) return false;
  return (limits.days || [1, 2, 3, 4, 5]).includes(br.semana) && hm >= sh * 60 + sm && hm < eh * 60 + em;
}

export async function sentTodayCount() {
  const { rows } = await q("select count(*)::int as n from outbox where status = 'sent' and sent_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'");
  return rows[0].n;
}

/* 3 mensagens seguidas sem chegar no aparelho (6 h depois) ou com erro de envio: para tudo e avisa */
async function conferirEntrega() {
  const desde = Number((await getSettings()).whatsapp.retomadoEm) || 0;
  const { rows } = await q("select status, entregue_at, sent_at, coalesce(sent_at, created_at) quando from outbox where coalesce(sent_at, created_at) > now() - interval '7 days' and ((status = 'failed' and coalesce(error,'') !~ 'não tem WhatsApp|Telefone inválido|Não enviado') or (status = 'sent' and wa_id is not null and (entregue_at is not null or sent_at < now() - interval '6 hours'))) order by coalesce(sent_at, created_at) desc limit 3");
  const ruins = rows.filter((r) => (r.status === 'failed' || !r.entregue_at) && new Date(r.quando).getTime() > desde);
  if (rows.length < 3 || ruins.length < 3) return false;
  await setWaSettings({ pausado: 'As 3 últimas mensagens não foram entregues.' });
  await q("insert into activity(bot, text) values ('followup', 'pausou os envios: 3 mensagens seguidas não foram entregues')");
  return true;
}

let ocupado = false;
async function tick() {
  if (ocupado) return;
  ocupado = true;
  try {
    const { limits, whatsapp } = await getSettings();
    if (!inWindow(limits)) return;
    await rodarFollowup(enqueue, (t) => q("insert into activity(bot, text) values ('followup', $1)", [t]));
    if (wa.state !== 'open' || whatsapp.pausado || Date.now() < wa.nextAt) return;
    if ((await sentTodayCount()) >= (limits.daily || 20)) return;
    if (await conferirEntrega()) return;
    const { rows } = await q("select * from outbox where status = 'pending' order by created_at limit 1");
    const item = rows[0];
    if (!item) return;
    try {
      const r = await sendNow(item.lead_id, item.text, item.by || 'Redator', { modelo: item.modelo, versao: item.versao });
      await q("update outbox set status = 'sent', sent_at = now(), wa_id = $2 where id = $1", [item.id, r.waId]);
    } catch (e) {
      await q("update outbox set status = 'failed', error = $2, sent_at = now() where id = $1", [item.id, e.message]);
    }
    const min = Number(limits.minInterval) || 3; const max = Math.max(min, Number(limits.maxInterval) || 9);
    wa.nextAt = Date.now() + (min + Math.random() * (max - min)) * 60e3;
  } finally { ocupado = false; }
}
export const retomarEnvios = () => setWaSettings({ pausado: null, retomadoEm: Date.now() });

/* Coloca uma mensagem na fila de envio */
export async function enqueue(leadId, text, by = 'Redator', { modelo: m = null, versao = null } = {}) {
  await tx(async (t) => {
    await t('select pg_advisory_xact_lock(728194, $1)', [leadId]);
    const { rowCount } = await t("update outbox set text = $2, by = $3, modelo = $4, versao = $5 where lead_id = $1 and status = 'pending'", [leadId, text, by, m, versao]);
    if (!rowCount) await t('insert into outbox(lead_id, text, by, modelo, versao) values ($1, $2, $3, $4, $5)', [leadId, text, by, m, versao]);
  });
}

/* Redator: 1ª mensagem do plano, alternando as versões A e B */
export async function primeiraMensagem(lead) {
  const { messages } = await getSettings();
  const { rows } = await q("select count(*) filter (where data->'abordagem'->>'versao' = 'A')::int a, count(*) filter (where data->'abordagem'->>'versao' = 'B')::int b from leads");
  const fila = (await q("select versao, count(*)::int n from outbox where status = 'pending' and versao is not null group by versao")).rows;
  const n = (v) => Number(rows[0][v.toLowerCase()]) + (fila.find((f) => f.versao === v)?.n || 0);
  const versao = n('B') < n('A') ? 'B' : 'A';
  return { versao, texto: preencher(messages.versoes?.[versao] || modelo('primeira', versao).texto, lead) };
}
