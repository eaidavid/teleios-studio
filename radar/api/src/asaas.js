// Asaas: gera Pix, boleto e mensalidade recorrente. Opcional: só liga com ASAAS_API_KEY no servidor.
// Documentação: https://docs.asaas.com
import { timingSafeEqual } from 'node:crypto';

const BASE = () => (process.env.ASAAS_URL || 'https://api.asaas.com/v3').replace(/\/$/, '');
export const asaasLigado = () => !!process.env.ASAAS_API_KEY;
async function chamar(caminho, metodo = 'GET', corpo) {
  const res = await fetch(`${BASE()}${caminho}`, {
    method: metodo, signal: AbortSignal.timeout(20000), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { access_token: process.env.ASAAS_API_KEY, 'user-agent': 'TeleiosRadar/2.1', 'content-type': 'application/json' },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Asaas: ${j.errors?.[0]?.description || `HTTP ${res.status}`}`);
  return j;
}
/* Um cadastro por lead, achado pela referência: repetir o pedido não duplica */
export async function clienteAsaas({ lead, nome, documento, email, telefone }) {
  const ref = `lead-${lead}`;
  const achou = await chamar(`/customers?externalReference=${encodeURIComponent(ref)}&limit=1`);
  if (achou.data?.[0]) return achou.data[0].id;
  return (await chamar('/customers', 'POST', { name: nome, cpfCnpj: documento, email: email || undefined, mobilePhone: telefone || undefined, externalReference: ref })).id;
}
export async function cobrancaAsaas({ cliente, valor, vence, descricao, referencia }) {
  const achou = await chamar(`/payments?externalReference=${encodeURIComponent(referencia)}&limit=1`);
  const p = achou.data?.[0] || await chamar('/payments', 'POST', { customer: cliente, billingType: 'UNDEFINED', value: valor, dueDate: vence, description: descricao, externalReference: referencia });
  return { id: p.id, url: p.invoiceUrl };
}
export async function mensalidadeAsaas({ cliente, valor, primeira, referencia }) {
  const achou = await chamar(`/subscriptions?externalReference=${encodeURIComponent(referencia)}&limit=1`);
  return (achou.data?.[0] || await chamar('/subscriptions', 'POST', { customer: cliente, billingType: 'UNDEFINED', value: valor, nextDueDate: primeira, cycle: 'MONTHLY', description: 'Mensalidade Vitrine Teleios', externalReference: referencia })).id;
}
/* O aviso só diz qual cobrança mudou; o estado de verdade é lido de novo na API */
export const lerCobranca = (id) => chamar(`/payments/${encodeURIComponent(id)}`);
export const cancelarCobrancaAsaas = (id) => chamar(`/payments/${encodeURIComponent(id)}`, 'DELETE');
export const encerrarMensalidadeAsaas = (id) => chamar(`/subscriptions/${encodeURIComponent(id)}`, 'DELETE');
export function avisoValido(req) {
  const quer = Buffer.from(process.env.ASAAS_WEBHOOK_TOKEN || ''), veio = Buffer.from(String(req.headers['asaas-access-token'] || ''));
  return quer.length >= 32 && quer.length === veio.length && timingSafeEqual(quer, veio);
}
