// Ligar agora: a lista do dia de um lado, o roteiro do Vitrine do outro e o resultado em 1 toque.
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Gift, MessageCircle, PhoneCall, Star } from 'lucide-react';
import { useStore } from '../data/store';
import { OBJECOES, agoraBR, notaBR, prontoParaPresente, roteiro } from '../data/comercial';
import { fotoDe, opportunity } from '../data/leadView';
import { useApp } from '../App';
import { Ligar, Mensagem, Proposta, Resultado, foneBR } from '../components/Venda';
import { Avatar, Empty, quando } from '../components/ui';

/* Ordem do dia: combinados vencidos → quem abriu o presente → quem está pronto para receber */
export function listaDoDia({ leads, retornos, ligacoes, presentes }, agora = Date.now()) {
  const hoje = agoraBR(agora).dia, ligouHoje = new Set(ligacoes.filter((l) => agoraBR(l.at).dia === hoje).map((l) => l.lead));
  const porLead = new Map(presentes.map((p) => [p.lead, p])), ret = new Map(), futuro = new Set();
  for (const r of retornos) if (r.tipo === 'ligar') (agoraBR(r.due).dia <= hoje ? ret.set(r.lead, r) : futuro.add(r.lead));
  return leads.filter((l) => l.phone && !l.blocked && !l.foraDoNicho && !['won', 'lost'].includes(l.stage) && (ret.has(l.id) || (!ligouHoje.has(l.id) && !futuro.has(l.id))))
    .map((l) => {
      const r = ret.get(l.id), a = porLead.get(l.id)?.aberturas || 0;
      if (r) return { l, p: 0, k: r.due, motivo: r.motivo || 'Combinado', tag: quando(r.due) };
      if (a && !['qual', 'prop'].includes(l.stage)) return { l, p: 1, k: -a, motivo: a === 1 ? 'Abriu o presente' : `Abriu o presente ${a} vezes` };
      if (l.stage === 'gift' && !l.lastContactAt) return { l, p: 2, k: -(opportunity(l) || 0), motivo: 'Presente pronto' };
      if (l.stage === 'found' && prontoParaPresente(l)) return { l, p: 3, k: -(opportunity(l) || 0), motivo: 'Pronto para presente' };
      return null;
    }).filter(Boolean).sort((x, y) => x.p - y.p || x.k - y.k).slice(0, 30);
}
export const boaHora = (at) => { const { hora, min } = agoraBR(at), m = hora * 60 + min; return (m >= 540 && m <= 690) || (m >= 840 && m <= 1020); };

export default function LigarAgora() {
  const app = useApp();
  const leads = useStore((s) => s.leads), retornos = useStore((s) => s.retornos), ligacoes = useStore((s) => s.ligacoes), presentes = useStore((s) => s.presentes);
  const lista = useMemo(() => listaDoDia({ leads, retornos, ligacoes, presentes }), [leads, retornos, ligacoes, presentes]);
  const [sel, setSel] = useState(null), [aberto, setAberto] = useState(false), [msg, setMsg] = useState(null), [prop, setProp] = useState(null);
  const item = lista.find((x) => x.l.id === sel) || lista[0], l = item?.l;
  const feitas = ligacoes.filter((x) => agoraBR(x.at).dia === agoraBR().dia).length;
  const escolher = (id) => { setSel(id); setAberto(true); document.querySelector('.main')?.scrollTo({ top: 0 }); };
  const depois = (r) => { const quem = l; if (r === 'pediu_whatsapp') setMsg(quem); else if (r === 'quer_proposta') setProp(quem); setSel(null); setAberto(false); };
  return (
    <div className="page">
      <div className="page-h"><div><h1><strong>Ligar agora</strong></h1><p>{lista.length} na lista de hoje, {feitas} {feitas === 1 ? 'ligação feita' : 'ligações feitas'}.{boaHora() ? '' : ' Melhor horário: das 9h às 11h30 e das 14h às 17h.'}</p></div></div>
      {!l ? <div className="card"><Empty icon={<PhoneCall size={22} />} title="Ninguém para ligar agora" action={<a className="btn btn-primary btn-sm" href="#leads-pronto">Ver quem está pronto para presente</a>}>A lista junta os retornos combinados, quem abriu o presente e quem tem nota boa e Instagram achado.</Empty></div> : (
        <div className={`ligar ${aberto ? 'aberto' : ''}`}>
          <nav className="card ligar-lista" aria-label="Lista do dia">{lista.map(({ l: x, motivo, tag }) => <button type="button" key={x.id} className={x.id === l.id ? 'on' : ''} aria-current={x.id === l.id} onClick={() => escolher(x.id)}><Avatar name={x.name} foto={fotoDe(x)} /><span><b>{x.name}</b><small>{motivo}</small></span>{tag ? <span className="pill warn">{tag}</span> : <ChevronRight size={15} />}</button>)}</nav>
          <article className="card ligar-ficha">
            <button type="button" className="back-link so-cel" onClick={() => setAberto(false)}><ArrowLeft size={14} />Lista do dia</button>
            <header><div><h2>{l.name}</h2><p className="muted">{[l.contact, l.city].filter(Boolean).join(', ')}</p><p className="fatos">{Number(l.rating) > 0 && <span><Star size={14} />{notaBR(l.rating)} com {l.reviews} avaliações</span>}{l.presente ? <a href={l.presente} target="_blank" rel="noopener noreferrer"><Gift size={14} />Ver presente</a> : <span><Gift size={14} />Sem presente ainda</span>}</p></div><button type="button" className="btn btn-ghost btn-sm" onClick={() => app.openLead(l.id)}>Abrir ficha</button></header>
            <a className="btn btn-primary btn-ligar" href={`tel:+${foneBR(l.phone)}`}><PhoneCall size={20} />Ligar para {l.phone}</a>
            <div><h3>Resultado</h3><Resultado key={l.id} lead={l} onDone={depois} /></div>
            <div className="roteiro">{roteiro(l).map((r) => <section key={r.t}><h3>{r.t}</h3><p>{r.x}</p></section>)}{!l.presente && <p className="aviso">O roteiro oferece um presente que ainda não existe. Crie antes de ligar, ou diga que manda depois.</p>}</div>
            <div className="objecoes"><h3>Se ele disser…</h3>{OBJECOES.map((o) => <details key={o.diz}><summary>“{o.diz}”</summary><p>{o.responde}</p></details>)}</div>
            <button type="button" className="btn btn-ghost" onClick={() => setMsg(l)}><MessageCircle size={15} />Mandar WhatsApp</button>
          </article>
        </div>
      )}
      <Mensagem lead={msg} open={!!msg} inicial={msg?.presente && msg?.lastContactAt ? 'presente' : undefined} onClose={() => setMsg(null)} />
      <Proposta lead={prop} open={!!prop} onClose={() => setProp(null)} />
    </div>
  );
}
