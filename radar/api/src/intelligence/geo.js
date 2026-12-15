import { safeFetch } from './network.js';
import { distanceKm } from '../../../web/src/data/intelligence.js';

export async function ibgeMunicipalities(uf, { fetcher = safeFetch } = {}) {
  if (!/^[A-Z]{2}$/.test(uf)) throw Error('UF inválida.');
  const response = await fetcher(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`, { timeout: 12000, maxBytes: 2000000 });
  if (response.status !== 200) throw Error(`Consulta ao IBGE indisponível (HTTP ${response.status}).`);
  const items = JSON.parse(response.text);
  if (!Array.isArray(items) || items.length < 1 || items.length > 2000) throw Error('Resposta de municípios inválida.');
  return items.map((item) => ({ id: Number(item.id), name: String(item.nome || '').slice(0, 150), uf }))
    .filter((item) => Number.isSafeInteger(item.id) && item.id > 0 && item.name.length > 1)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function gridZones({ lat, lng, radiusKm = 10, density = 3, maxQueries = 25 }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) throw Error('Coordenadas inválidas.');
  if (!(radiusKm > 0 && radiusKm <= 100) || !Number.isInteger(density) || density < 1 || density > 9) throw Error('Raio ou densidade inválidos.');
  const zones = [], step = radiusKm * 2 / density, latDelta = 1 / 111.32, lngDelta = 1 / (111.32 * Math.cos(lat * Math.PI / 180));
  for (let y = 0; y < density; y++) for (let x = 0; x < density; x++) {
    const center = { lat: lat + (-radiusKm + step * (y + .5)) * latDelta, lng: lng + (-radiusKm + step * (x + .5)) * lngDelta };
    if (distanceKm({ lat, lng }, center) > radiusKm + step / 2) continue;
    zones.push({ id: `${y}-${x}`, name: `Zona ${zones.length + 1}`, ...center, radiusKm: Math.min(radiusKm, step * .72), bounds: [[center.lat - step / 2 * latDelta, center.lng - step / 2 * lngDelta], [center.lat + step / 2 * latDelta, center.lng + step / 2 * lngDelta]], method: 'grid' });
  }
  return zones.sort((a, b) => distanceKm({ lat, lng }, a) - distanceKm({ lat, lng }, b)).slice(0, maxQueries);
}
export async function neighborhoods(city, center, { fetcher = safeFetch } = {}) {
  const radius = Math.min(30, center.radiusKm || 10) * 1000;
  const query = `[out:json][timeout:20];(nwr["place"~"^(suburb|neighbourhood|quarter)$"](around:${radius},${center.lat},${center.lng}););out center tags 80;`;
  const r = await fetcher(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`, { timeout: 25000, maxBytes: 1000000 });
  if (r.status !== 200) throw Error(`Overpass: HTTP ${r.status}`);
  const elements = JSON.parse(r.text).elements || [];
  return elements.filter((e) => e.tags?.name).map((e) => ({ id: `osm-${e.type}-${e.id}`, name: e.tags.name, lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon, radiusKm: 2, method: 'osm-neighborhood', sourceUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`, city })).filter((z) => Number.isFinite(z.lat) && Number.isFinite(z.lng) && distanceKm(center, z) <= center.radiusKm);
}
