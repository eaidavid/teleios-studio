import { safeFetch } from './network.js';
import { request } from 'node:http';
import { fold, webUrl, urlKind, validEmail, evidence, socialProfile, phoneKey } from '../../../web/src/data/intelligence.js';

export const PROVIDERS = ['google', 'kit', 'osm'];
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; } else if (c === '"') quoted = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows; return (header ? body : []).filter((r) => r.length > 1).map((r) => Object.fromEntries(header.map((key, i) => [key.trim(), r[i] || ''])));
}
export function normalizeRow(row, provider, campaign, zone) {
  const json = (v, fallback) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v); } catch { return fallback; } };
  const address = json(row.complete_address, {}), name = String(row.title || row.name || '').trim().slice(0, 200);
  if (!name) return null;
  const num = (v) => v === '' || v == null ? null : Number.isFinite(Number(String(v).replace(',', '.'))) ? Number(String(v).replace(',', '.')) : null;
  const rawWebsite = webUrl(row.website || row.web_site || ''), website = urlKind(rawWebsite) === 'website' ? rawWebsite : '';
  const sourceUrl = webUrl(row.link || row.mapsUrl || (provider === 'osm' && row.osmUrl) || ''), source = provider === 'osm' ? 'osm' : 'maps';
  const data = { name, brandName: name.split(/\s[|–—]\s/)[0].slice(0, 80), category: campaign.category || row.category || 'Outros', googleCategory: row.category || '', city: address.city || row.city || campaign.city || '', neighborhood: address.borough || address.neighborhood || row.neighborhood || '', address: row.address || '', phone: row.phone || '', email: '', website: website ? new URL(website).hostname : '', websiteUrl: website, mapsUrl: sourceUrl, lat: num(row.latitude ?? row.lat), lng: num(row.longitude ?? row.lng), rating: num(row.review_rating ?? row.rating), reviews: num(row.review_count ?? row.reviews), source: provider, tags: [], notes: [], blocked: '', owner: 'David', site: null, social: null, ads: null, whatsapp: null, about: String(row.descriptions || '').slice(0, 1000), gallery: [], reviewSamples: [], identity: {} };
  const fields = {};
  const add = (key, value, status = 'verified', confidence = 1) => { fields[key] = evidence(value, { source, sourceUrl, status, confidence }); };
  for (const key of ['name', 'address', 'phone', 'rating', 'reviews']) if (data[key] !== null && data[key] !== '') add(key, data[key]);
  if (sourceUrl) add(provider === 'osm' ? 'osmProfile' : 'googleProfile', sourceUrl);
  if (row.category) add('category', row.category); else add('category', campaign.category || '', 'inferred', .5);
  add('website', website || null, website ? 'verified' : rawWebsite ? 'not_found' : 'inconclusive', website ? 1 : .5);
  const emails = (Array.isArray(row.emails) ? row.emails : String(row.emails || row.email || '').split(/[,;\s]+/)).filter(validEmail);
  if (emails[0]) { data.email = emails[0]; add('email', data.email); }
  const instagram = row.instagram && /^@?[a-z0-9._]+$/i.test(row.instagram) ? `https://www.instagram.com/${String(row.instagram).replace(/^@/, '')}/` : row.instagram;
  for (const candidate of [rawWebsite, instagram, ...['facebook', 'linkedin', 'tiktok', 'youtube'].map((k) => row[k])]) {
    const s = candidate && socialProfile(candidate); if (s) { add(s.kind, s.url); if (s.kind === 'instagram') { data.instagram = `@${new URL(s.url).pathname.split('/').filter(Boolean)[0]}`; data.instagramFonte = source; } }
  }
  const reviews = json(row.user_reviews || row.user_reviews_extended, []);
  data.reviewSamples = (Array.isArray(reviews) ? reviews : []).map((r) => ({ text: String(r.text || r.Description || r.description || '').slice(0, 1000), rating: num(r.Rating ?? r.rating), ...(r.response != null ? { response: String(r.response).slice(0, 1000) } : {}), ...(r.date ? { date: r.date } : {}) })).filter((r) => r.text).slice(0, 100);
  const placeKey = provider === 'osm' ? row.osmId : row.place_id || row.cid || row.data_id || `${provider}:${fold(name)}:${fold(data.address)}`;
  data.identity = { phone: phoneKey(data.phone), name: fold(name), address: fold(data.address), placeKey };
  data.intelligence = { fields, conflicts: [], sources: [{ provider, sourceUrl, at: Date.now(), zone: zone.id }] };
  return { placeKey, data };
}
function baseUrl(provider) { return provider === 'kit' ? process.env.MAPS_KIT_URL : process.env.SCRAPER_URL || 'http://google-maps-scraper:8080'; }
function kitRequest(url, { method, headers, body, signal }) {
  return new Promise((resolve, reject) => {
    const req = request(url, { method, headers, timeout: 15000, signal }, (res) => {
      const chunks = []; let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > 8000000) { req.destroy(Error('Resultado do coletor excede 8 MB. Reduza a profundidade.')); return; }
        chunks.push(chunk);
      });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(Object.assign(Error(`kit: HTTP ${res.statusCode}`), { status: res.statusCode }));
        resolve({ text: Buffer.concat(chunks).toString('utf8'), type: res.headers['content-type'] || '' });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(Error('Kit: tempo de resposta excedido.')));
    req.on('error', reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
async function internal(provider, path, { method = 'GET', body, signal } = {}) {
  const base = baseUrl(provider); if (!base) throw Error('Coletor não configurado.');
  const url = new URL(path, `${base.replace(/\/$/, '')}/`);
  const headers = { 'content-type': 'application/json' };
  // O Kit limita o Host à interface local; o serviço permanece numa rede Docker privada.
  if (provider === 'kit') { headers.host = 'localhost:8080'; if (process.env.MAPS_KIT_API_KEY) headers['x-api-key'] = process.env.MAPS_KIT_API_KEY; }
  if (provider === 'kit') return kitRequest(url, { method, headers, body, signal });
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
  if (!res.ok) throw Object.assign(Error(`${provider}: HTTP ${res.status}`), { status: res.status });
  const chunks = []; let size = 0;
  for await (const chunk of res.body) { size += chunk.length; if (size > 8000000) { await res.body.cancel().catch(() => {}); throw Error('Resultado do coletor excede 8 MB. Reduza a profundidade.'); } chunks.push(Buffer.from(chunk)); }
  return { text: Buffer.concat(chunks).toString('utf8'), type: res.headers.get('content-type') || '' };
}
export async function collectorHealth(provider) {
  if (provider === 'osm') return { id: provider, configured: true, status: 'external', detail: 'Overpass público; disponibilidade verificada na execução.' };
  if (!baseUrl(provider)) return { id: provider, configured: false, status: 'unconfigured' };
  try { await internal(provider, '/api/v1/jobs'); return { id: provider, configured: true, status: 'available' }; } catch (e) { return { id: provider, configured: true, status: 'unavailable', error: e.message }; }
}
export async function startCollector(provider, config, zone, signal) {
  if (!PROVIDERS.includes(provider) || provider === 'osm') throw Error('Provedor não aceita trabalho remoto.');
  const keywords = config.keywords.map((word) => `${word} ${config.neighborhood || ''} em ${config.city}`.trim());
  const body = { name: keywords[0], keywords, lang: 'pt', depth: config.depth, email: false, socials: provider === 'kit', reviews_max: provider === 'kit' ? 3 : undefined, max_time: 300, zoom: config.density > 1 ? 15 : 13, lat: String(zone.lat), lon: String(zone.lng), radius: Math.round(zone.radiusKm * 1000), country: 'br' };
  const r = await internal(provider, '/api/v1/jobs', { method: 'POST', body, signal }); const j = JSON.parse(r.text);
  const id = j.id || j.job_id || j.ID; if (!/^[a-zA-Z0-9-]{1,100}$/.test(String(id))) throw Error('Coletor não retornou um identificador válido.'); return { id, api: 'jobs' };
}
export async function pollCollector(provider, job, signal) {
  const j = JSON.parse((await internal(provider, `/api/v1/jobs/${encodeURIComponent(job.id)}`, { signal })).text), state = String(j.status || j.Status || '').toLowerCase();
  let rows = [];
  try { const result = await internal(provider, `/api/v1/jobs/${encodeURIComponent(job.id)}/download?format=json`, { signal }); const parsed = result.type.includes('json') || result.text.trim().startsWith('[') ? JSON.parse(result.text) : parseCsv(result.text); rows = Array.isArray(parsed) ? parsed : parsed.results || []; } catch (error) { if (!['pending', 'working', 'running'].includes(state) && error.status !== 404) throw error; }
  return { state, rows: rows.slice(0, 1000), done: ['ok', 'done', 'completed', 'failed', 'error', 'cancelled'].includes(state), error: String(j.Error || j.error || '').slice(0, 500) };
}
export async function cancelCollector(provider, job) { if (provider !== 'osm' && job?.id) await internal(provider, `/api/v1/jobs/${encodeURIComponent(job.id)}`, { method: 'DELETE' }); }
const OSM_TAGS = { 'Energia solar': [['company', 'solar']], 'Móveis planejados': [['craft', 'carpenter'], ['shop', 'furniture']], Odontologia: [['amenity', 'dentist']], Psicologia: [['healthcare', 'psychotherapist']], 'Clínica de estética': [['shop', 'beauty']], 'Locadoras de equipamentos': [['shop', 'rental']], Confecções: [['shop', 'clothes']], Imobiliária: [['office', 'estate_agent']] };
export async function collectOsm(config, zone, signal) {
  const tags = OSM_TAGS[config.category]; if (!tags) throw Error('Categoria sem mapeamento OSM; escolha outro coletor.');
  const parts = tags.map(([key, value]) => `nwr["${key}"="${value}"](around:${Math.round(zone.radiusKm * 1000)},${zone.lat},${zone.lng});`).join('');
  const query = `[out:json][timeout:20];(${parts});out center tags 300;`;
  const r = await safeFetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`, { timeout: 25000, maxBytes: 1500000, signal }); if (r.status !== 200) throw Error(`OSM: HTTP ${r.status}`);
  return (JSON.parse(r.text).elements || []).filter((e) => e.tags?.name).map((e) => { const t = e.tags; return { name: t.name, osmId: `osm:${e.type}/${e.id}`, osmUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`, category: t.healthcare || t.shop || t.company || t.craft, address: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', '), city: t['addr:city'] || config.city, neighborhood: t['addr:suburb'] || '', phone: t.phone || t['contact:phone'], website: t.website || t['contact:website'], email: t.email || t['contact:email'], instagram: t['contact:instagram'], lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon }; });
}
