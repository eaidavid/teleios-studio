import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

test('Postgres: migrations, fila, versões, publicação, revogação, eventos e MCP', { skip: !process.env.RADAR_TEST_DATABASE_URL, timeout: 180000 }, async (t) => {
  process.env.DATABASE_URL = process.env.RADAR_TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test'; process.env.PUBLIC_URL = 'http://127.0.0.1:55440'; process.env.MCP_TOKEN = randomBytes(24).toString('hex'); process.env.ADMIN_PASSWORD = randomBytes(20).toString('hex');
  const { migrate, q, pool } = await import('../src/db.js');
  const { createScan, getJob, queueLead, controlJob, enrichLead, generateDiagnosis, updateDiagnosis, getDiagnosis, interactionSummary, leadHistory, startWorker, stopWorker } = await import('../src/intelligence/service.js');
  const { registerIntelligenceRoutes } = await import('../src/intelligence/routes.js');
  const { registerMcp } = await import('../src/mcp.js');
  const { guard, registerAuth, ensureAdmin } = await import('../src/auth.js');
  const { default: Fastify } = await import('fastify'); const { default: cookie } = await import('@fastify/cookie');
  const app = Fastify({ logger: false }); await app.register(cookie); guard(app); registerAuth(app); registerIntelligenceRoutes(app); registerMcp(app);
  let leadId, campaignId, collector, fixtureCampaign;
  try {
    await migrate(); await migrate(); await ensureAdmin();
    t.diagnostic('Migrations repetíveis e usuário de teste preparados.');
    const { rows } = await q("insert into leads(stage,data) values('found',$1) returning id", [{ name: 'Empresa fictícia de teste', category: 'Energia solar', city: 'Cidade de teste', phone: '', website: '', notes: [], tags: [], blocked: '' }]); leadId = rows[0].id;
    const config = { city: 'Cidade de teste', category: 'Energia solar', keywords: ['energia solar'], providers: ['osm'], lat: -16.6, lng: -49.2, radiusKm: 2 };
    const scan = await createScan(config, 'integration-scan-' + leadId); campaignId = scan.campaign_id;
    const again = await createScan(config, 'integration-scan-' + leadId); assert.equal(scan.id, again.id); assert.equal(scan.campaign_id, again.campaign_id);
    await controlJob(scan.id, 'pause'); assert.equal((await getJob(scan.id)).state, 'paused'); await controlJob(scan.id, 'resume'); assert.equal((await getJob(scan.id)).state, 'queued'); await controlJob(scan.id, 'cancel');
    const a = await queueLead(leadId), b = await queueLead(leadId); assert.equal(a.id, b.id);
    const enriched = await enrichLead(leadId); assert.equal(enriched.intelligence.audit.status, 'inconclusive'); assert.equal(enriched.intelligence.score.overall, null);
    await enrichLead(leadId); assert.equal((await leadHistory(leadId)).length, 1);
    const diagnosis = await generateDiagnosis(leadId); assert.equal(diagnosis.published, false); assert.equal(diagnosis.slug.length, 48);
    const denied = await app.inject('/api/intelligence/collectors'); assert.equal(denied.statusCode, 401);
    const badMcp = await app.inject({ method: 'POST', url: '/mcp', payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' } }); assert.equal(badMcp.statusCode, 404);
    const mcp = await app.inject({ method: 'POST', url: '/mcp', headers: { authorization: `Bearer ${process.env.MCP_TOKEN}`, accept: 'application/json,text/event-stream' }, payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
    assert.equal(mcp.statusCode, 200); assert.ok(mcp.body.includes('gerar_diagnostico')); assert.ok(mcp.body.includes('criar_presente')); assert.ok(mcp.body.includes('criar_varredura'));
    const hidden = await app.inject(`/diagnostico/${diagnosis.slug}`); assert.equal(hidden.statusCode, 404);
    await updateDiagnosis(diagnosis.id, { publish: true }); const opened = await app.inject(`/diagnostico/${diagnosis.slug}`); assert.equal(opened.statusCode, 200); assert.ok(opened.headers['x-robots-tag'].includes('noindex')); assert.ok(opened.body.includes('Empresa fictícia de teste')); assert.equal(opened.body.includes('oportunidade interna'), false);
    const token = opened.body.match(/data-token="([^"]+)"/)?.[1], visitCookie = opened.cookies.find((c) => c.name === 'radar_dv'); assert.ok(token);
    const event = { method: 'POST', url: `/diagnostico/${diagnosis.slug}/eventos`, headers: { origin: process.env.PUBLIC_URL, cookie: `radar_dv=${visitCookie.value}`, 'user-agent': 'Browser de teste' }, payload: { token, kind: 'view' } };
    assert.equal((await app.inject(event)).statusCode, 204); assert.equal((await app.inject(event)).statusCode, 204); assert.equal((await interactionSummary(diagnosis.id)).events[0].total, 1);
    assert.equal((await app.inject({ ...event, payload: { token: token + 'x', kind: 'whatsapp' } })).statusCode, 403);
    assert.equal((await app.inject({ ...event, headers: { ...event.headers, origin: 'https://evil.example' } })).statusCode, 403);
    await updateDiagnosis(diagnosis.id, { regenerate: true }); assert.equal((await getDiagnosis(diagnosis.id)).version, 2); assert.equal((await getDiagnosis(diagnosis.id, 1)).data.name, 'Empresa fictícia de teste');
    await updateDiagnosis(diagnosis.id, { publish: false }); assert.equal((await app.inject(`/diagnostico/${diagnosis.slug}`)).statusCode, 404);
    assert.equal((await q('select count(*)::int n from outbox where lead_id=$1', [leadId])).rows[0].n, 0);
    t.diagnostic('Diagnóstico, MCP, publicação, eventos e revogação verificados.');
    // Provedor controlado: testa o contrato e a fila, não afirma ter feito scraping real.
    const { createServer } = await import('node:http'); let polls = 0;
    collector = createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.method === 'POST') return res.end(JSON.stringify({ id: 'fixture-job' }));
      if (req.url.includes('download')) return res.end(JSON.stringify([{ place_id: `fixture-${leadId}`, title: 'Solar Fictícia ' + leadId, category: 'Solar energy company', latitude: -16.6, longitude: -49.2, phone: '+55 62 90000-0000', review_rating: 4.8, review_count: 20 }, { place_id: 'outside-' + leadId, title: 'Fora do raio', latitude: -20, longitude: -49.2 }]));
      polls++; res.end(JSON.stringify({ status: polls > 1 ? 'ok' : 'working' }));
    });
    await new Promise((resolve) => collector.listen(0, '127.0.0.1', resolve));
    process.env.SCRAPER_URL = `http://127.0.0.1:${collector.address().port}`; delete process.env.MAPS_KIT_URL;
    const fixture = await createScan({ ...config, providers: ['kit', 'google'], maxQueries: 2 }, 'fixture-' + leadId); fixtureCampaign = fixture.campaign_id;
    startWorker({ error: () => {} }); let completed;
    for (let n = 0; n < 60; n++) { completed = await getJob(fixture.id); if (n % 15 === 0) t.diagnostic(`Fila: ${completed.state}; zona ${completed.checkpoint.index ?? 'preparo'}; coletor ${completed.checkpoint.provider ?? 'preparo'}.`); if (['done', 'partial', 'error'].includes(completed.state)) break; await new Promise((r) => setTimeout(r, 1000)); }
    await stopWorker(); assert.equal(completed.state, 'partial'); assert.equal(completed.checkpoint.added, 1); assert.equal(completed.checkpoint.rejected, 1); assert.ok(completed.checkpoint.errors.some((e) => e.provider === 'kit'));
    const saved = (await q('select data from leads where campaign_id=$1', [fixtureCampaign])).rows; assert.equal(saved.length, 1); assert.equal(saved[0].data.name, 'Solar Fictícia ' + leadId);
  } finally {
    await stopWorker(); if (collector) await new Promise((resolve) => collector.close(resolve));
    await app.close(); if (leadId) await q('delete from leads where id=$1', [leadId]); if (campaignId) await q('delete from campaigns where id=$1', [campaignId]); if (fixtureCampaign) { await q('delete from leads where campaign_id=$1', [fixtureCampaign]); await q('delete from campaigns where id=$1', [fixtureCampaign]); } await pool.end();
  }
});
