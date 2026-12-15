import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool, q, leadRow, kvGet, kvSet } from '../db.js';
import { buildIntelligence, publicDiagnosis, evidence, mergeEvidence, sameEstablishment, distanceKm, fold, phoneKey, domain } from '../../../web/src/data/intelligence.js';
import { auditWebsite } from './audit.js';
import { gridZones, neighborhoods } from './geo.js';
import { PROVIDERS, collectorHealth, startCollector, pollCollector, collectOsm, normalizeRow, cancelCollector } from './collectors.js';
import { safeFetch } from './network.js';
import { publicUrl } from './diagnosis.js';

export const scanSchema = z.object({
  city: z.string().trim().min(2).max(150), uf: z.string().regex(/^[A-Z]{2}$/).optional(), ibgeCode: z.number().int().positive().optional(), category: z.string().trim().min(2).max(100), neighborhood: z.string().trim().max(100).default(''),
  keywords: z.array(z.string().trim().min(2).max(150)).min(1).max(10), providers: z.array(z.enum(PROVIDERS)).min(1).max(3).default(['google']),
  lat: z.number().min(-85).max(85).optional(), lng: z.number().min(-180).max(180).optional(), radiusKm: z.number().min(.5).max(100).default(10),
  density: z.number().int().min(1).max(9).default(1), maxQueries: z.number().int().min(1).max(100).default(25), depth: z.number().int().min(1).max(15).default(5),
  territorial: z.enum(['general', 'grid', 'neighborhoods']).default('general'), campaignId: z.number().int().positive().optional(),
  minRating: z.number().min(0).max(5).default(0), minReviews: z.number().int().min(0).max(100000).default(0),
}).strict().superRefine((v, ctx) => {
  if ((v.lat == null) !== (v.lng == null)) ctx.addIssue({ code: 'custom', message: 'Informe latitude e longitude juntas.' });
  if (new Set(v.providers).size !== v.providers.length) ctx.addIssue({ code: 'custom', message: 'Coletores repetidos.' });
  if (v.providers.length * v.keywords.length > v.maxQueries) ctx.addIssue({ code: 'custom', message: 'O limite de pesquisas deve comportar os coletores e palavras-chave.' });
});
export const scoreConfigSchema = z.object({ version: z.number().int().positive(), weights: z.object({ need: z.number().positive().max(1), fit: z.number().positive().max(1), capacity: z.number().positive().max(1), contact: z.number().positive().max(1) }).refine((v) => Math.abs(Object.values(v).reduce((s, n) => s + n, 0) - 1) < .001, 'Os pesos devem somar 1.'), thresholds: z.tuple([z.number().min(1).max(100), z.number().min(1).max(99), z.number().min(0).max(98)]).refine(([a, b, c]) => a > b && b > c, 'Faixas devem ser decrescentes.') }).strict();
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const rowJob = (r) => ({ ...r, id: Number(r.id), lead_id: r.lead_id, payload: r.payload, createdAt: new Date(r.created_at).getTime(), updatedAt: new Date(r.updated_at).getTime() });
export async function getJob(id) { const { rows } = await q('select * from radar_jobs where id=$1', [id]); return rows[0] ? rowJob(rows[0]) : null; }
export async function getRadarLead(id) { const { rows } = await q('select * from leads where id=$1', [id]); if (!rows[0]) throw Error('Lead não encontrado.'); return { ...leadRow(rows[0]), placeKey: rows[0].place_key }; }
export async function enqueueJob(kind, { leadId = null, campaignId = null, payload = {}, uniqueKey }) {
  const { rows } = await q(`insert into radar_jobs(kind,lead_id,campaign_id,payload,unique_key) values($1,$2,$3,$4,$5)
    on conflict(unique_key) do update set unique_key=excluded.unique_key returning *`, [kind, leadId, campaignId, payload, uniqueKey]); return rowJob(rows[0]);
}
export async function createScan(input, key) {
  const config = scanSchema.parse(input);
  const uniqueKey = `scan:${key || randomBytes(16).toString('hex')}`, db = await pool.connect();
  try {
    await db.query('begin'); await db.query('select pg_advisory_xact_lock(hashtext($1))', [uniqueKey]);
    const existing = (await db.query('select * from radar_jobs where unique_key=$1', [uniqueKey])).rows[0];
    if (existing) { await db.query('commit'); return rowJob(existing); }
    let campaignId = config.campaignId;
    if (campaignId) { if (!(await db.query('select 1 from campaigns where id=$1', [campaignId])).rows[0]) throw Error('Campanha não encontrada.'); }
    else campaignId = (await db.query('insert into campaigns(data) values($1) returning id', [{ name: `${config.category} · ${config.city}`, city: config.city, category: config.category, query: config.keywords[0], radiusKm: config.radiusKm, status: 'running', radar2: true }])).rows[0].id;
    const { rows } = await db.query('insert into radar_jobs(kind,campaign_id,payload,unique_key) values(\'scan\',$1,$2,$3) returning *', [campaignId, config, uniqueKey]);
    await db.query('commit'); return rowJob(rows[0]);
  } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); }
}
export async function queueLead(id, { force = false, diagnosis = false, key } = {}) {
  await getRadarLead(id);
  return enqueueJob(diagnosis ? 'diagnosis' : 'enrich', { leadId: id, payload: { force }, uniqueKey: `${diagnosis ? 'diagnosis' : 'enrich'}:${id}:${key || (force ? randomBytes(8).toString('hex') : Math.floor(Date.now() / 86400000))}` });
}
export async function listJobs({ campaignId, limit = 30, before } = {}) {
  const { rows } = await q('select * from radar_jobs where ($1::int is null or campaign_id=$1) and ($2::bigint is null or id<$2) order by id desc limit $3', [campaignId || null, before || null, Math.min(100, limit)]); return rows.map(rowJob);
}
export async function controlJob(id, action) {
  const job = await getJob(id); if (!job) throw Error('Trabalho não encontrado.');
  const state = { pause: 'paused', resume: 'queued', cancel: 'cancelled', retry: 'queued' }[action]; if (!state) throw Error('Ação inválida.');
  if (['done', 'cancelled'].includes(job.state)) throw Error('Trabalho encerrado; crie uma nova execução.');
  if (action === 'retry' && !['error', 'partial'].includes(job.state)) throw Error('Só é possível repetir trabalhos com falha ou parciais.');
  let checkpoint = job.checkpoint;
  if (['pause', 'cancel'].includes(action) && checkpoint.upstream) {
    await cancelCollector(checkpoint.provider, checkpoint.upstream); checkpoint = { ...checkpoint, upstream: null, remoteCancelled: true };
  }
  if (action === 'retry') checkpoint = { ...checkpoint, index: 0, providerIndex: 0, upstream: null, errors: [], done: (checkpoint.done || []).filter((d) => !d.error), retriedAt: Date.now() };
  await q('update radar_jobs set state=$2,checkpoint=$3,attempts=0,error=null,lease_until=null,next_at=now(),updated_at=now() where id=$1', [id, state, checkpoint]); return getJob(id);
}
async function geoFor(config) {
  if (config.lat != null) return { lat: config.lat, lng: config.lng, radiusKm: config.radiusKm };
  const key = `geo2:${fold(config.city)}:${config.uf || ''}`, cached = await kvGet(key, null); if (cached?.at > Date.now() - 30 * 86400000) return { ...cached.value, radiusKm: config.radiusKm };
  const r = await safeFetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent([config.city, config.uf, 'Brasil'].filter(Boolean).join(', '))}`, { timeout: 10000, maxBytes: 64000 });
  if (r.status !== 200) throw Error(`Geocodificação: HTTP ${r.status}`); const hit = JSON.parse(r.text)[0]; if (!hit) throw Error('Cidade não localizada. Informe coordenadas para delimitar a pesquisa.');
  const value = { lat: Number(hit.lat), lng: Number(hit.lon) }; await kvSet(key, { at: Date.now(), value }); return { ...value, radiusKm: config.radiusKm };
}
async function prepareScan(job) {
  const config = job.payload, center = await geoFor(config), count = Math.max(1, Math.floor(config.maxQueries / (config.providers.length * config.keywords.length))); let zones, warning = '';
  if (config.territorial === 'neighborhoods') {
    const key = `neighborhoods2:${fold(config.city)}:${center.lat.toFixed(2)}:${center.lng.toFixed(2)}:${config.radiusKm}`, cached = await kvGet(key, null);
    try { zones = cached?.at > Date.now() - 30 * 86400000 ? cached.zones : await neighborhoods(config.city, center); if (zones.length && !cached) await kvSet(key, { at: Date.now(), zones }); }
    catch (error) { warning = error.message; }
    if (!zones?.length) { warning = `${warning} Bairros não disponíveis; usando grade de zonas, sem presumir limites administrativos.`.trim(); zones = gridZones({ ...center, density: config.density > 1 ? config.density : 3, maxQueries: count }); }
  } else zones = config.territorial === 'grid' ? gridZones({ ...center, density: config.density, maxQueries: count }) : [{ id: 'general', name: config.neighborhood || config.city, ...center, method: 'general' }];
  return { center, zones: zones.slice(0, count), index: 0, providerIndex: 0, queries: 0, raw: 0, added: 0, duplicates: 0, rejected: 0, pendingReview: 0, errors: [], done: [], warning, startedAt: Date.now() };
}
function acceptResult(data, config, center) {
  const distance = distanceKm(center, data); if (distance != null && distance > config.radiusKm) return false;
  if (data.rating !== null && data.rating < config.minRating) return false;
  if (data.reviews !== null && data.reviews < config.minReviews) return false;
  if (config.neighborhood && data.neighborhood && !fold(data.neighborhood).includes(fold(config.neighborhood))) return false;
  if (config.category === 'Energia solar' && !/solar|fotovoltaic/.test(fold(`${data.name} ${data.googleCategory} ${data.about}`))) data.segmentReview = true;
  if (distance == null) data.locationReview = true;
  return true;
}
async function ingest(item, campaignId) {
  const db = await pool.connect();
  try {
    await db.query('begin'); await db.query('select pg_advisory_xact_lock(728192)');
    const { rows } = await db.query(`select * from leads where place_key=$1 or data->'identity'->>'phone'=$2 or regexp_replace(data->>'phone','[^0-9]','','g')=any($3) limit 100`, [item.placeKey, item.data.identity.phone || 'none', [phoneKey(item.data.phone), phoneKey(item.data.phone).replace(/^55/, '')].filter((p) => p.length >= 10)]);
    const existing = rows.find((r) => sameEstablishment({ ...leadRow(r), placeKey: r.place_key }, { ...item.data, placeKey: item.placeKey }));
    if (existing) {
      const old = existing.data.intelligence || {}, merged = mergeEvidence(old.fields, item.data.intelligence.fields);
      const intelligence = { ...old, fields: merged.fields, conflicts: [...(old.conflicts || []), ...merged.conflicts].slice(-50), sources: [...(old.sources || []), ...item.data.intelligence.sources].slice(-30) };
      await db.query(`update leads set data=jsonb_set(data,'{intelligence}',$2), updated_at=now() where id=$1`, [existing.id, intelligence]);
      await db.query('commit'); return { id: existing.id, added: false };
    }
    const { rows: inserted } = await db.query(`insert into leads(stage,campaign_id,place_key,data) values('found',$1,$2,$3) on conflict(place_key) do nothing returning id`, [campaignId, item.placeKey, item.data]);
    await db.query('commit'); return { id: inserted[0]?.id, added: !!inserted[0] };
  } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); }
}
async function scanStep(job, signal) {
  const config = job.payload, cp = job.checkpoint.zones ? structuredClone(job.checkpoint) : await prepareScan(job);
  const zone = cp.zones[cp.index], provider = config.providers[cp.providerIndex];
  if (!zone) return { checkpoint: cp, done: true, state: cp.errors.length ? cp.done.some((d) => !d.error) ? 'partial' : 'error' : 'done' };
  if (cp.done.some((d) => d.zone === zone.id && d.provider === provider && !d.error)) { cp.providerIndex++; if (cp.providerIndex >= config.providers.length) { cp.providerIndex = 0; cp.index++; } return { checkpoint: cp, delay: 0 }; }
  if (provider !== 'osm' && (await q("select 1 from campaigns where data->'huntJob' is not null and data->>'huntJob'<>'null' limit 1")).rows.length) return { checkpoint: cp, delay: 10 };
  cp.provider = provider; let rows = [], finished = false;
  try {
    if (provider === 'osm') { rows = await collectOsm(config, zone, signal); finished = true; }
    else if (!cp.upstream) {
      cp.upstream = await startCollector(provider, config, zone, signal); cp.remoteStartedAt = Date.now(); cp.seen = [];
      return { checkpoint: cp, delay: 5 };
    } else {
      const status = await pollCollector(provider, cp.upstream, signal); rows = status.rows; finished = status.done;
      if (status.error) cp.remoteError = status.error;
      if (['failed', 'error', 'cancelled'].includes(status.state)) { cp.remoteError = status.error || status.state; cp.errors.push({ provider, zone: zone.id, error: cp.remoteError }); finished = true; }
      if (Date.now() - cp.remoteStartedAt > 360000) { await cancelCollector(provider, cp.upstream).catch(() => {}); cp.errors.push({ provider, zone: zone.id, error: 'Orçamento de 6 minutos por trabalho excedido.' }); finished = true; }
    }
    const seen = new Set(cp.seen || []);
    for (const raw of rows) {
      if (signal.aborted) throw signal.reason;
      const item = normalizeRow(raw, provider, config, zone); if (!item || seen.has(item.placeKey)) continue; seen.add(item.placeKey); cp.raw++;
      if (!acceptResult(item.data, config, cp.center)) { cp.rejected++; continue; }
      const result = await ingest(item, job.campaign_id); result.added ? cp.added++ : cp.duplicates++; if (item.data.segmentReview || item.data.locationReview) cp.pendingReview++;
      if (result.id) await queueLead(result.id);
    }
    cp.seen = [...seen].slice(-2000);
    if (finished) {
      if (cp.remoteError && !cp.errors.some((e) => e.zone === zone.id && e.provider === provider)) cp.errors.push({ provider, zone: zone.id, error: cp.remoteError });
      cp.done.push({ zone: zone.id, provider, rows: seen.size, error: cp.remoteError || null, at: Date.now() }); cp.queries += config.keywords.length;
      cp.upstream = null; cp.seen = []; cp.remoteError = null; cp.providerIndex++;
      if (cp.providerIndex >= config.providers.length) { cp.providerIndex = 0; cp.index++; }
    }
  } catch (error) {
    cp.errors.push({ provider, zone: zone.id, error: String(error.message).slice(0, 500) });
    cp.done.push({ provider, zone: zone.id, error: String(error.message).slice(0, 500), at: Date.now() });
    cp.upstream = null; cp.seen = []; cp.providerIndex++; if (cp.providerIndex >= config.providers.length) { cp.providerIndex = 0; cp.index++; }
  }
  return { checkpoint: cp, delay: 5 };
}
export async function enrichLead(id, { force = false, signal } = {}) {
  const lead = await getRadarLead(id), previous = lead.intelligence || {};
  const audit = !force && previous.audit?.checkedAt > Date.now() - 7 * 86400000 && previous.audit.status === 'done' ? previous.audit : await auditWebsite(lead, { signal });
  const mapped = previous.fields || {}, inferred = {};
  // Dados antigos continuam visíveis, mas só entram como inferidos até serem recoletados.
  for (const key of ['phone', 'rating', 'reviews', 'category']) if (!mapped[key] && lead[key] != null && lead[key] !== '') inferred[key] = evidence(lead[key], { status: 'inferred', source: lead.source || 'legacy', sourceUrl: lead.mapsUrl || '', confidence: .5 });
  const merged = mergeEvidence(mapped, { ...inferred, ...(audit.fields || {}) });
  const { rows: peers } = await q("select * from leads where data->>'category'=$1 and data->>'city'=$2 and id<>$3 order by updated_at desc limit 30", [lead.category || '', lead.city || '', id]);
  const intelligence = buildIntelligence(lead, { ...previous, audit, fields: merged.fields, conflicts: [...(previous.conflicts || []), ...merged.conflicts].slice(-50) }, peers.map(leadRow), await kvGet('radar2:scoreConfig', {}));
  const fingerprint = digest({ fields: Object.fromEntries(Object.entries(intelligence.fields).map(([key, value]) => [key, { value: value.value, status: value.status }])), checks: audit.checks, score: intelligence.score.overall });
  const db = await pool.connect();
  try { await db.query('begin'); await db.query("update leads set data=jsonb_set(data,'{intelligence}',$2),updated_at=now() where id=$1", [id, intelligence]);
    await db.query('insert into lead_snapshots(lead_id,fingerprint,data) select $1,$2,$3 where coalesce((select fingerprint from lead_snapshots where lead_id=$1 order by id desc limit 1),\'\')<>$2', [id, fingerprint, { fields: intelligence.fields, score: intelligence.score, audit: { status: audit.status, checks: audit.checks }, reviews: intelligence.reviews }]); await db.query('commit');
  } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); }
  return { ...lead, intelligence };
}
export async function generateDiagnosis(id) {
  const lead = await getRadarLead(id); if (!lead.intelligence?.score) throw Error('Execute o enriquecimento antes de gerar o diagnóstico.');
  const data = publicDiagnosis(lead, lead.intelligence), slug = randomBytes(24).toString('hex'), db = await pool.connect();
  try { await db.query('begin'); const { rows } = await db.query('insert into diagnosticos(lead_id,slug) values($1,$2) returning *', [id, slug]);
    await db.query('insert into diagnostico_versions(diagnosis_id,version,data) values($1,1,$2)', [rows[0].id, data]); await db.query('commit'); return { id: Number(rows[0].id), version: 1, slug, published: false, url: publicUrl(slug) };
  } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); }
}
export async function updateDiagnosis(id, { publish, expiresAt, regenerate = false } = {}) {
  const db = await pool.connect();
  try { await db.query('begin'); const { rows } = await db.query('select * from diagnosticos where id=$1 for update', [id]); const d = rows[0]; if (!d) throw Error('Diagnóstico não encontrado.');
    if (regenerate) { const lead = await getRadarLead(d.lead_id); if (!lead.intelligence) throw Error('Lead sem inteligência calculada.'); d.version++; await db.query('insert into diagnostico_versions(diagnosis_id,version,data) values($1,$2,$3)', [id, d.version, publicDiagnosis(lead, lead.intelligence)]); }
    await db.query('update diagnosticos set published=$2,expires_at=$3,version=$4,updated_at=now() where id=$1', [id, publish ?? d.published, expiresAt === undefined ? d.expires_at : expiresAt, d.version]); await db.query('commit'); return getDiagnosis(id);
  } catch (error) { await db.query('rollback'); throw error; } finally { db.release(); }
}
export async function getDiagnosis(id, version) { const { rows } = await q('select d.*,v.data from diagnosticos d join diagnostico_versions v on v.diagnosis_id=d.id and v.version=coalesce($2,d.version) where d.id=$1', [id, version || null]); if (!rows[0]) throw Error('Diagnóstico não encontrado.'); return { ...rows[0], id: Number(rows[0].id), url: publicUrl(rows[0].slug) }; }
export async function listDiagnoses({ leadId, limit = 20, before } = {}) { return (await q('select * from diagnosticos where ($1::int is null or lead_id=$1) and ($2::bigint is null or id<$2) order by id desc limit $3', [leadId || null, before || null, Math.min(100, limit)])).rows.map((r) => ({ ...r, id: Number(r.id), url: publicUrl(r.slug) })); }
export async function leadHistory(id, limit = 30, before) { return (await q('select id,data,at from lead_snapshots where lead_id=$1 and ($2::bigint is null or id<$2) order by id desc limit $3', [id, before || null, Math.min(100, limit)])).rows; }
export async function interactionSummary(id) {
  const events = (await q('select kind,section,count(*)::int as total from diagnostico_events where diagnosis_id=$1 group by kind,section order by kind,section', [id])).rows;
  const defaults = { view: 2, engaged: 3, 'read-end': 3, whatsapp: 10, presente: 4, previa: 4 }, config = await kvGet('radar2:interestWeights', defaults);
  const score = Math.min(100, events.reduce((s, e) => s + Math.min(3, e.total) * (config[e.kind] || 0), 0));
  return { events, score, method: 'Interações anônimas com limite por tipo. Não identifica o dono da empresa nem equivale a intenção de compra.', retentionDays: 90 };
}
export async function setMonitoring(id, input) {
  const config = z.object({ enabled: z.boolean(), intervalDays: z.number().int().min(1).max(30).default(7) }).strict().parse(input);
  await getRadarLead(id); await q("update leads set data=jsonb_set(data,'{monitoring}',$2),updated_at=now() where id=$1", [id, config]); return config;
}
async function scheduleMonitoring() {
  const { rows } = await q("select id,data->'monitoring' config,data->'intelligence'->>'at' analyzed from leads where data->'monitoring'->>'enabled'='true' order by updated_at limit 100");
  for (const row of rows) if (Number(row.analyzed || 0) < Date.now() - Math.max(1, Math.min(30, Number(row.config.intervalDays) || 7)) * 86400000) await queueLead(row.id);
}
let stopped = false, tickTimer, busy = false, activeAbort;
async function tick(log) {
  if (busy || stopped) return; busy = true; const db = await pool.connect(); let lock = false, job;
  try {
    // Um worker pesado global; conexão dedicada mantém o advisory lock durante a tarefa.
    lock = (await db.query('select pg_try_advisory_lock(728193) as locked')).rows[0].locked; if (!lock) return;
    const { rows } = await db.query(`update radar_jobs set state='running',lease_until=now()+interval '2 minutes',updated_at=now() where id=(
      select id from radar_jobs where (state='queued' or (state='running' and lease_until<now())) and next_at<=now() order by next_at,id limit 1 for update skip locked) returning *`);
    if (!rows[0]) return; job = rowJob(rows[0]); activeAbort = new AbortController(); let result;
    if (job.kind === 'scan') result = await scanStep(job, activeAbort.signal);
    else { const lead = await enrichLead(job.lead_id, { ...job.payload, signal: activeAbort.signal }); result = { done: true, result: job.kind === 'diagnosis' ? await generateDiagnosis(job.lead_id) : { leadId: lead.id, score: lead.intelligence.score, audit: lead.intelligence.audit.status } }; }
    await db.query(`update radar_jobs set state=$2,checkpoint=$3,result=$4,lease_until=null,next_at=now()+($5*interval '1 second'),updated_at=now(),error=null where id=$1 and state='running'`, [job.id, result.done ? result.state || 'done' : 'queued', result.checkpoint || job.checkpoint, result.result || null, result.delay || 0]);
  } catch (error) {
    if (job) await q(`update radar_jobs set state=case when attempts>=2 then 'error' else 'queued' end,attempts=attempts+1,error=$2,lease_until=null,next_at=now()+(power(2,attempts)*15*interval '1 second'),updated_at=now() where id=$1 and state='running'`, [job.id, String(error.message).slice(0, 500)]).catch(() => {});
    log?.error({ err: error, job: job?.id }, 'radar2 worker');
  } finally { activeAbort = null; if (lock) await db.query('select pg_advisory_unlock(728193)').catch(() => {}); db.release(); busy = false; }
}
export function startWorker(log) { stopped = false; tickTimer = setInterval(() => tick(log), 1500); tickTimer.unref(); tick(log); }
export async function stopWorker() { stopped = true; clearInterval(tickTimer); activeAbort?.abort(Error('Encerramento do servidor.')); for (let n = 0; busy && n < 100; n++) await new Promise((r) => setTimeout(r, 100)); }
export async function retention() { await q("delete from diagnostico_events where at<now()-interval '90 days'"); await q("delete from lead_snapshots where at<now()-interval '365 days'"); await scheduleMonitoring(); }
export async function territory() {
  const scans = await listJobs({ limit: 100 }); const regions = new Map();
  for (const job of scans.filter((j) => j.kind === 'scan')) for (const zone of job.checkpoint.zones || []) {
    const key = `${job.payload.category}:${zone.id}:${zone.lat}:${zone.lng}`, current = regions.get(key), completed = (job.checkpoint.done || []).filter((d) => d.zone === zone.id && !d.error);
    if (!current) regions.set(key, { ...zone, category: job.payload.category, city: job.payload.city, jobId: job.id, completed: completed.length, expected: job.payload.providers.length, status: completed.length === job.payload.providers.length ? 'searched' : 'pending', at: job.updatedAt });
  }
  return { regions: [...regions.values()], limitation: 'Cobertura das tarefas executadas, não de todos os estabelecimentos existentes.' };
}
export const listCollectors = () => Promise.all(PROVIDERS.map(collectorHealth));
