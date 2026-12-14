// Servidor do Teleios Radar: API, MCP, painel e páginas-prévia públicas.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fstatic from '@fastify/static';
import { migrate, q } from './db.js';
import { ensureAdmin, guard, registerAuth } from './auth.js';
import { registerRoutes } from './routes.js';
import { registerMcp } from './mcp.js';
import { resume as resumeWhatsapp } from './whatsapp.js';
import { resumeHunts } from './cacador.js';
import { logActivity } from './routes.js';
import { renderPresente } from './templates/presente.js';
import { registerIntelligenceRoutes } from './intelligence/routes.js';
import { startWorker, stopWorker, retention } from './intelligence/service.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = process.env.WEB_DIST || path.resolve(here, '../../web/dist');

const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' }, bodyLimit: 4 * 1024 * 1024, trustProxy: true });
await app.register(cookie);
guard(app);
registerAuth(app);
registerRoutes(app);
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

/* Presente da prospecção: página pública por lead + contador de aberturas */
const BOT_UA = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|googlebot|bingbot|bot\b|crawler|spider|preview/i;
const EVENTOS = new Set(['abriu', 'copiou-bio', 'chegou-fim', 'cta']);
async function registrarEvento(slug, tipo, req) {
  const ua = String(req.headers['user-agent'] || '');
  if (!EVENTOS.has(tipo) || BOT_UA.test(ua)) return;
  const ev = { tipo, em: Date.now(), cel: /mobile|android|iphone/i.test(ua) };
  const { rows } = await q("update presentes set eventos = (eventos || $2::jsonb), updated_at = now() where slug = $1 returning lead_id, data", [slug, JSON.stringify([ev])]);
  if (!rows[0]) return;
  if (tipo === 'abriu') {
    await q("update leads set stage = case when stage in ('found','gift','sent','accepted') then 'opened' else stage end, updated_at = now() where id = $1", [rows[0].lead_id]);
  }
  const nomes = { abriu: 'abriu o presente', 'copiou-bio': 'copiou a bio do presente', 'chegou-fim': 'leu o presente até o fim', cta: 'clicou em "Quero ajuda" no presente' };
  await logActivity('presente', `${rows[0].data.marca} ${nomes[tipo]}`).catch(() => {});
}
app.get('/presente/:slug', async (req, reply) => {
  const { rows } = await q('select data from presentes where slug = $1', [req.params.slug]);
  if (!rows[0]) return reply.code(404).type('text/html').send('<h1 style="font-family:sans-serif">Presente não encontrado</h1>');
  registrarEvento(req.params.slug, 'abriu', req).catch(() => {});
  const html = renderPresente({ ...rows[0].data, eventos: `/presente/${req.params.slug}/e` });
  return reply.type('text/html').header('x-robots-tag', 'noindex').header('content-security-policy', [
    "default-src 'self'", "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:", 'img-src * data: blob:', "connect-src 'self'", "frame-ancestors 'self'",
  ].join('; ')).send(html);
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
resumeHunts((t) => logActivity('cacador', t)).catch(() => {});
startWorker(app.log);
retention().catch((err) => app.log.error({ err }, 'radar2 retention'));
const retentionTimer = setInterval(() => retention().catch((err) => app.log.error({ err }, 'radar2 retention')), 86400000);
retentionTimer.unref();
app.addHook('onClose', async () => { clearInterval(retentionTimer); await stopWorker(); });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().then(() => process.exit(0), () => process.exit(1)));
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT) || 3000 });
