// Acha o Instagram de um lead, do mais confiável para o menos:
//  1. "maps": link ou @ que está no próprio perfil do Google Maps (site, descrição,
//     "sobre", cardápio, reserva, respostas do dono nas avaliações...)
//  2. "site": link no site da empresa (lido em enrich)
//  3. "busca": pesquisa na web "<nome> <cidade> instagram" e confere se o @ bate com o nome
// O campo instagramFonte guarda de onde veio; "busca" deve ser conferido antes de usar.

const BLOCK = new Set(['p', 'reel', 'reels', 'explore', 'accounts', 'stories', 'tv', 'direct', 'about', 'developer', 'legal', 'instagram', 'web', 'share', 'embed', 'embed.js', 'login', 'search']);
const GENERIC = new Set(['moveis', 'planejados', 'planejado', 'clinica', 'estetica', 'odonto', 'odontologia', 'academia', 'studio', 'estudio', 'loja', 'store', 'oficial', 'goiania', 'anapolis', 'aparecida', 'goias', 'brasil', 'center', 'centro', 'servicos', 'design', 'interiores', 'ambientes', 'restaurante', 'pizzaria', 'barbearia', 'otica', 'pet', 'shop', 'imoveis', 'imobiliaria', 'advocacia', 'fisioterapia', 'sob', 'medida', 'comercio', 'industria', 'ltda', 'eireli']);

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const okHandle = (h) => h && h.length >= 2 && h.length <= 30 && !BLOCK.has(h.toLowerCase()) && !/^\d+$/.test(h) && !/\.$/.test(h);

/* Procura em qualquer texto: instagram.com/handle, instagr.am/handle ou "@handle" perto da palavra insta */
export function igFromText(text) {
  const t = String(text || '');
  for (const m of t.matchAll(/(?:instagram\.com|instagr\.am)\/(?:_u\/)?([a-z0-9_.]{2,30})/gi)) if (okHandle(m[1])) return m[1];
  const near = t.match(/(?:insta(?:gram)?|ig)\s*[:\-–]?\s*@([a-z0-9_.]{2,30})/i);
  if (near && okHandle(near[1])) return near[1];
  return '';
}

/* Linha crua do Google Maps (gosom): varre todos os campos que podem ter o link */
export function igFromRow(r) {
  const parts = [];
  for (const k of ['website', 'web_site', 'descriptions', 'about', 'owner', 'menu', 'reservations', 'order_online', 'links', 'social_media', 'user_reviews', 'user_reviews_extended', 'emails']) {
    const v = r?.[k];
    if (v == null || v === '') continue;
    parts.push(typeof v === 'string' ? v : JSON.stringify(v));
  }
  return igFromText(parts.join(' \n '));
}

/* Confere se o @ tem a ver com o nome da empresa */
export function handleMatches(handle, name) {
  const h = norm(handle).replace(/[^a-z0-9]/g, '');
  const toks = norm(name).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !GENERIC.has(w));
  if (!toks.length) return false;
  if (toks.some((w) => w.length >= 4 && h.includes(w))) return true;
  const glued = toks.join('');
  return glued.length >= 5 && h.includes(glued.slice(0, Math.min(glued.length, 8)));
}

/* Pesquisa na web (DuckDuckGo, versão HTML, sem chave). Devolve o primeiro @ que bate com o nome. */
export async function searchInstagram({ name, brandName, city }) {
  const nome = brandName || name;
  if (!nome) return '';
  const query = `${nome} ${city || ''} instagram`.trim();
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12e3);
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=br-pt`, {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'accept-language': 'pt-BR,pt;q=0.9' },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) return '';
    const html = (await res.text()).replace(/%2F/gi, '/').replace(/%3A/gi, ':');
    const seen = new Set();
    for (const m of html.matchAll(/instagram\.com\/([a-z0-9_.]{2,30})/gi)) {
      const h = m[1].replace(/\.$/, '');
      if (!okHandle(h) || seen.has(h.toLowerCase())) continue;
      seen.add(h.toLowerCase());
      if (handleMatches(h, nome)) return h;
    }
  } catch { /* sem rede ou bloqueado: fica sem */ }
  return '';
}

/* Completa o lead: usa o que já tem; se não tiver, pesquisa. */
export async function completeInstagram(data, { search = true } = {}) {
  if (data.instagram) return { ...data, instagramFonte: data.instagramFonte || 'maps' };
  if (!search) return data;
  const h = await searchInstagram(data);
  return h ? { ...data, instagram: `@${h}`, instagramFonte: 'busca' } : data;
}
