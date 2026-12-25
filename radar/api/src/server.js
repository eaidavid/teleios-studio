// Servidor do Teleios Radar: API, MCP, painel e páginas-prévia públicas.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fstatic from '@fastify/static';
import { leadRow, migrate, q, registrarErro } from './db.js';
import { ensureAdmin, guard, registerAuth } from './auth.js';
import { registerRoutes } from './routes.js';
import { registerMcp } from './mcp.js';
import { resume as resumeWhatsapp } from './whatsapp.js';
import { resumeHunts } from './cacador.js';
import { logActivity } from './routes.js';
import { fotosDoPresente, renderPresente } from './templates/presente.js';
import { ehEquipe } from './equipe.js';
import { registerComercial } from './comercial.js';
import { registerComprovantes } from './comprovantes.js';
import { startAgenda, stopAgenda } from './agenda.js';
import { manutencao } from './manutencao.js';
import { lembrarLigacao } from './retornos.js';
import { safeFetch } from './intelligence/network.js';
import { registerIntelligenceRoutes } from './intelligence/routes.js';
import { startWorker, stopWorker, retention } from './intelligence/service.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = process.env.WEB_DIST || path.resolve(here, '../../web/dist');

// O token do conector e os links privados não podem aparecer nos registros
const semSegredo = (u = '') => u.replace(/^\/(mcp|contrato|proposta|pagar)\/[^/?]+/, '/$1/***');
const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info', serializers: { req: (r) => ({ method: r.method, url: semSegredo(r.url), ip: r.ip }) } }, bodyLimit: 4 * 1024 * 1024, trustProxy: true });
await app.register(cookie);
app.setErrorHandler((err, req, reply) => {
  const codigo = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
  if (codigo === 500) { req.log.error({ err }); registrarErro(`${req.method} ${semSegredo(req.url).split('?')[0]}`, err); }
  reply.code(codigo).send({ error: codigo === 500 ? 'Erro no servidor. Ficou registrado em Configurações.' : err.message });
});
guard(app);
registerAuth(app);
registerRoutes(app);
registerComercial(app);
registerComprovantes(app);
registerIntelligenceRoutes(app);
registerMcp(app);

/* Página-prévia pública: HTML próprio (escrito pelo Claude) ou o construtor */
app.get('/p/:slug', async (req, reply) => {
  const { rows } = await q('select html from sites where slug = $1', [req.params.slug]);
  if (!rows[0]) return reply.code(404).type('text/html').send('<h1 style="font-family:sans-serif">Prévia não encontrada</h1>');
  reply.header('x-robots-tag', 'noindex');
  // Páginas escritas pelo Claude: liberadas só as animações do kit (scripts do próprio Radar), fontes do Google e imagens
  if (rows[0].html) {
    return reply.type('text/html').header('content-security-policy', [
      "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:", 'img-src * data: blob:', "connect-src 'self'", "frame-ancestors 'self'",
    ].join('; ')).send(rows[0].html);
  }
  return reply.type('text/html').send(await readFile(path.join(DIST, 'previa.html'), 'utf8'));
});

/* Presente da prospecção: página pública por lead + contador de aberturas.
   Não conta quem está logado no Radar, o IP da equipe, robôs e prévias de link. */
const BOT_UA = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|googlebot|bingbot|bot\b|crawler|spider|preview|uptime|kuma|headless|lighthouse/i;
const EVENTOS = new Set(['abriu', 'copiou-bio', 'baixou', 'chegou-fim', 'cta']);
async function registrarEvento(slug, tipo, req) {
  const ua = String(req.headers['user-agent'] || '');
  if (!EVENTOS.has(tipo) || !/mozilla/i.test(ua) || BOT_UA.test(ua)) return;
  if (await ehEquipe(req)) { if (tipo === 'abriu') await q('update presentes set visitas_equipe = visitas_equipe + 1 where slug = $1', [slug]); return; }
  // recarregar a página em menos de 10 minutos é a mesma visita; os outros eventos contam uma vez por dia
  const janela = tipo === 'abriu' ? 10 * 6e4 : 864e5, ev = { tipo, em: Date.now(), cel: /mobile|android|iphone/i.test(ua) };
  const { rows } = await q("update presentes set eventos = (eventos || $2::jsonb), updated_at = now() where slug = $1 and jsonb_array_length(eventos) < 500 and not exists (select 1 from jsonb_array_elements(eventos) e where e->>'tipo' = $3 and (e->>'em')::bigint > $4) returning lead_id, data, eventos", [slug, JSON.stringify([ev]), tipo, Date.now() - janela]);
  if (!rows[0]) return;
  const { lead_id: lead, eventos } = rows[0], marca = rows[0].data.marca;
  if (tipo === 'abriu') {
    await q("update leads set stage = case when stage in ('found','gift','sent','accepted') then 'opened' else stage end, updated_at = now() where id = $1", [lead]);
    const vezes = eventos.filter((e) => e.tipo === 'abriu').length;
    const { rows: [l] } = await q('select stage from leads where id = $1', [lead]);
    if (vezes >= 2 && l && !['prop', 'won', 'lost'].includes(l.stage)) await lembrarLigacao(lead, `Abriu o presente ${vezes} vezes`);
  }
  if (tipo === 'cta') await lembrarLigacao(lead, 'Clicou em “Quero ajuda” no presente');
  const nomes = { abriu: 'abriu o presente', 'copiou-bio': 'copiou a bio do presente', baixou: 'baixou as artes do presente', 'chegou-fim': 'viu o presente até o fim', cta: 'clicou em "Quero ajuda" no presente' };
  await q('insert into activity(bot, text) values ($1, $2)', ['presente', `${marca} ${nomes[tipo]}`]).catch(() => {});
}
const lerPresente = async (slug) => (await q('select p.data as presente, l.* from presentes p join leads l on l.id = p.lead_id where p.slug = $1', [slug])).rows[0];
app.get('/presente/:slug', async (req, reply) => {
  const row = await lerPresente(req.params.slug);
  if (!row) return reply.code(404).type('text/html').send('<h1 style="font-family:sans-serif">Presente não encontrado</h1>');
  registrarEvento(req.params.slug, 'abriu', req).catch(() => {});
  return reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').header('x-robots-tag', 'noindex').header('content-security-policy', [
    "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
    "img-src 'self' data: blob:", "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com", "base-uri 'none'", "frame-ancestors 'self'",
  ].join('; ')).send(renderPresente(row.presente, { slug: req.params.slug, lead: leadRow(row), equipe: await ehEquipe(req) }));
});
/* Fotos do lead pelo nosso endereço: o ZIP precisa disso e a foto do Google às vezes bloqueia o link direto */
const fotoCache = new Map();
app.get('/presente/:slug/foto/:n', async (req, reply) => {
  const row = await lerPresente(req.params.slug), n = Number(req.params.n);
  const url = row && Number.isInteger(n) ? fotosDoPresente(row.presente, row.data).lista[n] : null;
  if (!url) return reply.code(404).send();
  let foto = fotoCache.get(url);
  if (!foto) {
    try {
      const r = await safeFetch(url, { accept: 'image/webp,image/jpeg,image/png', maxBytes: 8e6 }), tipo = String(r.headers['content-type'] || '').split(';')[0];
      if (r.status !== 200 || !/^image\/(jpeg|png|webp)$/.test(tipo)) return reply.code(404).send();
      foto = { tipo, body: r.body };
    } catch { return reply.code(404).send(); }
    if (fotoCache.size >= 40) fotoCache.delete(fotoCache.keys().next().value);
    fotoCache.set(url, foto);
  }
  return reply.type(foto.tipo).header('cache-control', 'public, max-age=86400').header('x-content-type-options', 'nosniff').send(foto.body);
});
app.post('/presente/:slug/e', async (req, reply) => {
  await registrarEvento(req.params.slug, String(req.query.e || ''), req).catch(() => {});
  return reply.code(204).send();
});

/* Teleios Motion Kit (animações das prévias) */
await app.register(fstatic, { root: path.join(here, 'kit'), prefix: '/kit/', decorateReply: false, maxAge: '1h' });

if (existsSync(DIST)) {
  await app.register(fstatic, { root: DIST, index: ['index.html'] });
} else {
  app.log.warn(`Painel não encontrado em ${DIST}. Rode "npm run build" em radar/web.`);
}

await migrate();
await ensureAdmin();
await resumeWhatsapp();
manutencao(app.log).catch((err) => registrarErro('manutenção vFINAL', err));
resumeHunts((t) => logActivity('cacador', t)).catch(() => {});
startAgenda(app.log);
startWorker(app.log);
retention().catch((err) => app.log.error({ err }, 'radar2 retention'));
const retentionTimer = setInterval(() => retention().catch((err) => app.log.error({ err }, 'radar2 retention')), 86400000);
retentionTimer.unref();
app.addHook('onClose', async () => { clearInterval(retentionTimer); stopAgenda(); await stopWorker(); });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().then(() => process.exit(0), () => process.exit(1)));
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT) || 3000 });
