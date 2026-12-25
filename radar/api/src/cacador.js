// Caçador: busca empresas e enriquece com dados do site.
// Motores:
//  - google: gosom/google-maps-scraper (open source, MIT) rodando como serviço no docker-compose
//  - osm: OpenStreetMap (Overpass API), gratuito e sem limite de chave
// O ritmo é conservador de propósito: um trabalho por vez, profundidade baixa e
// nada de rodízio de proxy. Empresas repetidas são ignoradas pela chave do lugar.
import { q, leadRow } from './db.js';
import { botOn, getSettings } from './settings.js';
import { CATEGORIES } from '../../web/src/data/seed.js';
import { analyze } from '../../web/src/data/analysis.js';
import { igFromRow, igFromText, completeInstagram } from './instagram.js';
import { auditWebsite } from './intelligence/audit.js';
import { buildIntelligence, evidence, validEmail } from '../../web/src/data/intelligence.js';

const SCRAPER = () => process.env.SCRAPER_URL || 'http://google-maps-scraper:8080';
const UA = 'TeleiosRadar/1.0 (+https://agenciateleios.com.br)';

/* ---------- categoria do Google -> categoria do painel ---------- */
const CAT_WORDS = [
  ['Clínica de estética', ['estética', 'estetica', 'beleza', 'spa', 'depila', 'sobrancelha', 'skin']],
  ['Odontologia', ['dent', 'odonto', 'ortodont']],
  ['Academia', ['academia', 'gym', 'crossfit', 'fitness', 'pilates studio']],
  ['Restaurante', ['restaurante', 'pizzaria', 'lanchonete', 'hamburg', 'bistrô', 'bar ', 'cafeteria', 'padaria', 'comida']],
  ['Pet shop', ['pet', 'veterin', 'animal']],
  ['Ótica', ['ótica', 'otica', 'óculos']],
  ['Advocacia', ['advoga', 'advocacia', 'jurídic']],
  ['Barbearia', ['barbear', 'barber']],
  ['Fisioterapia', ['fisioter', 'pilates', 'rpg', 'quiroprax']],
  ['Imobiliária', ['imobili', 'corretor', 'imóveis']],
  ['Móveis planejados', ['planejad', 'marcenaria', 'móveis', 'moveis', 'marceneiro', 'cozinhas']],
];
export function mapCategory(raw = '', fallback) {
  const t = ` ${String(raw).toLowerCase()} `;
  for (const [cat, words] of CAT_WORDS) if (words.some((w) => t.includes(w))) return cat;
  return fallback || raw || 'Outros';
}

/* ---------- CSV simples (aspas e quebras de linha) ---------- */
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
}

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const host = (url) => { try { return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return ''; } };
const firstEmail = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).find(validEmail) || '';

/* Nome limpo: o Google costuma colar descrição no nome ("Loja X - Móveis planejados em Y e região") */
const GENERICO = /^(m[oó]veis|planejad[oa]s?|sob|medida|marcenaria|cozinhas?|ambientes|projetad[oa]s?|cl[ií]nica|academia|restaurante|pizzaria|barbearia|[oó]tica|imobili[aá]ria|advocacia|pet|shop|odontologia|em|de|e|para|com|a|o|na|no|goi[aâ]nia|an[aá]polis|aparecida|senador|canedo|regi[aã]o|loja|f[aá]brica)$/i;
const soGenerico = (t) => t.split(' ').every((w) => GENERICO.test(w.replace(/[^\p{L}]/gu, '')) || !/\p{L}/u.test(w));
export function cleanName(raw = '') {
  const inteiro = String(raw).trim().replace(/\s+/g, ' ');
  // "Móveis planejados - Loja X": a primeira parte é só descrição, o nome vem depois
  const partes = inteiro.split(/\s[-–|·•:]\s|\s\|\s/).map((x) => x.trim()).filter(Boolean);
  let n = partes.find((x) => !soGenerico(x)) || partes[0] || '';
  const curto = n.replace(/\s+(em|no|na|de)\s+[A-ZÁÉÍÓÚÂÊÔÃÕ][\wÀ-ú]+(\s[A-ZÁÉÍÓÚÂÊÔÃÕ][\wÀ-ú]+)*\s+e\s+[Rr]egi[aã]o\.?$/, '').replace(/[\s,]+solu[cç](ão|ao|ões|oes) em\s.*$/i, '');
  if (curto && !soGenerico(curto)) n = curto;
  const words = n.split(' ');
  // corta quando a categoria começa a se repetir ("X em móveis Móveis planejados…")
  for (let i = 2; i < words.length; i++) {
    if (/^(móveis|moveis|planejados|clínica|clinica|academia|restaurante|pizzaria|barbearia|ótica|otica|imobiliária|advocacia|pet|odontologia)$/i.test(words[i]) && words.slice(0, i).join(' ').length > 6) {
      const head = words.slice(0, i).join(' ');
      if (new RegExp(words[i], 'i').test(head) && !soGenerico(head)) { n = head; break; }
    }
  }
  return n.replace(/[,.;]$/, '').slice(0, 60).trim();
}
const asJson = (v) => { if (!v) return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch { return null; } };
export function photosOf(r) {
  const imgs = asJson(r.images) || [];
  const urls = imgs.map((x) => x?.image || x?.Image || x).filter((u) => typeof u === 'string' && u.startsWith('http'));
  if (r.thumbnail && String(r.thumbnail).startsWith('http')) urls.unshift(r.thumbnail);
  return [...new Set(urls)].slice(0, 12);
}
export function reviewsOf(r) {
  const list = asJson(r.user_reviews) || asJson(r.user_reviews_extended) || [];
  return list.map((x) => ({ name: x.Name || x.name || '', rating: x.Rating ?? x.rating, text: String(x.Description || x.description || '').trim().slice(0, 400) }))
    .filter((x) => x.text.length > 20).slice(0, 6);
}

/* Horário do Maps (objeto por dia) -> texto legível */
const DAYS = [['segunda-feira', 'Seg'], ['terça-feira', 'Ter'], ['quarta-feira', 'Qua'], ['quinta-feira', 'Qui'], ['sexta-feira', 'Sex'], ['sábado', 'Sáb'], ['domingo', 'Dom']];
export function formatHours(raw) {
  const obj = asJson(raw);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { text: typeof raw === 'string' && !raw.startsWith('{') ? raw : '', table: null };
  const norm = Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v)]));
  const rows = DAYS.map(([k, short]) => [short, norm[k] || norm[k.replace('-feira', '')] || '']).filter(([, v]) => v);
  const groups = [];
  for (const [d, v] of rows) {
    const last = groups[groups.length - 1];
    if (last && last.v === v) last.to = d; else groups.push({ from: d, to: d, v });
  }
  const text = groups.map((g) => `${g.from === g.to ? g.from : `${g.from}–${g.to}`} ${/fechado/i.test(g.v) ? 'fechado' : g.v.replace(/:00/g, 'h').replace(/–/g, '–')}`).join(' · ');
  return { text, table: Object.fromEntries(rows) };
}

/* Fora do segmento (aparecem nas buscas, mas não são o público da campanha) */
const EXCLUDE = {
  'Móveis planejados': /colch|eletro|estofad|sof[aá]\b|tapete|cama box|loja de departamento|material de constru|madeireira|vidra[cç]aria|imobili|\beventos?\b|ch[aá]cara|buffet|sal[aã]o de festa|festas\b|casamento/i,
  'Clínica de estética': /farm[aá]cia|perfumaria|loja de cosm/i,
  Restaurante: /supermercado|distribuidora|atacad/i,
};

/* Motivo de estar fora do nicho, ou '' */
export function foraDoNicho(d) {
  const m = EXCLUDE[d.category]?.exec(`${d.googleCategory || ''} ${d.name || ''}`);
  return m ? `Parece outro segmento: “${m[0].trim()}”` : '';
}

/* Linha do Google Maps -> lead */
function fromGoogle(r, campaign) {
  const addr = r.complete_address && typeof r.complete_address === 'object' ? r.complete_address : (() => { try { return JSON.parse(r.complete_address || '{}'); } catch { return {}; } })();
  // Na campanha, o segmento é o da campanha; a categoria do Google fica guardada à parte
  const category = campaign?.category || mapCategory(r.category);
  const gallery = photosOf(r);
  const hours = formatHours(r.open_hours);
  const site = String(r.website || r.web_site || '').trim();
  return {
    placeKey: r.place_id || r.cid || r.data_id || `${r.title}|${r.address}`,
    excluded: EXCLUDE[category]?.test(`${r.category} ${r.title}`) || false,
    data: {
      name: cleanName(r.title || '') || 'Sem nome',
      nomeOriginal: r.title || '',
      brandName: cleanName(r.title || ''),
      gallery,
      reviewSamples: reviewsOf(r),
      category,
      googleCategory: r.category || '',
      contact: '',
      city: addr.city || campaign?.city || '',
      neighborhood: addr.borough || addr.neighborhood || '',
      address: r.address || '',
      phone: r.phone || '',
      whatsapp: /^\(?\d{2}\)?\s?9/.test(String(r.phone || '').replace(/^\+55\s?/, '')),
      website: host(site),
      websiteUrl: site && !/google\.|facebook\.com|instagram\.com|wa\.me|linktr\.ee/i.test(site) ? (site.startsWith('http') ? site : `https://${site}`) : '',
      instagram: (() => { const h = igFromRow(r); return h ? `@${h}` : ''; })(),
      instagramFonte: igFromRow(r) ? 'maps' : '',
      site: null,
      social: null,
      email: firstEmail(r.emails),
      rating: num(r.review_rating),
      reviews: Math.round(num(r.review_count)),
      unanswered: 0,
      photos: gallery.length,
      ads: false,
      hours: hours.text,
      hoursTable: hours.table,
      lat: num(r.latitude), lng: num(r.longitude),
      mapsUrl: r.link || '',
      status: r.status || '',
      priceRange: r.price_range || '',
      about: (typeof r.descriptions === 'string' ? r.descriptions : '').slice(0, 400) || (typeof r.about === 'string' ? r.about.slice(0, 400) : ''),
      tags: [], notes: [], analysis: null, blocked: '', owner: 'David',
      next: 'Na fila de abordagem',
      palette: CATEGORIES[category]?.palette || ['#F2EFE9', '#14181D', '#00C48C'],
      brand: null,
      source: 'google',
    },
  };
}

/* ---------- gosom: cria o trabalho e espera ---------- */
/* Variações de busca: o Google Maps responde diferente para cada termo */
const VARIANTS = {
  'Móveis planejados': ['móveis planejados', 'marcenaria', 'móveis sob medida', 'loja de móveis planejados', 'cozinha planejada'],
  'Clínica de estética': ['clínica de estética', 'estética facial', 'harmonização facial', 'depilação a laser', 'spa estética'],
  Odontologia: ['dentista', 'clínica odontológica', 'implante dentário', 'ortodontia'],
  Academia: ['academia', 'crossfit', 'studio de treino', 'academia de musculação'],
  Restaurante: ['restaurante', 'pizzaria', 'hamburgueria', 'self service', 'restaurante delivery'],
  'Pet shop': ['pet shop', 'banho e tosa', 'clínica veterinária', 'veterinário'],
  Ótica: ['ótica', 'óculos de grau', 'exame de vista'],
  Advocacia: ['advogado', 'escritório de advocacia', 'advogado trabalhista'],
  Barbearia: ['barbearia', 'barbeiro'],
  Fisioterapia: ['fisioterapia', 'pilates', 'clínica de fisioterapia', 'RPG fisioterapia'],
  Imobiliária: ['imobiliária', 'corretor de imóveis', 'imóveis à venda'],
};
export function keywordsFor(c) {
  const city = c.city ? ` em ${c.city}` : '';
  const base = (c.query || '').trim();
  const list = [base, ...(VARIANTS[c.category] || []).map((v) => `${v}${city}`)].filter(Boolean);
  const seen = new Set();
  return list.filter((k) => { const n = k.toLowerCase(); if (seen.has(n)) return false; seen.add(n); return true; }).slice(0, Number(c.variants) || 5);
}

/* Centro da cidade (OpenStreetMap/Nominatim), para o Maps buscar no lugar certo */
const geoCache = new Map();
export async function geocode(city) {
  if (!city) return null;
  if (geoCache.has(city)) return geoCache.get(city);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&city=${encodeURIComponent(city)}`, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR' } });
    const [hit] = await r.json();
    const g = hit ? { lat: Number(hit.lat), lon: Number(hit.lon) } : null;
    geoCache.set(city, g);
    return g;
  } catch { return null; }
}

async function gosomCreate({ keywords, lang = 'pt', depth = 10, email = true, maxTime = 1500, geo }) {
  // Versão web clássica do projeto: aceita várias palavras-chave num só trabalho
  const body = { name: keywords[0], keywords, lang, depth, email, max_time: maxTime, zoom: 13 };
  if (geo) Object.assign(body, { lat: String(geo.lat), lon: String(geo.lon), radius: 15000 });
  let res = await fetch(`${SCRAPER()}/api/v1/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (res.ok) { const j = await res.json(); return { id: j.id || j.job_id, api: 'jobs' }; }
  // Versão nova (POST /api/v1/scrape): uma palavra-chave por trabalho, usamos a principal
  const nb = { keyword: keywords[0], lang, max_depth: depth, email, timeout: 300 };
  if (geo) Object.assign(nb, { geo_coordinates: `${geo.lat},${geo.lon}`, zoom: 13, radius: 15 });
  res = await fetch(`${SCRAPER()}/api/v1/scrape`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(nb) });
  if (!res.ok) throw new Error(`O Caçador (Google Maps) não aceitou o trabalho: HTTP ${res.status}`);
  const j = await res.json();
  return { id: j.job_id || j.id, api: 'scrape' };
}

const distKm = (a, b) => {
  const R = 6371, t = (x) => (x * Math.PI) / 180;
  const dLat = t(b.lat - a.lat), dLon = t(b.lon - a.lon);
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLon / 2) ** 2));
};

async function gosomWait(job, onTick) {
  const deadline = Date.now() + 40 * 60e3;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 15e3));
    const res = await fetch(`${SCRAPER()}/api/v1/jobs/${job.id}`);
    if (!res.ok) continue;
    const j = await res.json();
    const st = String(j.status || j.Status || '').toLowerCase();
    onTick?.(st);
    if (['ok', 'completed', 'done'].includes(st)) {
      if (Array.isArray(j.results)) return j.results;
      const csv = await fetch(`${SCRAPER()}/api/v1/jobs/${job.id}/download`);
      if (!csv.ok) throw new Error('Trabalho terminou, mas não foi possível baixar o resultado.');
      return parseCsv(await csv.text());
    }
    if (['failed', 'error', 'cancelled', 'discarded'].includes(st)) throw new Error(`O trabalho falhou (${st}).`);
  }
  throw new Error('O trabalho demorou demais e foi abandonado.');
}

/* ---------- OpenStreetMap (Overpass) ---------- */
const OSM_TAGS = {
  'Clínica de estética': ['shop=beauty'], Odontologia: ['amenity=dentist', 'healthcare=dentist'], Academia: ['leisure=fitness_centre'],
  Restaurante: ['amenity=restaurant'], 'Pet shop': ['shop=pet', 'amenity=veterinary'], Ótica: ['shop=optician'], Advocacia: ['office=lawyer'],
  Barbearia: ['shop=hairdresser'], Fisioterapia: ['healthcare=physiotherapist'], Imobiliária: ['office=estate_agent'], 'Móveis planejados': ['shop=furniture', 'craft=carpenter', 'shop=kitchen'],
};
async function osmSearch(category, city) {
  const tags = OSM_TAGS[category];
  if (!tags) throw new Error('Essa categoria ainda não tem mapeamento no OpenStreetMap.');
  const parts = tags.map((t) => { const [k, v] = t.split('='); return `nwr["${k}"="${v}"](area.a);`; }).join('');
  const query = `[out:json][timeout:60];area["name"="${city.replace(/"/g, '')}"]["boundary"="administrative"]->.a;(${parts});out center tags 300;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}` });
  if (!res.ok) throw new Error(`OpenStreetMap respondeu HTTP ${res.status}`);
  const j = await res.json();
  return j.elements.filter((e) => e.tags?.name).map((e) => {
    const t = e.tags;
    return {
      placeKey: `osm:${e.type}/${e.id}`,
      data: {
        name: t.name, category, contact: '', city, neighborhood: t['addr:suburb'] || '',
        address: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', '),
        phone: t.phone || t['contact:phone'] || '', whatsapp: !!(t['contact:whatsapp'] || /^\+?55\s?\d{2}\s?9/.test(t.phone || '')),
        website: host(t.website || t['contact:website'] || ''), site: null,
        instagram: t['contact:instagram'] ? `@${String(t['contact:instagram']).split('/').filter(Boolean).pop()}` : '',
        social: null, email: t.email || t['contact:email'] || '', rating: 0, reviews: 0, unanswered: 0, photos: 0, ads: false,
        hours: t.opening_hours || '', lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon,
        tags: [], notes: [], analysis: null, blocked: '', owner: 'David', next: 'Na fila de abordagem',
        palette: CATEGORIES[category]?.palette || ['#F2EFE9', '#14181D', '#00C48C'], brand: null, source: 'osm',
      },
    };
  });
}

/* ---------- leitura do site: Instagram, e-mail, celular, cores ---------- */
export async function enrich(data) {
  const audit = await auditWebsite(data);
  const out = await completeInstagram({ ...data, email: (validEmail(data.email) ? data.email : '') || audit.fields?.email?.value || '',
    instagram: data.instagram || (audit.fields?.instagram?.value ? `@${new URL(audit.fields.instagram.value).pathname.split('/').filter(Boolean)[0]}` : ''),
    instagramFonte: data.instagramFonte || (audit.fields?.instagram ? 'site' : ''),
    site: audit.status === 'done' ? { mobile: audit.checks.viewport?.passed, speed: null, responseMs: audit.responseMs, booking: audit.checks.contact?.passed, https: audit.url.startsWith('https:') } : { status: 'inconclusive' },
  });
  out.intelligence = buildIntelligence(out, { ...(data.intelligence || {}), audit, fields: { ...(data.intelligence?.fields || {}), ...(audit.fields || {}) } });
  if (out.instagram && !out.intelligence.fields.instagram) out.intelligence.fields.instagram = evidence(`https://www.instagram.com/${out.instagram.replace(/^@/, '')}/`, { status: out.instagramFonte === 'busca' ? 'inferred' : 'inconclusive', source: out.instagramFonte || 'legacy', confidence: .4, sourceUrl: out.mapsUrl || '' });
  return out;
}


/* ---------- execução de uma campanha ---------- */
const running = new Map(); // campaignId -> status

export function huntStatus(id) { return running.get(Number(id)) || null; }

const saveHunt = (id, patch) => q("update campaigns set data = data || $2 where id = $1", [id, patch]);

export async function hunt(campaign, { engine = 'google', log = () => {}, resumeJob = null, startedAt = null } = {}) {
  if (!resumeJob && (await q("select 1 from radar_jobs where kind='scan' and state in ('queued','running') limit 1")).rows.length) throw new Error('Uma varredura Radar 2.0 está em andamento. Pause ou conclua antes de iniciar outra busca.');
  const id = Number(campaign.id);
  if (running.get(id)?.state === 'running') throw new Error('Essa campanha já está buscando.');
  if ([...running.values()].some((r) => r.state === 'running')) throw new Error('Outra busca está rodando. Uma por vez, para manter o ritmo seguro.');
  const st = { state: 'running', engine, phase: 'busca', step: 'iniciando', found: 0, added: 0, read: 0, total: 0, startedAt: startedAt || Date.now() };
  running.set(id, st);

  (async () => {
    try {
      let items;
      if (engine === 'osm') {
        st.step = 'consultando o OpenStreetMap';
        items = await osmSearch(campaign.category, campaign.city);
      } else {
        st.step = 'buscando no Google Maps';
        const geo = await geocode(campaign.city);
        const keywords = keywordsFor(campaign);
        st.keywords = keywords;
        const job = resumeJob || await gosomCreate({ keywords, depth: Number(campaign.depth) || 10, geo });
        // guarda o trabalho: se o servidor reiniciar, a busca continua de onde parou
        await saveHunt(id, { huntJob: { ...job, engine, startedAt: st.startedAt } });
        const rows = await gosomWait(job, (s) => { st.step = `Google Maps: ${s === 'working' ? 'buscando empresas' : s}`; });
        const all = rows.map((r) => fromGoogle(r, campaign));
        // tira repetidos (o mesmo lugar aparece em várias palavras-chave), fechados e quem está longe demais
        const seen = new Set();
        const radius = Number(campaign.radiusKm) || 30;
        items = all.filter((it) => {
          if (seen.has(it.placeKey)) return false; seen.add(it.placeKey);
          if (/fechado permanentemente|permanently closed/i.test(it.data.status || '')) return false;
          if (it.excluded) { st.offTopic = (st.offTopic || 0) + 1; return false; }
          if (geo && it.data.lat && it.data.lng && distKm(geo, { lat: it.data.lat, lon: it.data.lng }) > radius) { st.far = (st.far || 0) + 1; return false; }
          return true;
        });
        st.raw = all.length;
      }
      st.found = items.length; st.total = items.length; st.phase = 'sites';
      const { ai } = await getSettings(); const analisar = ai.analyzeOnFind !== false && (await botOn('analista'));
      for (const [i, it] of items.entries()) {
        st.read = i + 1;
        st.step = `lendo sites (${i + 1}/${items.length})`;
        const exists = await q('select id, data from leads where place_key = $1', [it.placeKey]);
        if (exists.rows.length) {
          // já está no funil: só completa fotos, avaliações e nome limpo
          const cur = exists.rows[0].data; const add = {};
          for (const k of ['brandName', 'gallery', 'reviewSamples', 'hours', 'hoursTable', 'websiteUrl', 'about', 'instagram', 'instagramFonte']) if (it.data[k] && (!cur[k] || !cur[k].length || (k === 'hours' && String(cur[k]).startsWith('{')))) add[k] = it.data[k];
          if (add.gallery) add.photos = add.gallery.length;
          if (cur.category !== it.data.category && campaign.category) add.category = it.data.category;
          if (Object.keys(add).length) await q('update leads set data = data || $2 where id = $1', [exists.rows[0].id, add]);
          continue;
        }
        const data = await enrich(it.data);
        if (analisar) data.analysis = analyze(data);
        data.campaign = id;
        await q('insert into leads(stage, campaign_id, place_key, data) values ($1, $2, $3, $4) on conflict (place_key) do nothing', ['found', id, it.placeKey, data]);
        st.added++;
        await new Promise((r) => setTimeout(r, 400));
      }
      st.state = 'done'; st.phase = 'fim'; st.step = 'concluído'; st.endedAt = Date.now();
      log(`achou ${st.found} empresas para "${campaign.name}"; ${st.added} novas no funil`);
    } catch (e) {
      st.state = 'error'; st.step = e.message; st.endedAt = Date.now();
      log(`não conseguiu buscar "${campaign.name}": ${e.message}`);
    }
    await saveHunt(id, { huntJob: null, lastHunt: { ...st } }).catch(() => {});
  })();
  return st;
}

/* Ao subir o servidor: retoma buscas que estavam no meio */
export async function resumeHunts(log) {
  const { rows } = await q("select * from campaigns where data->'huntJob' is not null and data->>'huntJob' <> 'null'");
  for (const r of rows) {
    const job = r.data.huntJob;
    try { await hunt({ ...r.data, id: r.id }, { engine: job.engine || 'google', resumeJob: job, startedAt: job.startedAt, log }); } catch { /* outra já rodando */ }
  }
}

export { leadRow };
