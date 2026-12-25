// Comprovante de Pix: chega pelo WhatsApp, o Claude lê e o Radar compara com a cobrança.
// A leitura nunca marca a cobrança como paga: comprovante se falsifica e Pix agendado não caiu.
// Quem confirma o dinheiro é o David, olhando o extrato (botão "Recebi").
import { createHash } from 'node:crypto';
import { q } from './db.js';
import { getSettings } from './settings.js';
import { agoraBR, reais } from '../../web/src/data/comercial.js';

export const LIMITE = 8 * 1024 * 1024;
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
export const tipoAceito = (mime) => { const m = String(mime || '').split(';')[0].trim().toLowerCase(); return TIPOS[m] ? m : null; };
/* O tipo sai dos primeiros bytes, não do que o remetente declarou */
export function tipoReal(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}

const abertas = async (lead) => (await q("select * from cobrancas where lead_id = $1 and status = 'aberta' and provedor = 'pix' order by vence, id", [lead])).rows;
export const temCobrancaPix = async (lead) => (await abertas(lead)).length > 0;

export async function guardarComprovante(lead, arquivo) {
  const b = Buffer.from(arquivo), mime = tipoReal(b);
  if (!mime || b.length > LIMITE) return null;
  const lista = await abertas(lead);
  if (!lista.length) return null;
  const hash = createHash('sha256').update(b).digest('hex');
  // o cliente mandou o mesmo arquivo de novo para a mesma cobrança: não duplica
  const { rows: [ja] } = await q('select id from comprovantes where lead_id = $1 and hash = $2 and cobranca_id = any($3::bigint[]) limit 1', [lead, hash, lista.map((c) => c.id)]);
  if (ja) return Number(ja.id);
  const { rows: [r] } = await q('insert into comprovantes(lead_id, cobranca_id, mime, arquivo, hash) values ($1, $2, $3, $4, $5) returning id', [lead, lista[0].id, mime, b, hash]);
  await q("insert into requests(kind, lead_id, payload) values ('comprovante', $1, $2)", [lead, { comprovante: Number(r.id) }]);
  return Number(r.id);
}

const limpo = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((x) => x.length > 2);
/* "DAVID A CAVALCANTE" é "David Alves Cavalcante": pede o primeiro nome e mais um igual */
export function mesmoNome(lido, esperado) {
  const a = limpo(lido), b = limpo(esperado);
  if (!a.length || !b.length || a[0] !== b[0]) return false;
  return b.length === 1 || a.slice(1).some((x) => b.slice(1).includes(x));
}
const diaBR = (v) => (v ? agoraBR(new Date(v).getTime()).dia : null);

/* Compara o que foi lido com a cobrança. Devolve o que não bate, em frases curtas. */
export function comparar({ leitura: l, cobranca: c, nomes, repetido = false, hoje = agoraBR().dia }) {
  if (l.tipo === 'outro') return ['Não parece um comprovante de Pix'];
  const a = [];
  if (l.tipo === 'agendado') a.push('Pix agendado: o dinheiro ainda não saiu');
  if (!(Number(l.valor) > 0)) a.push('Não deu para ler o valor');
  else if (Math.abs(Number(l.valor) - Number(c.valor)) >= 0.01) a.push(`Valor de ${reais(l.valor)}, e a cobrança é de ${reais(c.valor)}`);
  if (!l.recebedor) a.push('Não deu para ler quem recebeu');
  else if (!nomes.some((n) => mesmoNome(l.recebedor, n))) a.push(`Quem recebeu foi ${l.recebedor}`);
  if (!l.data) a.push('Não deu para ler a data');
  else if (l.data > hoje) a.push('A data é futura');
  else if (l.data < diaBR(c.created_at)) a.push('O pagamento é de antes desta cobrança');
  if (repetido) a.push('Esse comprovante já foi usado em outra cobrança');
  if (!l.id_transacao) a.push('Sem o código da transação');
  return a;
}

export async function registrarLeitura(id, leitura) {
  const { rows: [r] } = await q('select id, lead_id, cobranca_id, hash from comprovantes where id = $1', [id]);
  if (!r) return null;
  const l = { ...leitura, recebedor: String(leitura.recebedor || '').slice(0, 120), id_transacao: String(leitura.id_transacao || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 64), em: Date.now() };
  // com mais de uma cobrança aberta, vale a que tem o mesmo valor
  const lista = await abertas(r.lead_id);
  const c = lista.find((x) => Math.abs(Number(x.valor) - Number(l.valor)) < 0.01) || lista.find((x) => x.id === r.cobranca_id) || (await q('select * from cobrancas where id = $1', [r.cobranca_id])).rows[0];
  if (!c) return null;
  const { rows: rep } = await q("select 1 from comprovantes where id <> $1 and cobranca_id is distinct from $2 and (hash = $3 or ($4 <> '' and upper(leitura->>'id_transacao') = upper($4))) limit 1", [id, c.id, r.hash, l.id_transacao]);
  const { vitrine: v } = await getSettings();
  const avisos = comparar({ leitura: l, cobranca: c, nomes: [v.pixNome, v.razao].filter(Boolean), repetido: rep.length > 0 });
  const situacao = avisos.length ? 'diverge' : 'confere';
  await q('update comprovantes set leitura = $2, avisos = $3::jsonb, situacao = $4, cobranca_id = $5 where id = $1', [id, l, JSON.stringify(avisos), situacao, c.id]);
  await q("update requests set status = 'done', result = $2, done_at = now() where kind = 'comprovante' and status = 'pending' and (payload->>'comprovante')::bigint = $1", [id, { nota: avisos.length ? avisos.join('. ') : 'Os dados conferem com a cobrança' }]);
  return { situacao, avisos, cobranca: { descricao: c.descricao, valor: Number(c.valor), status: c.status } };
}

export const comprovanteRow = (r) => ({ id: Number(r.id), lead: r.lead_id, cobranca: r.cobranca_id ? Number(r.cobranca_id) : null, situacao: r.situacao, avisos: r.avisos, valor: r.leitura?.valor ?? null, at: new Date(r.created_at).getTime() });
export const listarComprovantes = async () => (await q('select id, lead_id, cobranca_id, situacao, avisos, leitura, created_at from comprovantes order by id desc limit 300')).rows.map(comprovanteRow);
export const lerArquivo = async (id) => (await q('select id, mime, arquivo from comprovantes where id = $1', [id])).rows[0] || null;

export function registerComprovantes(app) {
  // protegida pelo login, como todo /api
  app.get('/api/comprovantes/:id/arquivo', async (req, reply) => {
    const id = Number(req.params.id), r = Number.isSafeInteger(id) ? await lerArquivo(id) : null;
    if (!r) return reply.code(404).send({ error: 'Comprovante não encontrado.' });
    return reply.type(r.mime).header('cache-control', 'private, no-store').header('x-content-type-options', 'nosniff').header('content-disposition', `inline; filename="comprovante-${id}.${TIPOS[r.mime]}"`).send(r.arquivo);
  });
}
