import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, CalendarClock, Check, Clock, Copy, ExternalLink, Eye, Gift, Globe, Instagram, LayoutTemplate, Loader2, Mail, MapPin, MessageCircle, MessagesSquare,
  NotebookPen, Pencil, Phone, ScanSearch, Search, Send, Star, Target, Trash2, User, X,
} from 'lucide-react';
import { actions, useStore } from '../data/store';
import { AskClaude } from '../components/ClaudeQueue';
import BriefButton from '../components/BriefButton';
import IntelligenceLead from '../components/IntelligenceLead';
import BusinessLead from '../components/BusinessLead';
import { Ligar, Mensagem, Perder, Proposta, Resultado, Venda, copiar } from '../components/Venda';
import { STAGES } from '../data/seed';
import { MOTIVOS, RESULTADOS, notaBR, problemas } from '../data/comercial';
import { fotoDe, opportunity } from '../data/leadView';
import { useApp } from '../App';
import { Avatar, Drawer, Empty, ScoreRing, Select, StageChip, ago, ease, quando, toast } from '../components/ui';

const TABS = [
  { id: 'geral', label: 'Resumo', icon: User },
  { id: 'negocio', label: 'Negócio', icon: Target },
  { id: 'inteligencia', label: 'Inteligência', icon: ScanSearch },
  { id: 'conversa', label: 'Conversa', icon: MessagesSquare },
  { id: 'linha', label: 'Linha do tempo', icon: Clock },
];

/* Análise escrita pelo Claude (fila) e o caminho para o site-prévia */
function Analise({ lead }) {
  const a = lead.analysis;
  return (
    <section className="bloco">
      <div className="bloco-h"><h3>Análise do Claude</h3>{a?.by === 'claude' && <AskClaude kind="analise" leads={[lead.id]} label="Pedir de novo" className="link" />}</div>
      {a?.by !== 'claude' ? <><p className="muted">Uma leitura mais funda, com o ângulo da conversa. Entra na fila do Claude.</p><AskClaude kind="analise" leads={[lead.id]} label="Pedir análise" className="btn btn-ghost" /></> : (
        <>
          <p>{a.summary}</p>
          {(a.gaps || []).length > 0 && <div className="gaps">{a.gaps.map((g) => <div className="gap" key={g.title}><span className="sev" style={{ background: g.severity === 'alta' ? 'var(--danger)' : g.severity === 'media' ? 'var(--warn)' : 'var(--text-3)' }} /><div><b>{g.title}</b><p>{g.detail}</p></div><span className="pill">{g.area}</span></div>)}</div>}
          {a.angle && <p className="muted"><b>Ângulo:</b> {a.angle}</p>}
        </>
      )}
      <div className="linha-bt"><a className="btn btn-ghost btn-sm" href={`#sites-${lead.id}`}><LayoutTemplate size={14} />Site-prévia</a><BriefButton lead={lead} label="MD para o Claude" /></div>
    </section>
  );
}

function CampoInstagram({ lead }) {
  const live = useStore((s) => s.session.mode === 'api');
  const [busy, setBusy] = useState(false), [editar, setEditar] = useState(false), [v, setV] = useState('');
  const achar = async () => { setBusy(true); try { const r = await actions.servidor(`/leads/${lead.id}/instagram`); toast(r.instagram ? `Achou ${r.instagram}` : 'Não achou. Dá para colar o @ à mão.'); if (!r.instagram) setEditar(true); } catch (e) { toast(e.message); } setBusy(false); };
  const salvar = async (e) => { e.preventDefault(); setBusy(true); try { await actions.servidor(`/leads/${lead.id}/instagram`, { arroba: v }); setEditar(false); toast('Instagram salvo'); } catch (er) { toast(er.message); } setBusy(false); };
  if (editar) return <form className="ig-form" onSubmit={salvar}><input className="input" autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="@loja ou link" aria-label="Instagram da loja" /><button className="btn btn-primary btn-sm" disabled={busy}>Salvar</button><button type="button" className="btn-icon sm" onClick={() => setEditar(false)} aria-label="Cancelar"><X size={13} /></button></form>;
  if (lead.instagram) return <><a href={`https://www.instagram.com/${lead.instagram.replace(/^@/, '')}/`} target="_blank" rel="noopener noreferrer">{lead.instagram} <ExternalLink size={11} /></a>{lead.instagramFonte === 'busca' && <span className="pill warn">Confira</span>}{live && <button type="button" className="link" onClick={() => { setV(lead.instagram); setEditar(true); }}>Trocar</button>}</>;
  return live ? <span className="linha-bt"><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={achar}>{busy ? <Loader2 size={13} className="spin" /> : <Search size={13} />}Achar Instagram</button><button type="button" className="link" onClick={() => { setV(''); setEditar(true); }}>Colar o @</button></span> : <span className="faint">Não achado</span>;
}

function Presente({ lead }) {
  const p = useStore((s) => s.presentes.find((x) => x.lead === lead.id));
  if (!lead.presente) return null;
  const sinais = p ? [[p.aberturas, p.aberturas === 1 ? 'abertura' : 'aberturas'], [p.copiouBio ? 'Sim' : 'Não', 'copiou a bio'], [p.baixou ? 'Sim' : 'Não', 'baixou as artes'], [p.fim ? 'Sim' : 'Não', 'chegou ao fim']] : [];
  const fuiEu = async () => { try { await actions.servidor(`/leads/${lead.id}/presente/fui-eu`); toast('Tirada da conta'); } catch (e) { toast(e.message); } };
  return (
    <section className="bloco">
      <div className="bloco-h"><h3><Gift size={16} />Presente</h3><span className="linha-bt"><button type="button" className="btn btn-ghost btn-sm" onClick={() => copiar(lead.presente, 'Link copiado')}><Copy size={13} />Copiar link</button><a className="btn btn-ghost btn-sm" href={lead.presente} target="_blank" rel="noopener noreferrer"><Eye size={13} />Ver</a></span></div>
      {p && <div className="sinais">{sinais.map(([v, t]) => <div key={t}><strong className="tnum">{v}</strong><small>{t}</small></div>)}</div>}
      {p?.cta && <p className="pill ok">Clicou em “Quero ajuda”</p>}
      {p?.aberturas > 0 && <p className="faint">Última abertura {ago(p.ultima)}. <button type="button" className="link" onClick={fuiEu}>Fui eu que abri</button></p>}
      {p?.equipe > 0 && <p className="faint">{p.equipe} {p.equipe === 1 ? 'visita da equipe não contou' : 'visitas da equipe não contaram'}.</p>}
    </section>
  );
}

function Notas({ lead }) {
  const [text, setText] = useState('');
  return (
    <form className="nota-nova" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; actions.addNote(lead.id, text.trim()); setText(''); toast('Nota salva'); }}>
      <textarea id="note-new" className="textarea" style={{ minHeight: 64 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma nota sobre este lead" aria-label="Nova nota" />
      <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>Salvar nota</button>
    </form>
  );
}
function LinhaDoTempo({ lead }) {
  const conv = useStore((s) => s.conversations[lead.id]), ligacoes = useStore((s) => s.ligacoes), propostas = useStore((s) => s.propostas), campanha = useStore((s) => s.campaigns.find((c) => c.id === lead.campaign));
  const [edit, setEdit] = useState(null);
  const itens = [
    { icon: Target, t: lead.source ? 'Encontrada pelo Caçador' : 'Entrou no Radar', d: campanha?.name, at: lead.createdAt },
    ...(conv || []).filter((m) => !m.sys).map((m) => ({ icon: m.t === 'in' ? MessageCircle : Send, t: m.t === 'in' ? 'Respondeu' : `Mensagem de ${m.by || 'você'}`, d: m.text, at: m.at })),
    ...ligacoes.filter((l) => l.lead === lead.id).map((l) => ({ icon: Phone, t: `Ligação: ${RESULTADOS.find((r) => r.id === l.resultado)?.label || l.resultado}`, d: l.nota, at: l.at })),
    ...propostas.filter((p) => p.lead === lead.id).map((p) => ({ icon: Send, t: 'Proposta gerada', d: p.status === 'aceita' ? 'Aceita' : '', at: p.criada })),
    lead.perda && lead.stage === 'lost' && { icon: X, t: `Perdida: ${MOTIVOS.find((m) => m.id === lead.perda.motivo)?.label}`, d: lead.perda.nota, at: lead.perda.at },
    ...(lead.notes || []).map((n) => ({ icon: NotebookPen, t: 'Nota', d: n.text, at: n.at, nota: n })),
  ].filter(Boolean).sort((a, b) => b.at - a.at);
  return (
    <>
      <Notas lead={lead} />
      <ul className="timeline">{itens.map((e, i) => (
        <li key={`${e.at}-${i}`}><span className="tl-ic"><e.icon size={14} /></span><div><b>{e.t}</b>
          {edit?.id === e.nota?.id && e.nota ? <form className="nota-nova" onSubmit={(ev) => { ev.preventDefault(); actions.updateNote(lead.id, e.nota.id, edit.text); setEdit(null); toast('Nota atualizada'); }}><textarea className="textarea" value={edit.text} onChange={(ev) => setEdit({ ...edit, text: ev.target.value })} aria-label="Editar nota" /><span className="linha-bt"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button><button className="btn btn-primary btn-sm">Salvar</button></span></form> : e.d && <p className="muted">{e.d}</p>}
          <small>{ago(e.at)}{e.nota && edit?.id !== e.nota.id && <> <button type="button" className="link" onClick={() => setEdit({ id: e.nota.id, text: e.nota.text })}>Editar</button> <button type="button" className="link" onClick={() => { actions.deleteNote(lead.id, e.nota.id); toast('Nota excluída'); }}>Excluir</button></>}</small></div></li>
      ))}</ul>
    </>
  );
}

export default function LeadDrawer({ id, onClose }) {
  const app = useApp();
  const lead = useStore((s) => s.leads.find((l) => l.id === id));
  const conv = useStore((s) => s.conversations[id]);
  const retornos = useStore((s) => s.retornos);
  const pedidoPresente = useStore((s) => (s.requests || []).some((r) => r.kind === 'presente' && r.lead === id && r.status === 'pending'));
  const [tab, setTab] = useState('geral');
  const [msg, setMsg] = useState(null), [proposta, setProposta] = useState(false), [ligou, setLigou] = useState(false), [perder, setPerder] = useState(false);
  useEffect(() => { if (id) { setTab('geral'); setLigou(false); } }, [id]);
  const del = () => { const undo = actions.deleteLeads([id]); onClose(); toast('Lead excluído', undo); };
  const criarPresente = () => {
    if ((lead.gallery || []).length + (lead.sitePhotos || []).length < 3) toast('Atenção: poucas fotos reais. O Claude vai avisar antes de fechar o presente.');
    actions.request('presente', [lead.id]).then(() => toast('Na fila do Claude. Diga a ele: “Faz os pedidos do Radar”.'), (e) => toast(e.message));
  };
  const passos = retornos.filter((r) => r.lead === id);
  const porQue = lead && [Number(lead.rating) ? `Nota ${notaBR(lead.rating)} com ${lead.reviews} avaliações` : null, ...problemas(lead).slice(0, 2).map((p) => p.texto)].filter(Boolean);

  return (
    <>
      <Drawer open={!!lead} onClose={onClose}>
        {lead && (
          <>
            <div className="drawer-topo">
              <div className="drawer-h">
                <Avatar name={lead.name} foto={fotoDe(lead)} size="lg" />
                <div className="grow">
                  <h2>{lead.name}</h2>
                  <span className="muted">{[lead.category, lead.city].filter(Boolean).join(' em ')}</span>
                </div>
                {opportunity(lead) != null && <ScoreRing value={opportunity(lead)} size={46} />}
                <button type="button" className="btn-icon" onClick={onClose} aria-label="Fechar"><X size={16} /></button>
              </div>
              {lead.blocked && <p className="aviso ruim">Não contatar: {lead.blocked}.</p>}
              {lead.foraDoNicho && <p className="aviso">{lead.foraDoNicho}. <button type="button" className="link" onClick={() => { actions.updateLead(lead.id, { foraDoNicho: '', segmentConfirmed: true }); toast('Voltou para o nicho'); }}>É do nicho, sim</button></p>}
              <div className="acoes3">
                <Ligar lead={lead} className="btn btn-primary" onClick={() => setLigou(true)} />
                <button type="button" className="btn btn-ghost" disabled={!!lead.blocked || !lead.phone} onClick={() => setMsg({})}><MessageCircle size={15} />WhatsApp</button>
                {lead.presente ? <a className="btn btn-ghost" href={lead.presente} target="_blank" rel="noopener noreferrer"><Gift size={15} />Ver presente</a>
                  : <button type="button" className="btn btn-ghost" disabled={pedidoPresente || !!lead.blocked} onClick={criarPresente}>{pedidoPresente ? <><Check size={15} />Na fila do Claude</> : <><Gift size={15} />Criar presente</>}</button>}
              </div>
            </div>
            <div className="drawer-tabs" role="tablist">
              {TABS.map(({ id: t, label, icon: Icon }) => (
                <button type="button" key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
                  <Icon size={15} />{label}
                  {tab === t && <motion.span layoutId="tab-line" className="tab-line" transition={{ duration: 0.3, ease }} />}
                </button>
              ))}
            </div>
            <div className="drawer-body">
              {tab === 'geral' && (
                <>
                  {(ligou || passos.some((r) => r.tipo === 'ligar')) && <section className="bloco destaque"><h3><Phone size={16} />Como foi a ligação?</h3><Resultado lead={lead} onDone={(r) => { setLigou(false); if (r === 'pediu_whatsapp') setMsg({ inicial: lead.presente ? 'presente' : 'respondeu' }); if (r === 'quer_proposta') setProposta(true); }} /></section>}
                  {porQue.length > 0 && <section className="bloco"><h3>Por que vale ligar</h3><ul className="limpa">{porQue.map((p) => <li key={p}><Star size={14} />{p}</li>)}</ul></section>}
                  {passos.length > 0 && <section className="bloco"><h3><CalendarClock size={16} />Próximos passos</h3><div className="linhas">{passos.map((r) => (
                    <div key={r.id}>{r.tipo === 'ligar' ? <Phone size={16} /> : r.tipo === 'proposta' ? <Target size={16} /> : <MessageCircle size={16} />}<span><b>{r.tipo === 'ligar' ? 'Ligar' : r.tipo === 'proposta' ? 'Gerar proposta' : r.auto ? 'Robô manda o retorno' : 'Mandar mensagem'}</b><small>{r.motivo}</small></span><span className={`pill ${r.due < Date.now() ? 'warn' : 'cool'}`}>{quando(r.due)}</span>
                      {!r.auto && r.tipo === 'whatsapp' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMsg({ inicial: r.modelo, retorno: r.id })}>Mandar</button>}{r.tipo === 'proposta' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProposta(true)}>Gerar</button>}
                      <button type="button" className="btn-icon sm" aria-label="Tirar este passo" onClick={() => actions.servidor(`/retornos/${r.id}/feito`).then(() => toast('Tirado da lista'), (e) => toast(e.message))}><Check size={13} /></button></div>
                  ))}</div></section>}
                  <Presente lead={lead} />
                  <div className="field"><span>Etapa do funil</span>
                    <Select id="lead-stage" label="Etapa do funil" value={lead.stage} options={STAGES.map((s) => ({ value: s.id, label: s.name, dot: s.color }))} onChange={(v) => { if (v === 'lost') { setPerder(true); return; } actions.moveLeads([lead.id], v); toast(`Movido para ${STAGES.find((s) => s.id === v).name}`); }} />
                    {lead.stage === 'lost' && lead.perda && <small>Motivo: {MOTIVOS.find((m) => m.id === lead.perda.motivo)?.label}{lead.perda.nota ? `. ${lead.perda.nota}` : ''}</small>}
                  </div>
                  <dl className="dl">
                    <div><dt><Phone size={12} />Telefone</dt><dd>{lead.phone || <span className="faint">Sem telefone</span>} {lead.whatsapp && <span className="pill ok">WhatsApp</span>}</dd></div>
                    <div><dt><Instagram size={12} />Instagram</dt><dd><CampoInstagram key={lead.id} lead={lead} /></dd></div>
                    <div><dt><Globe size={12} />Site</dt><dd>{lead.website ? <a href={/^https?:\/\//i.test(lead.website) ? lead.website : `https://${lead.website}`} target="_blank" rel="noopener noreferrer">{lead.website} <ExternalLink size={11} /></a> : <span className="faint">Sem site no Google</span>}</dd></div>
                    <div><dt><Star size={12} />Google</dt><dd>{Number(lead.rating) > 0 ? `${Number(lead.rating).toFixed(1).replace('.', ',')} com ${lead.reviews ?? '?'} avaliações` : <span className="faint">Sem nota</span>}{lead.mapsUrl && <> <a href={lead.mapsUrl} target="_blank" rel="noopener noreferrer">Abrir <ExternalLink size={11} /></a></>}</dd></div>
                    <div><dt><MapPin size={12} />Endereço</dt><dd>{[lead.address, lead.neighborhood, lead.city].filter(Boolean).join(', ') || <span className="faint">Não informado</span>}</dd></div>
                    <div><dt><CalendarClock size={12} />Horário</dt><dd>{lead.hours || <span className="faint">Não informado</span>}</dd></div>
                    {lead.contact && <div><dt><User size={12} />Contato</dt><dd>{lead.contact}</dd></div>}
                    {lead.email && <div><dt><Mail size={12} />E-mail</dt><dd>{lead.email}</dd></div>}
                  </dl>
                  {(lead.tags || []).length > 0 && <div className="linha-bt">{lead.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
                  <div className="linha-bt"><button type="button" className="btn btn-ghost btn-sm" onClick={() => app.editLead(lead)}><Pencil size={14} />Editar dados</button><button type="button" className="btn btn-ghost btn-sm" onClick={del}><Trash2 size={14} />Excluir</button></div>
                </>
              )}
              {tab === 'negocio' && <BusinessLead lead={lead} onProposta={() => setProposta(true)} onMensagem={(x) => setMsg(x)} onPresente={criarPresente} pedido={pedidoPresente} venda={<Venda lead={lead} onProposta={() => setProposta(true)} />} />}
              {tab === 'inteligencia' && <><IntelligenceLead key={lead.id} lead={lead} /><Analise lead={lead} /></>}
              {tab === 'conversa' && (conv?.length ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  {conv.map((m, i) => (m.sys
                    ? <span key={i} className="sys" style={{ justifySelf: 'center' }}>{m.text}</span>
                    : <div key={i} className={`m ${m.t} ${m.me ? 'me' : ''}`} style={{ justifySelf: m.t === 'in' ? 'start' : 'end' }}>{m.by && <span className="by">{m.by}</span>}{m.text}<small>{ago(m.at)}</small></div>))}
                  <a className="btn btn-primary btn-sm" style={{ justifySelf: 'start' }} href={`#conversas-${lead.id}`} onClick={onClose}>Abrir em Conversas<ArrowRight size={14} /></a>
                </div>
              ) : <Empty icon={<MessagesSquare size={22} />} title="Ainda sem conversa" action={!lead.blocked && lead.phone && <button type="button" className="btn btn-primary btn-sm" onClick={() => setMsg({})}><MessageCircle size={14} />Mandar a 1ª mensagem</button>}>A conversa aparece aqui depois da primeira mensagem.</Empty>)}
              {tab === 'linha' && <LinhaDoTempo lead={lead} />}
            </div>
          </>
        )}
      </Drawer>
      <Mensagem lead={lead} open={!!msg} inicial={msg?.inicial} retorno={msg?.retorno} onClose={() => setMsg(null)} />
      <Proposta lead={lead} open={proposta} onClose={() => setProposta(false)} />
      <Perder leads={perder && lead ? [lead.id] : null} onClose={() => setPerder(false)} />
    </>
  );
}
