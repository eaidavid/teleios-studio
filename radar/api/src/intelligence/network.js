import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export const UA = 'TeleiosRadar/2.0 (+https://agenciateleios.com.br)';
export function publicIp(address) {
  try { const ip = ipaddr.process(address); return ip.range() === 'unicast'; } catch { return false; }
}
export async function resolvePublic(value, resolver = lookup) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) throw Error('URL externa não permitida.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') && !host.includes(':')) throw Error('Host externo inválido.');
  const addresses = ipaddr.isValid(host) ? [{ address: host, family: ipaddr.parse(host).kind() === 'ipv4' ? 4 : 6 }] : await resolver(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((a) => !publicIp(a.address))) throw Error('Acesso à rede interna ou endereço reservado bloqueado.');
  return { url, address: addresses.find((a) => a.family === 4) || addresses[0] };
}
export async function safeFetch(value, { timeout = 12000, maxBytes = 1000000, redirects = 3, signal, resolver, accept = 'text/html,application/xhtml+xml,text/plain,application/json' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(Error('Tempo de leitura excedido.')), timeout);
  const abort = () => controller.abort(signal.reason); signal?.addEventListener('abort', abort, { once: true });
  try {
    if (signal?.aborted) throw signal.reason || Error('Cancelado.');
    let current = value; const chain = [];
    for (let i = 0; i <= redirects; i++) {
      const { url, address } = await Promise.race([resolvePublic(current, resolver), new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true }))]);
      const response = await new Promise((resolve, reject) => {
        const request = (url.protocol === 'https:' ? https : http).request(url, {
          agent: false, signal: controller.signal, method: 'GET',
          lookup: (_host, options, cb) => options.all ? cb(null, [address]) : cb(null, address.address, address.family),
          headers: { 'user-agent': UA, accept, 'accept-encoding': 'identity', 'accept-language': 'pt-BR,pt;q=0.9' },
        }, (res) => {
          const chunks = []; let size = 0;
          res.on('data', (chunk) => { size += chunk.length; if (size > maxBytes) res.destroy(Error('Resposta excede o limite de leitura.')); else chunks.push(chunk); });
          res.on('error', reject); res.on('aborted', () => reject(Error('Resposta interrompida.')));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), url: url.href }));
        });
        request.on('error', reject); request.end();
      });
      if (![301, 302, 303, 307, 308].includes(response.status) || !response.headers.location) return { ...response, text: response.body.toString('utf8'), redirects: chain };
      if (i === redirects) throw Error('Excesso de redirecionamentos.');
      chain.push(response.url); current = new URL(response.headers.location, response.url).href;
    }
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}
export function robotsAllows(text, path = '/') {
  const groups = []; let group = { agents: [], rules: [] };
  for (const line of String(text).split(/\r?\n/)) {
    const clean = line.replace(/#.*/, '').trim(), split = clean.indexOf(':'); if (split < 0) continue;
    const key = clean.slice(0, split).trim().toLowerCase(), value = clean.slice(split + 1).trim();
    if (key === 'user-agent') { if (group.rules.length) { groups.push(group); group = { agents: [], rules: [] }; } group.agents.push(value.toLowerCase()); continue; }
    if (['allow', 'disallow'].includes(key) && value && group.agents.length) group.rules.push({ key, value });
  }
  groups.push(group); const specific = groups.filter((g) => g.agents.some((a) => /teleiosradar/.test(a)));
  const selected = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  let best = { length: -1, allow: true };
  for (const { key, value } of selected.flatMap((g) => g.rules)) {
    const end = value.endsWith('$'), raw = end ? value.slice(0, -1) : value;
    const pattern = raw.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    if (new RegExp(`^${pattern}${end ? '$' : ''}`).test(path) && (value.length > best.length || (value.length === best.length && key === 'allow'))) best = { length: value.length, allow: key === 'allow' };
  }
  return best.allow;
}
