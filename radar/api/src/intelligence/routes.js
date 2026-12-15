import { z } from 'zod';
import { createHash } from 'node:crypto';
import { q, kvGet, kvSet } from '../db.js';
import { renderDiagnosis, diagnosisEventsScript, visitId, eventToken, verifyEvent } from './diagnosis.js';
import { createScan, listCollectors, getJob, listJobs, controlJob, queueLead, getRadarLead, getDiagnosis, listDiagnoses, updateDiagnosis, interactionSummary, leadHistory, territory, scoreConfigSchema, setMonitoring } from './service.js';
import { ibgeMunicipalities } from './geo.js';

const idSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const querySchema = z.object({ leadId: idSchema.optional(), campaignId: idSchema.optional(), before: idSchema.optional(), limit: z.coerce.number().int().min(1).max(100).default(30) });
const eventSchema = z.object({ token: z.string().max(1500), kind: z.enum(['view', 'section', 'engaged', 'read-end', 'whatsapp', 'presente', 'previa']), section: z.enum(['', 'presenca', 'avaliacoes', 'site', 'comparacao', 'plano', 'contato']).default('') }).strict();
const slugSchema = z.string().regex(/^[a-f0-9]{48}$/);
const counters = new Map();
function rate(req, bucket, max, window = 60000) {
  const key = createHash('sha256').update(`${req.ip}:${bucket}`).digest('hex'), now = Date.now();
  if (counters.size > 4000) for (const [k, v] of counters) if (v.end <= now) counters.delete(k);
  if (counters.size > 4000) return false;
  const entry = counters.get(key); if (!entry || entry.end <= now) { counters.set(key, { end: now + window, count: 1 }); return true; }
  entry.count++; return entry.count <= max;
}
function wrap(fn) { return async (req, reply) => { try { return await fn(req, reply); } catch (error) { req.log?.warn({ error: error.message }, 'radar2 request'); return reply.code(error instanceof z.ZodError ? 400 : /não encontrado|não encontrada/.test(error.message) ? 404 : 409).send({ error: error instanceof z.ZodError ? error.issues.map((i) => i.message).join('; ') : error.message }); } }; }
export function registerIntelligenceRoutes(app) {
  const id = (req) => idSchema.parse(req.params.id);
  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/api/intelligence') || ['GET', 'HEAD'].includes(req.method)) return;
    if (!rate(req, 'admin-write', 120)) return reply.code(429).send({ error: 'Limite de operações atingido.' });
    const origin = req.headers.origin, allowed = process.env.PUBLIC_URL;
    if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && allowed && new URL(origin).origin !== new URL(allowed).origin)) return reply.code(403).send({ error: 'Origem não permitida.' });
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return reply.code(415).send({ error: 'Envie JSON.' });
  });
  app.get('/api/intelligence/collectors', wrap(() => listCollectors()));
  app.get('/api/intelligence/municipalities', wrap(async (req) => {
    const uf = z.enum(['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']).parse(String(req.query?.uf || '').toUpperCase());
    const key = `ibge-municipalities:${uf}`, cached = await kvGet(key, null);
    if (cached?.at > Date.now() - 30 * 86400000) return cached.value;
    const value = await ibgeMunicipalities(uf); await kvSet(key, { at: Date.now(), value }); return value;
  }));
  app.get('/api/intelligence/jobs', wrap((req) => listJobs(querySchema.parse(req.query))));
  app.get('/api/intelligence/jobs/:id', wrap((req) => getJob(id(req))));
  app.post('/api/intelligence/scans', wrap((req) => createScan(req.body, req.headers['idempotency-key'] ? z.string().max(100).regex(/^[a-zA-Z0-9_-]+$/).parse(req.headers['idempotency-key']) : undefined)));
  app.post('/api/intelligence/jobs/:id/control', wrap((req) => controlJob(id(req), z.enum(['pause', 'resume', 'cancel', 'retry']).parse(req.body?.action))));
  app.post('/api/intelligence/leads/:id/enrich', wrap((req) => queueLead(id(req), z.object({ force: z.boolean().default(false) }).parse(req.body || {}))));
  app.put('/api/intelligence/leads/:id/monitoring', wrap((req) => setMonitoring(id(req), req.body)));
  app.get('/api/intelligence/leads/:id', wrap(async (req) => (await getRadarLead(id(req))).intelligence || { version: 2, status: 'not_analyzed' }));
  app.get('/api/intelligence/leads/:id/history', wrap((req) => { const query = querySchema.parse(req.query); return leadHistory(id(req), query.limit, query.before); }));
  app.post('/api/intelligence/leads/:id/diagnosis', wrap((req) => queueLead(id(req), { diagnosis: true, force: req.body?.force === true, key: req.headers['idempotency-key'] ? z.string().max(100).regex(/^[a-zA-Z0-9_-]+$/).parse(req.headers['idempotency-key']) : undefined })));
  app.get('/api/intelligence/diagnoses', wrap((req) => listDiagnoses(querySchema.parse(req.query))));
  app.get('/api/intelligence/diagnoses/:id', wrap((req) => getDiagnosis(id(req), req.query.version ? idSchema.parse(req.query.version) : undefined)));
  app.patch('/api/intelligence/diagnoses/:id', wrap((req) => updateDiagnosis(id(req), z.object({ publish: z.boolean().optional(), regenerate: z.boolean().optional(), expiresAt: z.string().datetime().nullable().optional() }).strict().parse(req.body))));
  app.get('/api/intelligence/diagnoses/:id/events', wrap((req) => interactionSummary(id(req))));
  app.get('/api/intelligence/diagnoses/:id/versions', wrap(async (req) => (await q('select version,at from diagnostico_versions where diagnosis_id=$1 order by version desc limit 100', [id(req)])).rows));
  app.get('/api/intelligence/diagnoses/:id/preview', wrap(async (req, reply) => {
    const d = await getDiagnosis(id(req), req.query.version ? idSchema.parse(req.query.version) : undefined);
    return reply.type('text/html').header('cache-control', 'no-store').header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'self'").header('x-robots-tag', 'noindex,nofollow').send(renderDiagnosis(d.data, { preview: true }));
  }));
  app.get('/api/intelligence/territory', wrap(() => territory()));
  app.get('/api/intelligence/score-config', wrap(() => kvGet('radar2:scoreConfig', {})));
  app.get('/api/intelligence/interest-config', wrap(() => kvGet('radar2:interestWeights', { view: 2, engaged: 3, 'read-end': 3, whatsapp: 10, presente: 4, previa: 4 })));
  app.put('/api/intelligence/interest-config', wrap(async (req) => { const config = z.object({ view: z.number().min(0).max(30), engaged: z.number().min(0).max(30), 'read-end': z.number().min(0).max(30), whatsapp: z.number().min(0).max(30), presente: z.number().min(0).max(30), previa: z.number().min(0).max(30) }).strict().parse(req.body); await kvSet('radar2:interestWeights', config); return config; }));
  app.put('/api/intelligence/score-config', wrap(async (req) => { const config = scoreConfigSchema.parse(req.body); const current = await kvGet('radar2:scoreConfig', { version: 0 }); if (config.version <= current.version) throw Error('Use uma versão maior que a configuração atual.'); await kvSet('radar2:scoreConfig', config); return config; }));
  app.get('/api/intelligence/metrics', wrap(async () => ({ jobs: (await q('select kind,state,count(*)::int total from radar_jobs group by kind,state')).rows, coverage: (await q("select count(*)::int total,count(*) filter(where data->'intelligence'->'score' is not null)::int scored,count(*) filter(where data->'intelligence'->'audit'->>'status'='done')::int audited from leads")).rows[0], limitation: 'Contagens reais desta instalação; não há benchmark de superioridade sem comparação controlada.' })));
  app.get('/api/intelligence/events', wrap(async (req, reply) => {
    if (!rate(req, 'sse', 8)) return reply.code(429).send({ error: 'Limite de conexões.' });
    reply.hijack(); reply.raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache,no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    let closed = false, reading = false;
    const query = querySchema.parse(req.query);
    const send = async () => { if (closed || reading) return; reading = true; try { const jobs = await listJobs({ limit: 25, campaignId: query.campaignId }); if (!closed) reply.raw.write(`event: progress\ndata: ${JSON.stringify(jobs)}\n\n`); } catch { if (!closed) reply.raw.write('event: retry\ndata: {}\n\n'); } finally { reading = false; } };
    const timer = setInterval(send, 4000); timer.unref(); reply.raw.on('close', () => { closed = true; clearInterval(timer); }); await send();
  }));
  app.get('/diagnostico-assets/events.js', async (_req, reply) => reply.type('application/javascript').header('cache-control', 'public,max-age=3600').send(diagnosisEventsScript));
  app.get('/diagnostico/:slug', wrap(async (req, reply) => {
    if (!slugSchema.safeParse(req.params.slug).success) return reply.code(404).send('Diagnóstico indisponível.');
    if (!rate(req, `page:${req.params.slug}`, 30, 3600000)) return reply.code(429).send('Tente novamente mais tarde.');
    const { rows } = await q('select d.*,v.data from diagnosticos d join diagnostico_versions v on v.diagnosis_id=d.id and v.version=d.version where slug=$1 and published=true and (expires_at is null or expires_at>now())', [req.params.slug]);
    if (!rows[0]) return reply.code(404).send('Diagnóstico indisponível.'); const d = rows[0];
    const cookie = req.cookies?.radar_dv, visit = /^[a-f0-9]{32}$/.test(cookie || '') ? cookie : visitId();
    reply.setCookie('radar_dv', visit, { path: '/diagnostico', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400 });
    const gifts = (await q('select slug from presentes where lead_id=$1', [d.lead_id])).rows;
    const sites = (await q('select slug from sites where lead_id=$1', [d.lead_id])).rows;
    const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
    return reply.type('text/html').header('cache-control', 'no-store').header('referrer-policy', 'no-referrer').header('x-robots-tag', 'noindex,nofollow,noarchive').header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
      .send(renderDiagnosis(d.data, { slug: d.slug, token: eventToken(d.slug, d.version, visit), gift: gifts[0] && base ? `${base}/presente/${gifts[0].slug}` : '', site: sites[0] && base ? `${base}/p/${sites[0].slug}` : '' }));
  }));
  app.post('/diagnostico/:slug/eventos', wrap(async (req, reply) => {
    if (!rate(req, 'public-events', 80) || /bot\b|crawler|spider|preview|facebookexternalhit|whatsapp|telegrambot|slackbot/i.test(String(req.headers['user-agent'] || ''))) return reply.code(204).send();
    if (!slugSchema.safeParse(req.params.slug).success) return reply.code(404).send();
    const allowed = process.env.PUBLIC_URL, origin = req.headers.origin;
    if (!allowed || !origin || origin !== new URL(allowed).origin || req.headers['sec-fetch-site'] === 'cross-site') return reply.code(403).send();
    const input = eventSchema.parse(req.body);
    const { rows } = await q('select * from diagnosticos where slug=$1 and published=true and (expires_at is null or expires_at>now())', [req.params.slug]); const d = rows[0];
    const payload = d && verifyEvent(input.token, d.slug, d.version); if (!payload || payload.visit !== req.cookies?.radar_dv) return reply.code(403).send();
    await q('insert into diagnostico_events(diagnosis_id,version,kind,section,visit) values($1,$2,$3,$4,$5) on conflict do nothing', [d.id, d.version, input.kind, input.section, payload.visit]);
    return reply.code(204).send();
  }));
}
