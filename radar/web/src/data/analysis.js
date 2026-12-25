// Adaptador do formato anterior. A inteligência 2.0 distingue ausência e evidência.
import { calculateScore, capOpportunity, nicheFor } from './intelligence.js';

export function analyze(lead) {
  const intelligence = lead.intelligence || {}, score = intelligence.score || calculateScore(lead, intelligence);
  const recommendations = intelligence.recommendations || [], known = score.overall != null;
  return {
    at: Date.now(), by: 'regras', opportunity: capOpportunity(score.overall, lead), strength: score.dimensions.capacity,
    parts: { site: score.dimensions.need, social: null, reputation: score.dimensions.reputation == null ? null : 100 - score.dimensions.reputation, ads: null },
    summary: known ? `Pontuação ${score.overall}/100 com ${score.coverage}% dos critérios disponíveis. ${recommendations.length} ponto(s) fundamentado(s) para revisar.` : 'Dados insuficientes para pontuar. Investigue a empresa para verificar as fontes antes de propor um serviço.',
    gaps: recommendations.map((r) => ({ area: 'Evidência', severity: r.priority === 'alta' ? 'alta' : 'media', title: r.title, detail: `${r.evidence} ${r.recommendation}` })),
    services: [], ticket: { oneOff: 0, monthly: 0 }, angle: nicheFor(lead.category).goal,
    // Não gerar acusações, mensagem de contato ou ticket a partir de campos ausentes.
    message: '',
    brief: { headline: lead.brandName || lead.name || '', sub: [lead.category, lead.city].filter(Boolean).join(' · '), cta: 'Conversar sobre o projeto', sections: ['Serviços', 'Sobre a empresa', 'Contato'], palette: { bg: lead.palette?.[0] || '#F2EFE9', ink: lead.palette?.[1] || '#14181D', accent: lead.palette?.[2] || '#00C48C' }, tone: 'Próximo e direto' },
  };
}
