// Contratos compartilhados. Sem rede, IA, segredos ou dependências de navegador.
export const DATA_STATES = ['verified', 'inferred', 'not_found', 'outdated', 'inconclusive'];
export const SCORE_VERSION = 'teleios-2.1.0';
/* Teto da oportunidade: pouca avaliação não prova que o serviço é bom, e nota baixa é problema de atendimento. */
export function scoreCeiling(lead = {}) {
  const rating = Number(lead.rating) || 0, reviews = Number(lead.reviews) || 0;
  if (rating > 0 && rating < 4.3) return { max: 40, reason: 'Nota do Google abaixo de 4,3: no máximo 40.' };
  if (reviews < 15) return { max: 50, reason: 'Menos de 15 avaliações no Google: no máximo 50.' };
  return null;
}
export function capOpportunity(value, lead) { if (value == null) return value; const c = scoreCeiling(lead); return c ? Math.min(value, c.max) : value; }
export const DEFAULT_WEIGHTS = { need: .35, fit: .30, capacity: .20, contact: .15 };
export const fold = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const digits = (v) => String(v ?? '').replace(/\D/g, '');
export const phoneKey = (v) => { const p = digits(v); return p.length === 10 || p.length === 11 ? `55${p}` : p; };
export const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
export function webUrl(v) { try { const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } }
export function domain(v) { try { return new URL(webUrl(v)).hostname.replace(/^www\./, ''); } catch { return ''; } }
const SOCIAL = { 'instagram.com': 'instagram', 'facebook.com': 'facebook', 'linkedin.com': 'linkedin', 'tiktok.com': 'tiktok', 'youtube.com': 'youtube', 'youtu.be': 'youtube', 'wa.me': 'whatsapp', 'api.whatsapp.com': 'whatsapp', 'linktr.ee': 'aggregator' };
export function urlKind(v) { const h = domain(v); return Object.entries(SOCIAL).find(([k]) => h === k || h.endsWith(`.${k}`))?.[1] || (h ? 'website' : 'unknown'); }
export function socialProfile(v) {
  const url = webUrl(v); if (!url) return null;
  const kind = urlKind(url); if (!['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube'].includes(kind)) return null;
  const u = new URL(url), p = u.pathname.split('/').filter(Boolean);
  if (!p.length || /^(p|reel|reels|stories|share|sharer|embed|embed\.js|intent|watch|login|search|hashtag|accounts)$/i.test(p[0])) return null;
  if (kind === 'linkedin' && !['company', 'school'].includes(p[0])) return null;
  u.search = ''; u.hash = ''; return { kind, url: u.href };
}
export function validEmail(value) {
  const email = String(value || '').toLowerCase().trim();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return false;
  if (/^(voce|você|exemplo|example|teste|test|seuemail|yourname|email|nome)@/.test(email) || /@(email|example|exemplo|teste|test)\.|\.(png|jpg|jpeg|webp|svg)$|sentry|noreply|no-reply/.test(email)) return false;
  return true;
}
export function evidence(value, { status = 'verified', source = '', sourceUrl = '', confidence = 1, at = Date.now() } = {}) {
  return { value, status: DATA_STATES.includes(status) ? status : 'inconclusive', source, sourceUrl, collectedAt: at, confidence: Math.max(0, Math.min(1, confidence)) };
}
export function mergeEvidence(old = {}, next = {}) {
  const fields = { ...old }, conflicts = [];
  for (const [key, incoming] of Object.entries(next)) {
    const previous = fields[key];
    if (previous && JSON.stringify(previous.value) !== JSON.stringify(incoming.value) && previous.status === 'verified' && (previous.confirmedBy || incoming.status !== 'verified' || incoming.confidence < previous.confidence)) {
      conflicts.push({ field: key, previous, candidate: incoming }); continue;
    }
    fields[key] = incoming;
  }
  return { fields, conflicts };
}
export function distanceKm(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(Number.isFinite)) return null;
  const r = (v) => v * Math.PI / 180;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2)));
}
export function sameEstablishment(a, b) {
  if (a.placeKey && b.placeKey && a.placeKey === b.placeKey) return 'external_id';
  const name = fold(a.brandName || a.name) === fold(b.brandName || b.name);
  if (!name) return false;
  const address = !!a.address && fold(a.address) === fold(b.address);
  const near = distanceKm(a, b); const exactLocation = address || (near !== null && near < .08);
  const contact = (phoneKey(a.phone).length >= 10 && phoneKey(a.phone) === phoneKey(b.phone)) || (domain(a.websiteUrl || a.website) && domain(a.websiteUrl || a.website) === domain(b.websiteUrl || b.website));
  return exactLocation && contact ? 'location_and_contact' : false;
}
export const NICHE_RULES = {
  'Energia solar': { words: ['solar', 'fotovoltaic'], goal: 'Entender como chegam os pedidos de dimensionamento e orçamento.', service: 'Página de serviços e qualificação do orçamento', regulated: false },
  'Móveis planejados': { words: ['planejad', 'marcen', 'sob medida'], goal: 'Entender como apresentam projetos e recebem medidas para orçamento.', service: 'Portfólio e solicitação de projeto' },
  'Clínica de estética': { words: ['estetic', 'beleza'], goal: 'Conferir serviços, informações profissionais e caminho de agendamento.', service: 'Site de serviços e agendamento', regulated: true },
  Odontologia: { words: ['odonto', 'dentista', 'dental'], goal: 'Conferir informação profissional e facilidade de agendamento.', service: 'Site profissional e agendamento', regulated: true },
  Psicologia: { words: ['psicolog'], goal: 'Conferir apresentação profissional, registro e canais de contato.', service: 'Site profissional e contato', regulated: true },
  'Locadoras de equipamentos': { words: ['loca', 'andaime', 'equipamento'], goal: 'Conferir catálogo, região atendida e solicitação de disponibilidade.', service: 'Catálogo e orçamento de locação' },
  Confecções: { words: ['confecc', 'atacado', 'moda'], goal: 'Entender como apresentam grade e recebem pedidos de atacado.', service: 'Catálogo com grade e pedido' },
  Imobiliária: { words: ['imobili', 'imoveis', 'corretor'], goal: 'Conferir informações dos imóveis e caminho de atendimento.', service: 'Catálogo e atendimento imobiliário' },
  'Empresas B2B': { words: [], goal: 'Entender o processo comercial e a apresentação dos serviços.', service: 'Site institucional e qualificação comercial' },
};
export const nicheFor = (category) => NICHE_RULES[category] || NICHE_RULES['Empresas B2B'];
const TOPICS = {
  atendimento: /atend|recep|educad|grosseir|cordial/, comunicacao: /contato|respost|retorn|whatsapp|telefone|comunic/,
  orcamento: /orcament|cotac/, agendamento: /agend|marcar|horario/, pontualidade: /atras|pontual|prazo/,
  preco: /prec[oa]|caro|barat|valor|custo/, qualidade: /qualidade|acabamento|defeito|servico|excelente/,
  entrega: /entreg|frete/, pos_venda: /pos venda|garantia|assistencia|suporte/, confianca: /confi|honest|cumpr|engan/,
  ambiente: /ambiente|limp|sujo|espaco/, organizacao: /organiz|fila|espera/,
};
export function analyzeReviews(lead) {
  const reviews = (lead.reviewSamples || []).slice(0, 100).filter((r) => typeof r.text === 'string' && r.text.trim());
  const topics = Object.fromEntries(Object.keys(TOPICS).map((k) => [k, { mentions: 0, positive: 0, negative: 0, mixed: 0, evidence: [] }]));
  const distribution = [0, 0, 0, 0, 0]; let rated = 0, responded = 0, responseKnown = 0;
  const dated = reviews.map((r) => typeof r.date === 'string' && /^\d{4}-\d\d-\d\d/.test(r.date) ? Date.parse(r.date) : null).filter((t) => Number.isFinite(t) && t <= Date.now());
  for (const r of reviews) {
    const text = fold(r.text), rating = Number(r.rating); if (rating >= 1 && rating <= 5) { distribution[Math.round(rating) - 1]++; rated++; }
    if (typeof r.response === 'string' || typeof r.responded === 'boolean') { responseKnown++; if (r.response || r.responded) responded++; }
    for (const [key, pattern] of Object.entries(TOPICS)) if (pattern.test(text)) {
      const t = topics[key]; t.mentions++;
      const negated = /\b(nao|nunca|nem)\b.{0,30}(bom|boa|excelente|recomendo|atend|responde|retorn|entreg)/.test(text);
      const polarity = negated || (rating >= 1 && rating <= 2) ? 'negative' : rating >= 4 ? 'positive' : 'mixed';
      t[polarity]++; if (t.evidence.length < 3) t.evidence.push({ text: r.text.slice(0, 400), rating: rating || null, polarity, sourceUrl: r.url || lead.mapsUrl || '' });
    }
  }
  return { method: 'regras-pt-1', at: Date.now(), sampleSize: reviews.length, totalReported: lead.reviews || null, rated, distribution, responded, responseKnown, responseRatio: responseKnown ? responded / responseKnown : null, datedSample: dated.length, mostRecent: dated.length ? Math.max(...dated) : null, last90Days: dated.length ? dated.filter((t) => t > Date.now() - 90 * 86400000).length : null, topics,
    patterns: Object.entries(topics).filter(([, t]) => t.positive >= 2 || t.negative >= 2).map(([topic, t]) => ({ topic, positive: t.positive, negative: t.negative, evidence: t.evidence })),
    limitation: 'Classificação heurística de uma amostra, sem atribuir emoções ou intenções. Não representa todas as avaliações.' };
}
export function comparePeers(lead, peers = []) {
  const sample = peers.filter((p) => p.id !== lead.id && fold(p.category) === fold(lead.category) && fold(p.city) === fold(lead.city) && p.rating > 0).slice(0, 30);
  const median = (xs) => { const a = xs.slice().sort((a, b) => a - b); return a.length ? (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2 : null; };
  return { at: Date.now(), size: sample.length, method: 'Até 30 empresas da mesma categoria e cidade no Radar; amostra de conveniência, não ranking do Google.',
    meanRating: sample.length ? sample.reduce((sum, p) => sum + p.rating, 0) / sample.length : null, medianRating: median(sample.map((p) => p.rating)), medianReviews: median(sample.map((p) => Number(p.reviews) || 0)),
    items: sample.map((p) => ({ name: p.brandName || p.name, rating: p.rating, reviews: p.reviews || null, sourceUrl: p.mapsUrl || '', ownWebsite: p.intelligence?.fields?.website?.status === 'verified' ? urlKind(p.intelligence.fields.website.value) === 'website' : null })) };
}
export function calculateScore(lead, intelligence = lead.intelligence || {}, config = {}) {
  const weights = { ...DEFAULT_WEIGHTS, ...config.weights }, fields = intelligence.fields || {}, audit = intelligence.audit;
  const criteria = [], add = (dimension, id, value, reason, sourceUrl = '', status = 'verified') => { criteria.push({ dimension, id, value: value == null ? null : clamp(value), reason, sourceUrl, status }); };
  if (fields.googleProfile?.status === 'verified') add('presence', 'google-profile', 100, 'Perfil público localizado no Maps. Não avalia verificação de propriedade ou posição nos resultados.', fields.googleProfile.sourceUrl);
  if (fields.instagram?.status === 'verified') add('presence', 'social-link', 100, 'Link de perfil comercial associado à empresa por fonte oficial; conteúdo e atividade não foram presumidos.', fields.instagram.sourceUrl);
  if (audit?.status === 'done') {
    const checks = Object.values(audit.checks).filter((c) => c.passed !== null);
    add('presence', 'website', checks.length ? checks.filter((c) => c.passed).length / checks.length * 100 : null, 'Proporção de verificações básicas aprovadas; não é uma nota Lighthouse.', audit.url);
    add('need', 'website', checks.length ? checks.filter((c) => !c.passed).length / checks.length * 100 : null, 'Falhas objetivas nas verificações do site.', audit.url);
  } else if (fields.website?.status === 'not_found') add('need', 'website-investigate', 55, 'Site próprio não localizado nas fontes consultadas. Validar necessidade com a empresa.', fields.website.sourceUrl, 'inferred');
  add('contact', 'channel', fields.phone?.status === 'verified' && phoneKey(fields.phone.value).length >= 10 ? 85 : validEmail(fields.email?.value) && fields.email?.status === 'verified' ? 70 : null, 'Canal comercial público encontrado; disponibilidade no WhatsApp não verificada.', fields.phone?.sourceUrl || fields.email?.sourceUrl);
  const niche = nicheFor(lead.category), text = fold(`${lead.googleCategory || ''} ${lead.name || ''} ${lead.about || ''}`);
  const match = niche.words.length > 0 && niche.words.some((w) => text.includes(w)) && !lead.segmentReview;
  add('fit', 'segment', match ? 85 : lead.segmentConfirmed === true ? 85 : null, 'Correspondência observável com o segmento; categoria escolhida na campanha não comprova o serviço da empresa.', fields.category?.sourceUrl || lead.mapsUrl, 'inferred');
  add('capacity', 'review-volume-proxy', fields.reviews?.status === 'verified' && Number(lead.reviews) > 0 ? Math.min(80, 30 + Math.log10(lead.reviews + 1) * 20) : null, 'Volume de avaliações como sinal limitado de atividade; não estima faturamento ou orçamento.', fields.reviews?.sourceUrl, 'inferred');
  add('reputation', 'rating', fields.rating?.status === 'verified' && lead.rating > 0 ? lead.rating / 5 * 100 : null, 'Nota publicada na fonte. Interpretar junto do volume e da amostra.', fields.rating?.sourceUrl);
  const dimensions = {};
  for (const key of ['need', 'fit', 'capacity', 'contact', 'presence', 'reputation']) {
    const known = criteria.filter((c) => c.dimension === key && c.value !== null); dimensions[key] = known.length ? clamp(known.reduce((s, c) => s + c.value, 0) / known.length) : null;
  }
  dimensions.maturity = dimensions.presence;
  const known = Object.keys(weights).filter((k) => dimensions[k] !== null), knownWeight = known.reduce((s, k) => s + weights[k], 0);
  const raw = knownWeight >= .35 ? clamp(known.reduce((s, k) => s + dimensions[k] * weights[k], 0) / knownWeight) : null;
  const overall = capOpportunity(raw, lead), ceiling = raw != null && overall < raw ? scoreCeiling(lead) : null;
  const totalWeight = Object.values(weights).reduce((s, w) => s + w, 0);
  const fs = Object.values(fields), confidence = fs.length ? clamp(fs.reduce((s, f) => s + (f.status === 'verified' ? f.confidence : f.status === 'inferred' ? .3 * f.confidence : 0), 0) / fs.length * 100) : 0;
  const thresholds = config.thresholds || [80, 65, 45];
  return { version: SCORE_VERSION, configVersion: config.version || 1, at: Date.now(), weights, thresholds, overall, raw, ceiling: ceiling?.reason || null, dimensions, confidence, coverage: clamp(knownWeight / totalWeight * 100), provisional: knownWeight < totalWeight,
    priority: overall == null ? 'Dados insuficientes' : overall >= thresholds[0] ? 'Muito alta' : overall >= thresholds[1] ? 'Alta' : overall >= thresholds[2] ? 'Moderada' : 'Baixa', criteria,
    explanation: 'Somente critérios conhecidos entram na média ponderada. Ausências não viram falhas; confiança e cobertura aparecem separadamente. Capacidade é uma hipótese, não condição financeira.' };
}
export function recommendations(lead, intelligence) {
  const list = [], audit = intelligence.audit, niche = nicheFor(lead.category);
  if (audit?.status === 'done') for (const [key, check] of Object.entries(audit.checks)) if (check.passed === false) list.push({ id: key, priority: check.priority || 'media', title: check.label, evidence: check.evidence, sourceUrl: audit.url, recommendation: check.recommendation, service: niche.service });
  if (intelligence.fields?.website?.status === 'not_found') list.push({ id: 'site-investigate', priority: 'media', title: 'Site próprio não localizado', evidence: 'Ausência nas fontes consultadas; não comprova inexistência.', sourceUrl: intelligence.fields.website.sourceUrl, recommendation: 'Confirmar o endereço com a empresa e avaliar se um site atende sua necessidade.', service: niche.service });
  for (const p of intelligence.reviews?.patterns || []) if (p.negative >= 2) list.push({ id: `reviews-${p.topic}`, priority: 'revisar', title: `Menções recorrentes: ${p.topic}`, evidence: `${p.negative} relatos classificados como negativos em ${intelligence.reviews.sampleSize} avaliações amostradas. Classificação heurística.`, sourceUrl: lead.mapsUrl || '', recommendation: 'Revisar os relatos e perguntar como esse processo funciona antes de sugerir uma mudança.', service: 'Revisão do processo de atendimento' });
  return list.slice(0, 15);
}
export function buildIntelligence(lead, previous = {}, peers = [], config = {}) {
  const result = { ...previous, version: 2, at: Date.now(), reviews: analyzeReviews(lead), competition: comparePeers(lead, peers) };
  result.score = calculateScore(lead, result, config); result.recommendations = recommendations(lead, result); return result;
}
export function publicDiagnosis(lead, intelligence) {
  const audit = intelligence.audit;
  return { schema: 1, name: lead.brandName || lead.name, category: lead.category, city: lead.city, at: intelligence.at,
    presence: intelligence.score?.dimensions.presence ?? null, reputation: intelligence.score?.dimensions.reputation ?? null,
    fields: Object.fromEntries(Object.entries(intelligence.fields || {}).filter(([key]) => ['website', 'instagram', 'rating', 'reviews', 'category'].includes(key)).map(([key, f]) => [key, { value: f.value, status: f.status, source: f.source, sourceUrl: f.sourceUrl, collectedAt: f.collectedAt }])),
    audit: audit ? { status: audit.status, url: audit.url, checkedAt: audit.checkedAt, responseMs: audit.responseMs, httpStatus: audit.httpStatus, checks: audit.checks || {}, limitation: audit.limitation } : null,
    reviews: { sampleSize: intelligence.reviews?.sampleSize || 0, totalReported: lead.reviews || null, responseRatio: intelligence.reviews?.responseRatio ?? null, patterns: (intelligence.reviews?.patterns || []).map(({ topic, positive, negative }) => ({ topic, positive, negative })), limitation: intelligence.reviews?.limitation },
    competition: { ...intelligence.competition, items: (intelligence.competition?.items || []).map(({ name, rating, reviews, sourceUrl }) => ({ name, rating, reviews, sourceUrl })) },
    recommendations: intelligence.recommendations || [], objective: nicheFor(lead.category).goal,
    limitation: 'Retrato das fontes públicas consultadas na data indicada. Dados não encontrados ou inacessíveis permanecem inconclusivos. Não constitui certificação, ranking oficial ou previsão de vendas.' };
}
