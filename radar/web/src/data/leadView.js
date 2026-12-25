import { capOpportunity } from './intelligence.js';
import { prontoParaPresente } from './comercial.js';

export function opportunity(lead) {
  const score = lead.intelligence?.score;
  if (score) return score.provisional || score.coverage < 40 ? null : capOpportunity(score.overall, lead);
  return capOpportunity(lead.analysis?.opportunity ?? null, lead);
}

export function temperature(lead) {
  const value = opportunity(lead);
  if (value == null) return { label: 'Não classificado', kind: 'unknown' };
  if (value >= 75) return { label: 'Quente', kind: 'hot' };
  if (value >= 50) return { label: 'Morno', kind: 'warm' };
  return { label: 'Frio', kind: 'cold' };
}

export function leadMatches(lead, filters) {
  const { temperature: heat = [], cities = [], presence = [] } = filters;
  const fields = lead.intelligence?.fields || {};
  if (heat.length && !heat.includes(temperature(lead).kind)) return false;
  // fora do nicho só aparece quando você pede
  if (lead.foraDoNicho && !presence.includes('fora')) return false;
  if (cities.length && !cities.includes(lead.city)) return false;
  return presence.every((key) => {
    if (key === 'pronto') return prontoParaPresente(lead);
    if (key === 'fora') return !!lead.foraDoNicho;
    if (key === 'wa') return !!lead.whatsapp;
    if (key === 'nosite') return fields.website?.status === 'not_found';
    if (key === 'noig') return fields.instagram?.status === 'not_found';
    if (key === 'igstop') return Number.isFinite(lead.social?.lastPostDays) && lead.social.lastPostDays > 30;
    if (key === 'conflicts') return !!lead.intelligence?.conflicts?.length;
    if (key === 'verified') return Object.values(fields).some((field) => field.status === 'verified');
    return false;
  });
}

/* Foto da loja (o Radar já guarda as do Google); sem foto, ficam as iniciais */
export const fotoDe = (l) => { const u = l?.logo || (l?.gallery || [])[0]; return typeof u === 'string' && /^https:\/\//.test(u) ? u : undefined; };
