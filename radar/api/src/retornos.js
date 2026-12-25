// Próximos passos de cada lead.
//  - auto: o robô Follow-up manda sozinho (2º contato no dia 2, último no dia 5)
//  - manual: lembrete seu na tela "Ligar agora" (ligar, mandar o presente, gerar a proposta)
import { q, kvGet, kvSet, leadRow } from './db.js';
import { botOn, getSettings } from './settings.js';
import { agoraBR, instanteBR, modelo, preencher, somaDias, somaUteis } from '../../web/src/data/comercial.js';

export const retornoRow = (r) => ({ id: Number(r.id), lead: r.lead_id, tipo: r.tipo, auto: r.auto, modelo: r.modelo, motivo: r.motivo, due: new Date(r.due_at).getTime(), status: r.status, criado: new Date(r.created_at).getTime() });

export async function agendar(lead, { tipo, auto = false, modelo: m = null, motivo = '', due }) {
  const { rows } = await q('insert into retornos(lead_id, tipo, auto, modelo, motivo, due_at) values ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0)) returning *', [lead, tipo, auto, m, motivo, due]);
  return retornoRow(rows[0]);
}
export async function cancelar(lead, { soAuto = false, tipo = null } = {}) {
  await q("update retornos set status = 'cancelled', done_at = now() where lead_id = $1 and status = 'pending' and ($2 = false or auto) and ($3::text is null or tipo = $3)", [lead, soAuto, tipo]);
}
export const concluir = (id) => q("update retornos set status = 'done', done_at = now() where id = $1 and status = 'pending'", [id]);

/* Depois de uma mensagem sua ou do robô: programa os dois retornos.
   "manual" = a mensagem saiu do seu celular ou a conversa já é sua; aí o robô só lembra você. */
export async function programarSeguimento(lead, { link = false, manual = false } = {}) {
  const { maxFollowups = 2 } = (await getSettings()).messages;
  const { dia } = agoraBR();
  await cancelar(lead, { tipo: 'whatsapp' });
  const passos = [
    { n: 2, modelo: link ? 'abriu' : 'dia2', motivo: link ? 'Mandou o presente e não teve resposta' : 'Não respondeu a 1ª mensagem' },
    { n: 5, modelo: 'dia5', motivo: 'Último contato' },
  ].slice(0, Math.max(0, Math.min(2, Number(maxFollowups))));
  for (const p of passos) await agendar(lead, { tipo: 'whatsapp', auto: !manual, modelo: p.modelo, motivo: p.motivo, due: instanteBR(somaDias(dia, p.n), '09:30') });
}

/* Robô Follow-up: põe na fila de envio o que venceu. Quem respondeu, bloqueou ou saiu do funil não recebe. */
export async function rodarFollowup(enqueue, log = async () => {}) {
  if (!(await botOn('followup'))) return 0;
  await kvSet('robo_followup', Date.now());
  const { rows } = await q("select distinct on (r.lead_id) r.*, l.id lid, l.stage, l.data, l.campaign_id, l.created_at lead_at, c.control from retornos r join leads l on l.id = r.lead_id left join conversations c on c.lead_id = l.id where r.status = 'pending' and r.auto and r.due_at <= now() order by r.lead_id, r.due_at desc limit 100");
  let n = 0;
  for (const r of rows) {
    const lead = leadRow({ id: r.lid, stage: r.stage, data: r.data, campaign_id: r.campaign_id, created_at: r.lead_at });
    const respondeu = Number(lead.lastReplyAt || 0) > new Date(r.created_at).getTime();
    if (respondeu || lead.blocked || ['qual', 'prop', 'won', 'lost'].includes(lead.stage)) { await cancelar(r.lead_id, { soAuto: true }); continue; }
    if (r.control === 'me') { await q("update retornos set auto = false where lead_id = $1 and status = 'pending' and auto", [r.lead_id]); continue; }
    // servidor ficou parado: manda só o mais recente e fecha os anteriores
    const { rowCount } = await q("update retornos set status = 'done', done_at = now() where lead_id = $1 and auto and status = 'pending' and due_at <= now()", [r.lead_id]);
    if (!rowCount) continue;
    await enqueue(r.lead_id, preencher(modelo(r.modelo).texto, lead), 'Follow-up', { modelo: r.modelo });
    await log(`pôs na fila ${r.modelo === 'dia5' ? 'o último contato' : 'o 2º contato'} com ${lead.brandName || lead.name}`);
    n++;
  }
  return n;
}

/* Abriu o presente 2 vezes: vale uma ligação no próximo dia útil */
export async function lembrarLigacao(lead, motivo) {
  const { rows } = await q("select 1 from retornos where lead_id = $1 and tipo = 'ligar' and status = 'pending'", [lead]);
  if (rows.length) return;
  await agendar(lead, { tipo: 'ligar', motivo, due: instanteBR(somaUteis(agoraBR().dia, 1), '09:00') });
}
export const ultimaRodada = (robo) => kvGet(`robo_${robo}`, null);
