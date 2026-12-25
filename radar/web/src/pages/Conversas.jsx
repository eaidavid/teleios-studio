import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, CheckCheck, Hand, MessagesSquare, Search, Send, Sparkles, UserRound } from 'lucide-react';
import { actions, useStore } from '../data/store';
import { useApp } from '../App';
import { Avatar, Empty, ScoreRing, Segmented, StageChip, ago, ease, toast } from '../components/ui';
import { INTENT } from './Hoje';
import { OBJECOES, esperando } from '../data/comercial';
import { fotoDe, opportunity } from '../data/leadView';
import { respostaPronta } from '../data/respostas';
import { Perder, Proposta } from '../components/Venda';

export default function Conversas() {
  const app = useApp();
  const conversations = useStore((s) => s.conversations);
  const control = useStore((s) => s.control);
  const leads = useStore((s) => s.leads);
  const [filter, setFilter] = useState('todas');
  const [q, setQ] = useState('');
  const ids = Object.keys(conversations).map(Number);
  const [cur, setCur] = useState(+app.param || ids[0]);
  const [text, setText] = useState('');
  const [objecoes, setObjecoes] = useState(false), [perder, setPerder] = useState(false), [prop, setProp] = useState(false);
  const live = useStore((s) => s.session.mode === 'api');
  const box = useRef(null);
  useEffect(() => { if (app.param) setCur(+app.param); }, [app.param]);

  const list = useMemo(() => ids
    .map((id) => ({ id, lead: leads.find((l) => l.id === id), msgs: conversations[id], who: control[id] || 'bot' }))
    .filter((t) => t.lead)
    .filter((t) => filter === 'todas' || (filter === 'espera' ? esperando(t.msgs, t.who) : t.who === filter))
    .filter((t) => !q || t.lead.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.msgs.at(-1).at - a.msgs.at(-1).at), [ids, leads, conversations, control, filter, q]);

  const t = { id: cur, lead: leads.find((l) => l.id === cur), msgs: conversations[cur] || [], who: control[cur] || 'bot' };
  const lastIn = [...t.msgs].reverse().find((m) => m.t === 'in');
  const intent = lastIn ? INTENT[lastIn.intent] : null;
  useEffect(() => { box.current?.scrollTo({ top: 99999, behavior: 'smooth' }); }, [cur, t.msgs.length]);

  const take = () => { actions.setControl(cur, 'me'); toast('Conversa com você. O robô parou.'); };
  const giveBack = () => { actions.setControl(cur, 'bot'); toast('O robô volta a cuidar do ritmo'); };
  const [indo, setIndo] = useState(false);
  const send = async (e) => { e?.preventDefault(); if (!text.trim() || indo) return; setIndo(true); try { await actions.send(cur, text.trim()); setText(''); toast(live ? 'Enviada' : 'Enviada (demonstração)'); } catch (er) { toast(er.message); } setIndo(false); };
  const sug = lastIn && t.lead && esperando(t.msgs, t.who) ? respostaPronta(lastIn.intent, t.lead, lastIn.text) : '';

  return (
    <div className="page">
      <div className="page-h"><div><h1><strong>Conversas</strong></h1><p>Quando alguém responde, o robô para e a conversa é sua.</p></div></div>
      <div className="card inbox">
        <div className="threads">
          <div className="threads-h">
            <label className="search" style={{ minWidth: 0, maxWidth: 'none' }}><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar conversa" aria-label="Buscar conversa" /></label>
            <Segmented id="conv" value={filter} onChange={setFilter} options={[{ value: 'todas', label: 'Todas' }, { value: 'espera', label: 'Esperando' }, { value: 'me', label: 'Comigo' }, { value: 'bot', label: 'Robô' }]} />
          </div>
          <div className="thread-list">
            {list.length === 0 && <Empty icon={<MessagesSquare size={20} />} title="Nada por aqui">Nenhuma conversa neste filtro.</Empty>}
            {list.map((x) => {
              const last = x.msgs.at(-1);
              const waiting = esperando(x.msgs, x.who);
              return (
                <button type="button" key={x.id} className={`th ${x.id === cur ? 'on' : ''}`} onClick={() => setCur(x.id)}>
                  <Avatar name={x.lead.name} foto={fotoDe(x.lead)} />
                  <span style={{ minWidth: 0 }}><b>{x.lead.name}</b><small>{last.text}</small></span>
                  <span style={{ display: 'grid', justifyItems: 'end', gap: 4 }}><time>{ago(last.at)}</time>{waiting && <span className="unread" />}</span>
                </button>
              );
            })}
          </div>
        </div>

        {t.lead ? (
          <div className="chat">
            <div className="chat-h">
              <Avatar name={t.lead.name} foto={fotoDe(t.lead)} />
              <div className="grow"><b style={{ fontFamily: 'var(--f-display)' }}>{t.lead.name}</b><div className="faint" style={{ fontSize: 12 }}>{t.lead.contact} · {t.lead.phone}</div></div>
              {intent && <span className={`pill ${intent.cls}`}><intent.icon />{intent.label}</span>}
              <span className={`pill ${t.who === 'me' ? 'warn' : 'cool'}`}>{t.who === 'me' ? <><UserRound />Você no controle</> : <><Bot />Robô no controle</>}</span>
              {t.who === 'me'
                ? <button type="button" className="btn btn-ghost btn-sm" onClick={giveBack}><Bot size={14} />Devolver ao robô</button>
                : <button type="button" className="btn btn-primary btn-sm" onClick={take}><Hand size={14} />Assumir</button>}
            </div>
            <div className="msgs" ref={box}>
              <AnimatePresence initial={false}>
                {t.msgs.map((m, i) => (m.sys
                  ? <motion.span key={i} className="sys" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>{m.text}</motion.span>
                  : (
                    <motion.div key={i} className={`m ${m.t} ${m.me ? 'me' : ''}`} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3, ease }}>
                      {m.by && <span className="by">{m.me ? <UserRound size={11} /> : <Bot size={11} />}{m.by}</span>}
                      {m.text}
                      <small>{ago(m.at)} {m.t === 'out' && <CheckCheck size={12} style={{ verticalAlign: -2, color: 'var(--tech)' }} />}</small>
                    </motion.div>
                  )))}
              </AnimatePresence>
            </div>
            <div className="compose">
              {sug && (
                <div className="ai-sug" style={{ marginTop: 0, alignItems: 'center' }}>
                  <Sparkles size={15} /><span style={{ flex: 1 }}><b>Resposta do plano:</b> {sug}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setText(sug)}>Usar</button>
                </div>
              )}
              <div className="quick"><button type="button" className={`chip ${objecoes ? 'on' : ''}`} aria-expanded={objecoes} onClick={() => setObjecoes(!objecoes)}>Respostas para objeções</button>{objecoes && OBJECOES.filter((o) => o.diz !== 'O dono não está' && o.diz !== 'Manda no WhatsApp').map((o) => <button type="button" key={o.diz} className="chip" onClick={() => { setText(o.responde); setObjecoes(false); }}>{o.diz}</button>)}</div>
              <form className="compose-row" onSubmit={send}>
                <textarea id="msg" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} placeholder={t.who === 'me' ? 'Escreva sua mensagem' : 'Escrever aqui assume a conversa'} aria-label="Mensagem" />
                <button type="submit" className="btn btn-primary" style={{ height: 46 }} disabled={!text.trim() || indo}><Send size={15} />Enviar</button>
              </form>
            </div>
          </div>
        ) : <Empty icon={<MessagesSquare size={22} />} title="Escolha uma conversa">As respostas dos leads aparecem na lista ao lado.</Empty>}

        {t.lead && (
          <aside className="ctx">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              {opportunity(t.lead) != null && <ScoreRing value={opportunity(t.lead)} size={46} stroke={5} />}
              <div><span className="label">Oportunidade</span><div><StageChip stage={t.lead.stage} /></div></div>
            </div>
            {t.lead.analysis?.by === 'claude' && <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.lead.analysis.summary}</p>}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setProp(true)}>Gerar proposta</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => app.openLead(t.lead.id)}>Abrir ficha do lead</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { actions.moveLeads([t.lead.id], 'qual'); toast('Lead qualificado'); }}>Marcar como qualificado</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPerder(true)}>Marcar como perdido</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { actions.resolve(t.lead.id); toast('Conversa encerrada. Volta se ele responder.'); }}>Encerrar conversa</button>
          </aside>
        )}
      </div>
      <Perder leads={perder && t.lead ? [t.lead.id] : null} onClose={() => setPerder(false)} />
      <Proposta lead={t.lead} open={prop} onClose={() => setProp(false)} />
    </div>
  );
}
