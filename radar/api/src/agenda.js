// Relógio do servidor: busca agendada das campanhas, vencimento da fila do Claude e faxina diária.
import { q, kvGet, kvSet, registrarErro } from './db.js';
import { botOn } from './settings.js';
import { hunt } from './cacador.js';
import { agoraBR } from '../../web/src/data/comercial.js';

export const FILA_DIAS = 7;
const registrar = (bot, t) => q('insert into activity(bot, text) values ($1, $2)', [bot, t]);

/* A campanha roda hoje? Se o servidor estava fora do ar na hora marcada, roda assim que voltar, no mesmo dia. */
export function deveRodar(c, at = Date.now()) {
  const a = c.agenda, br = agoraBR(at);
  if (c.status !== 'running' || !a?.on || !(a.dias || []).includes(br.semana) || c.ultimaAgenda === br.dia) return false;
  const [h, m] = String(a.hora || '08:00').split(':').map(Number);
  return br.hora * 60 + br.min >= h * 60 + (m || 0);
}
/* Campanha com várias cidades: uma por rodada, em rodízio */
export function cidadeDaVez(c) { const l = (c.cidades || []).filter(Boolean); return l.length ? l[(Number(c.rodada) || 0) % l.length] : c.city; }

export async function rodarCampanhas(log) {
  if (!(await botOn('cacador'))) return null;
  const { rows } = await q('select * from campaigns order by id');
  for (const r of rows) {
    const c = { ...r.data, id: r.id };
    if (!deveRodar(c)) continue;
    const cidade = cidadeDaVez(c);
    try {
      await hunt({ ...c, city: cidade, query: c.cidades?.length ? `${c.termo || c.category} em ${cidade}` : c.query }, { engine: 'google', log: (t) => registrar('cacador', t) });
    } catch (e) { log?.info?.({ campanha: c.id, motivo: e.message }, 'agenda: tenta de novo no próximo minuto'); return null; }
    await q('update campaigns set data = data || $2 where id = $1', [c.id, { ultimaAgenda: agoraBR().dia, rodada: (Number(c.rodada) || 0) + 1 }]);
    return c.id; // uma busca por vez
  }
  return null;
}
export async function vencerFila() {
  const { rowCount } = await q(`update requests set status = 'expired', done_at = now(), result = '{"nota":"Venceu: ficou mais de ${FILA_DIAS} dias na fila"}' where status = 'pending' and created_at < now() - interval '${FILA_DIAS} days'`);
  if (rowCount) await registrar('radar', `tirou da fila do Claude ${rowCount} ${rowCount === 1 ? 'pedido vencido' : 'pedidos vencidos'}`);
  return rowCount;
}
async function faxina() {
  const hoje = agoraBR().dia;
  if ((await kvGet('faxina', null)) === hoje) return;
  await q("delete from login_tentativas where at < now() - interval '1 day'");
  await q('delete from sessions where expires_at < now()');
  await q("delete from senha_resets where expires_at < now() - interval '1 day'");
  await q("delete from erros where at < now() - interval '30 days'");
  await kvSet('faxina', hoje);
}
let timer, rodando = false;
async function tick(log) {
  if (rodando) return;
  rodando = true;
  try { await vencerFila(); await faxina(); await rodarCampanhas(log); } catch (e) { await registrarErro('agenda', e); } finally { rodando = false; }
}
export function startAgenda(log) { timer = setInterval(() => tick(log), 60e3); timer.unref(); setTimeout(() => tick(log), 5e3).unref(); }
export const stopAgenda = () => clearInterval(timer);
