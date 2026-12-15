import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { webUrl } from '../data/intelligence';
import { radar2 } from '../data/radar2';
import { useStore } from '../data/store';

const serviceFor = (lead, intelligence) => {
  const checks = intelligence?.audit?.checks || {};
  if (checks.mobileViewport?.passed === false || checks.viewport?.passed === false) return { name: 'Experiência no celular', why: 'A configuração mobile merece revisão na auditoria básica.' };
  if (checks.contact?.passed === false || checks.contactChannel?.passed === false) return { name: 'Caminho de contato', why: 'O caminho até o contato merece revisão no site.' };
  if (lead.analysis?.services?.length) return { name: typeof lead.analysis.services[0] === 'string' ? lead.analysis.services[0] : lead.analysis.services[0].name, why: 'Sugestão registrada na análise anterior. Confirmar com a agência antes de propor.' };
  return null;
};

export default function BusinessLead({ lead, onInvestigate }) {
  const live = useStore((state) => state.session.mode === 'api');
  const [intelligence, setIntelligence] = useState(lead.intelligence);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!live) return undefined;
    let active = true;
    radar2(`/leads/${lead.id}`).then((data) => { if (active) setIntelligence(data); }, (e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [lead.id, live]);
  const score = intelligence?.score;
  const needs = (score?.criteria || []).filter((item) => item.status === 'verified' && item.value != null && item.dimension === 'need');
  const offer = serviceFor(lead, intelligence);
  return <section className="business-lead">
    <header className="business-hero"><span className="label">Plano comercial · uso interno</span><h2>{score?.provisional ? 'Investigar antes de propor' : score?.priority || 'Qualificação pendente'}</h2><p>Oportunidade calculada a partir das fontes disponíveis. Interesse em contratar só pode ser confirmado em conversa.</p><div className="intel-facts"><span>Oportunidade <b>{score?.overall ?? '—'}</b></span><span>Cobertura <b>{score?.coverage == null ? '—' : `${score.coverage}%`}</b></span><span>Confiança <b>{score?.confidence == null ? '—' : `${score.confidence}%`}</b></span></div></header>
    <div className="business-grid">
      <article className="business-card"><small>01 / Necessidades verificadas</small><h3>Onde há espaço</h3>{needs.length ? <ul>{needs.slice(0, 4).map((n) => <li key={n.id}>{n.reason}{webUrl(n.sourceUrl) && <a href={webUrl(n.sourceUrl)} target="_blank" rel="noopener noreferrer" aria-label="Abrir fonte"><ExternalLink size={13} /></a>}</li>)}</ul> : <p>Nenhuma necessidade confirmada. A ausência de dado não prova uma falha.</p>}</article>
      <article className="business-card"><small>02 / Oferta de entrada</small><h3>{offer?.name || 'Ainda não definida'}</h3><p>{offer?.why || 'Investigue as evidências e escolha um serviço compatível com a necessidade real.'}</p></article>
      <article className="business-card"><small>03 / Primeiro contato</small><h3>Uma conversa objetiva</h3><p>{needs.length ? `Mencione um ponto observado na ${lead.name} e pergunte se faz sentido conversar sobre ele. Revise a fonte antes do envio.` : 'Descubra primeiro quem cuida do digital da empresa e se existe alguma prioridade atual.'}</p><p className="faint">Nenhuma mensagem é enviada por esta ficha.</p></article>
      <article className="business-card"><small>04 / Próxima ação</small><h3>{needs.length ? 'Preparar material específico' : 'Completar investigação'}</h3><p>{needs.length ? 'Abra as evidências e revise o diagnóstico privado antes de compartilhar.' : 'Faça uma coleta nova e confira site, reputação e contato nas fontes originais.'}</p><button className="btn btn-ghost btn-sm" type="button" onClick={onInvestigate}>Abrir inteligência <ArrowRight size={13} /></button></article>
    </div>
    {error && <p role="alert" className="intel-error">{error}</p>}
    <p className="faint">Preço, orçamento, objeções e capacidade financeira dependem de informação da agência ou da conversa com o cliente.</p>
  </section>;
}
