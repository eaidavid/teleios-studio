import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { evidence, mergeEvidence, sameEstablishment, calculateScore, analyzeReviews, comparePeers, publicDiagnosis, socialProfile, validEmail, urlKind, buildIntelligence } from '../../web/src/data/intelligence.js';
import { analyze } from '../../web/src/data/analysis.js';
import { leadMatches, opportunity, temperature } from '../../web/src/data/leadView.js';

test('filtros não confundem campo ausente com ausência verificada nem interesse com oportunidade', () => {
  const bare = { name: 'Empresa', website: '', instagram: '', stage: 'reply' };
  assert.equal(leadMatches(bare, { presence: ['nosite'] }), false);
  assert.equal(temperature(bare).kind, 'unknown');
  const checked = { ...bare, intelligence: { fields: { website: { status: 'not_found' } }, score: { overall: 90, coverage: 22, provisional: true } } };
  assert.equal(leadMatches(checked, { presence: ['nosite'] }), true);
  assert.equal(opportunity(checked), null);
  assert.equal(temperature(checked).kind, 'unknown');
});
import { publicIp, resolvePublic, robotsAllows } from '../src/intelligence/network.js';
import { inspectHtml, auditWebsite } from '../src/intelligence/audit.js';
import { gridZones, ibgeMunicipalities } from '../src/intelligence/geo.js';

test('municípios usam código e nome da fonte oficial sem aceitar UF livre', async () => {
  const data = await ibgeMunicipalities('GO', { fetcher: async (url) => {
    assert.equal(url, 'https://servicodados.ibge.gov.br/api/v1/localidades/estados/GO/municipios');
    return { status: 200, text: JSON.stringify([{ id: 5208707, nome: 'Goiânia' }, { id: 5201405, nome: 'Aparecida de Goiânia' }]) };
  } });
  assert.deepEqual(data.map(({ id, name }) => [id, name]), [[5201405, 'Aparecida de Goiânia'], [5208707, 'Goiânia']]);
  await assert.rejects(() => ibgeMunicipalities('../GO'), /UF inválida/);
});
import { parseCsv, normalizeRow, collectorHealth } from '../src/intelligence/collectors.js';
test('Kit recebe Host local e chave mesmo quando roda em outro nome Docker', async () => {
  const server = createServer((req, res) => {
    res.statusCode = req.headers.host === 'localhost:8080' && req.headers['x-api-key'] === 'test-only' ? 200 : 421;
    res.end('[]');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const oldUrl = process.env.MAPS_KIT_URL, oldKey = process.env.MAPS_KIT_API_KEY;
  try {
    process.env.MAPS_KIT_URL = `http://127.0.0.1:${server.address().port}`;
    process.env.MAPS_KIT_API_KEY = 'test-only';
    const health = await collectorHealth('kit');
    assert.equal(health.status, 'available', JSON.stringify(health));
  } finally {
    if (oldUrl === undefined) delete process.env.MAPS_KIT_URL; else process.env.MAPS_KIT_URL = oldUrl;
    if (oldKey === undefined) delete process.env.MAPS_KIT_API_KEY; else process.env.MAPS_KIT_API_KEY = oldKey;
    server.close();
  }
});
import { escapeHtml, renderDiagnosis, eventToken, verifyEvent } from '../src/intelligence/diagnosis.js';
test('diagnóstico fala de busca e divulgação ao dono sem expor jargão na prioridade', () => {
  const html = renderDiagnosis({ name: 'Empresa', city: 'Goiânia', category: 'Serviços', at: Date.now(), fields: {}, audit: { checks: {} }, reviews: {}, competition: {}, recommendations: [{ id: 'description', title: 'Meta description', recommendation: 'Editar tag meta', evidence: 'Tag ausente' }] }, { preview: true });
  assert.match(html, /Divulgação e canais/);
  assert.match(html, /Explicar a oferta no resultado do Google/);
  assert.match(html, /Campanhas pagas exigem dados de acesso/);
  assert.doesNotMatch(html, /<h3>Meta description<\/h3>/);
});

test('campos ausentes não viram falhas ou uma mensagem acusatória', () => {
  const lead = { name: 'Empresa de teste', category: 'Outros' }, intel = buildIntelligence(lead);
  assert.equal(intel.score.overall, null); assert.equal(intel.score.dimensions.need, null); assert.equal(intel.recommendations.length, 0);
  assert.equal(analyze(lead).message, ''); assert.equal(analyze(lead).opportunity, null);
});
test('score usa somente critérios conhecidos e expõe cobertura da fórmula', () => {
  const fields = { phone: evidence('+55 62 99999-0000'), category: evidence('Solar'), rating: evidence(4.9), reviews: evidence(40) };
  const result = calculateScore({ name: 'Solar Teste', category: 'Energia solar', phone: '+55 62 99999-0000', rating: 4.9, reviews: 40 }, { fields });
  assert.equal(result.dimensions.need, null); assert.equal(result.coverage, 65); assert.equal(result.provisional, true);
  const expected = Math.round((result.dimensions.fit * .30 + result.dimensions.capacity * .2 + result.dimensions.contact * .15) / .65);
  assert.equal(result.overall, expected); assert.ok(result.criteria.some((c) => /não estima faturamento/.test(c.reason)));
});
test('evidência confirmada não é substituída por hipótese de confiança inferior', () => {
  const previous = { website: { ...evidence('https://empresa.example'), confirmedBy: 'operador' } }, next = { website: evidence(null, { status: 'not_found', confidence: .5 }) };
  const result = mergeEvidence(previous, next); assert.equal(result.fields.website.value, previous.website.value); assert.equal(result.conflicts.length, 1);
});
test('deduplica identificador forte e preserva filiais distintas', () => {
  const a = { name: 'Empresa', phone: '+55 62 99999-0000', address: 'Rua A, 1', lat: -16.6, lng: -49.2 };
  assert.equal(sameEstablishment(a, { ...a, phone: '(62) 99999-0000' }), 'location_and_contact');
  assert.equal(sameEstablishment(a, { ...a, address: 'Rua B, 2', lat: -17 }), false);
  assert.equal(sameEstablishment({ placeKey: 'same' }, { placeKey: 'same' }), 'external_id');
});
test('redes sociais não são classificadas como website próprio ou perfil de script', () => {
  assert.equal(urlKind('https://www.instagram.com/solar.exemplo/'), 'instagram');
  assert.equal(socialProfile('https://instagram.com/embed.js'), null); assert.equal(socialProfile('https://instagram.com/p/123'), null);
  assert.equal(socialProfile('https://instagram.com/empresa.exemplo/').kind, 'instagram');
  for (const v of ['voce@email.com', 'exemplo@email.com', 'nome@example.com', 'email@empresa.com', 'x@x.png']) assert.equal(validEmail(v), false);
  assert.equal(validEmail('contato@empresa.example'), true);
});
test('normalização preserva desconhecidos e documenta a origem do Instagram', () => {
  const row = normalizeRow({ title: 'Solar Teste', website: 'https://instagram.com/solarteste', phone: '', category: 'Solar energy company' }, 'kit', { category: 'Energia solar', city: 'Cidade teste' }, { id: '1' });
  assert.equal(row.data.websiteUrl, ''); assert.equal(row.data.rating, null); assert.equal(row.data.ads, null);
  assert.equal(row.data.intelligence.fields.instagram.source, 'maps'); assert.equal(row.data.intelligence.fields.website.status, 'not_found');
});
test('avaliação isolada não vira padrão; negação não vira elogio', () => {
  const one = analyzeReviews({ reviewSamples: [{ rating: 5, text: 'Não recomendo, não responde no WhatsApp.' }] });
  assert.equal(one.patterns.length, 0); assert.equal(one.topics.comunicacao.negative, 1);
  const two = analyzeReviews({ reviews: 200, reviewSamples: [{ rating: 1, text: 'Não responde no WhatsApp.' }, { rating: 2, text: 'Telefone nunca atende.' }] });
  assert.equal(two.sampleSize, 2); assert.equal(two.totalReported, 200); assert.equal(two.patterns[0].negative, 2); assert.equal(two.responseRatio, null);
});
test('concorrentes precisam coincidir em segmento e cidade', () => {
  const me = { id: 1, category: 'Solar', city: 'Goiânia' }, sample = comparePeers(me, [{ id: 2, category: 'Solar', city: 'Goiânia', rating: 4 }, { id: 3, category: 'Solar', city: 'Outra', rating: 5 }, { id: 4, category: 'Dentista', city: 'Goiânia', rating: 5 }]);
  assert.equal(sample.size, 1); assert.equal(sample.medianRating, 4);
});
test('SSRF bloqueia loopback, IPv4 mapeado, rede privada e DNS com resposta mista', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '0.0.0.0', '100.64.0.1', '192.168.1.1']) assert.equal(publicIp(ip), false, ip);
  assert.equal(publicIp('8.8.8.8'), true);
  await assert.rejects(resolvePublic('http://2130706433/'));
  await assert.rejects(resolvePublic('file:///etc/passwd'));
  await assert.rejects(resolvePublic('https://example.com', async () => [{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }]));
});
test('robots.txt é respeitado e falha do site permanece inconclusiva', async () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /privado\nAllow: /privado/publico', '/privado/publico'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/'), false);
  assert.equal(robotsAllows('User-agent: *\nUser-agent: OtherBot\nDisallow: /', '/'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nUser-agent: TeleiosRadar\nAllow: /publico', '/publico'), true);
  let calls = 0; const result = await auditWebsite({ website: 'empresa.example' }, { fetcher: async () => { calls++; return { status: 200, text: 'User-agent: *\nDisallow: /' }; } });
  assert.equal(calls, 1); assert.equal(result.status, 'inconclusive'); assert.deepEqual(result.checks, {});
  const failed = await auditWebsite({ website: 'empresa.example' }, { fetcher: async () => { throw Error('timeout'); } }); assert.equal(failed.status, 'inconclusive');
});
test('auditoria usa HTML real, não chama metadado mobile de teste visual nem inventa Lighthouse', () => {
  const result = inspectHtml('<html><head><title>Empresa</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Serviços</h1><img src="x.jpg"><a href="https://instagram.com/empresa">Instagram</a><a href="mailto:contato@empresa.example">Contato</a></body></html>', 'https://empresa.example');
  assert.equal(result.checks.viewport.passed, true); assert.equal(result.checks['images-alt'].passed, false); assert.equal(result.emails[0], 'contato@empresa.example'); assert.equal(result.socials[0].kind, 'instagram'); assert.equal(result.lighthouse, undefined);
});
test('grade respeita limite e coordenadas válidas', () => {
  const zones = gridZones({ lat: -16.6, lng: -49.2, radiusKm: 10, density: 3, maxQueries: 4 }); assert.equal(zones.length, 4); assert.ok(zones.every((z) => z.bounds.length === 2)); assert.throws(() => gridZones({ lat: 99, lng: 0 }));
});
test('CSV aceita aspas, vírgulas e quebras de linha no campo', () => { assert.deepEqual(parseCsv('title,address\n"Empresa, A","Rua 1\nLoja 2"\n'), [{ title: 'Empresa, A', address: 'Rua 1\nLoja 2' }]); });
test('diagnóstico não expõe score interno, capacidade, telefone ou nomes de avaliadores', () => {
  const lead = { name: 'Empresa', phone: '+55 62 99999-0000', category: 'Solar', reviewSamples: [{ name: 'Pessoa Privada', rating: 5, text: 'Ótimo atendimento.' }] }, intel = buildIntelligence(lead), data = publicDiagnosis(lead, intel);
  const json = JSON.stringify(data); for (const s of ['99999-0000', 'Pessoa Privada', 'capacity', 'overall', 'opportunity']) assert.equal(json.includes(s), false, s);
});
test('HTML externo é escapado e links de script não chegam à página pública', () => {
  const html = renderDiagnosis({ name: '<script>alert(1)</script>', category: 'Teste', at: Date.now(), fields: { website: { value: '<img onerror=1>', sourceUrl: 'javascript:alert(1)', status: 'inconclusive' } }, recommendations: [], reviews: {}, competition: {} }, { preview: true });
  assert.equal(html.includes('<script>alert(1)'), false); assert.equal(html.includes('href="javascript:'), false); assert.ok(html.includes('&lt;script&gt;')); assert.equal(escapeHtml('"'), '&quot;');
});
test('token de evento tem validade e vínculo com diagnóstico, versão e visita', () => {
  process.env.DIAGNOSIS_SIGNING_KEY = 'test-only-not-production-secret';
  const visit = 'a'.repeat(32), token = eventToken('slug', 2, visit, 1000);
  assert.equal(verifyEvent(token, 'slug', 2, 2000)?.visit, visit); assert.equal(verifyEvent(token, 'other', 2, 2000), null); assert.equal(verifyEvent(token, 'slug', 1, 2000), null); assert.equal(verifyEvent(token, 'slug', 2, 2000000), null); assert.equal(verifyEvent(token + 'x', 'slug', 2, 2000), null);
});
