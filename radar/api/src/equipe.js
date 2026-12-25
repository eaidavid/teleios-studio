// Reconhece visitas da própria equipe, para não contar como abertura do cliente.
// O presente pode ficar em outro subdomínio, onde o cookie de sessão não chega;
// por isso existe um cookie só de marcação, assinado, no domínio inteiro.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { q, kvGet, kvSet } from './db.js';

const NOME = 'radar_equipe', DIAS = 180, IP_HORAS = 24;
let segredo;
async function chave() {
  if (segredo) return segredo;
  await q("insert into kv(key, value) values ('segredo_equipe', $1) on conflict (key) do nothing", [JSON.stringify(randomBytes(32).toString('hex'))]);
  return (segredo = await kvGet('segredo_equipe'));
}
export function dominioCookie() {
  if (process.env.COOKIE_DOMAIN) return process.env.COOKIE_DOMAIN;
  try { const h = new URL(process.env.PUBLIC_URL).hostname; return h.startsWith('radar.') ? h.slice(6) : undefined; } catch { return undefined; }
}
const assina = async (corpo) => createHmac('sha256', await chave()).update(corpo).digest('hex');

export async function marcarEquipe(req, reply) {
  const corpo = `v1.${Date.now() + DIAS * 864e5}`;
  reply.setCookie(NOME, `${corpo}.${await assina(corpo)}`, { path: '/', domain: dominioCookie(), httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: DIAS * 86400 });
  await lembrarIp(req.ip);
}
const vistos = new Map();
/* Guarda o IP de quem usa o painel por 24 h (o IP do celular muda e pode ser de outra pessoa amanhã) */
export async function lembrarIp(ip) {
  if (!ip || Date.now() - (vistos.get(ip) || 0) < 10 * 6e4) return;
  if (vistos.size > 200) vistos.clear();
  vistos.set(ip, Date.now());
  const cur = await kvGet('equipe_ips', {});
  await kvSet('equipe_ips', { ...Object.fromEntries(Object.entries(cur).filter(([, at]) => at > Date.now() - IP_HORAS * 36e5)), [ip]: Date.now() });
}
export async function ehEquipe(req) {
  const [v, exp, mac] = String(req.cookies?.[NOME] || '').split('.');
  if (mac && Number(exp) > Date.now()) {
    const a = Buffer.from(mac), b = Buffer.from(await assina(`${v}.${exp}`));
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return Number((await kvGet('equipe_ips', {}))[req.ip] || 0) > Date.now() - IP_HORAS * 36e5;
}
