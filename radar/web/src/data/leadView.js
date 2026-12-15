export function opportunity(lead) {
  const score = lead.intelligence?.score;
  if (score) return score.provisional || score.coverage < 40 ? null : score.overall;
  return lead.analysis?.opportunity ?? null;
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
  if (cities.length && !cities.includes(lead.city)) return false;
  return presence.every((key) => {
    if (key === 'wa') return !!lead.whatsapp;
    if (key === 'nosite') return fields.website?.status === 'not_found';
    if (key === 'noig') return fields.instagram?.status === 'not_found';
    if (key === 'igstop') return Number.isFinite(lead.social?.lastPostDays) && lead.social.lastPostDays > 30;
    if (key === 'conflicts') return !!lead.intelligence?.conflicts?.length;
    if (key === 'verified') return Object.values(fields).some((field) => field.status === 'verified');
    return false;
  });
}
