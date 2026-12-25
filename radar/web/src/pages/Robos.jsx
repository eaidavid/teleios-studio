import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Gift, Inbox, LayoutTemplate, PenLine, Radar, Repeat, ScanSearch, Settings2 } from 'lucide-react';
import { actions, getState, useStore } from '../data/store';
import { botLine, pipeline } from '../data/botStats';
import { Modal, Switch, ago, itemAnim, listAnim, toast } from '../components/ui';

const ICONS = { Radar, ScanSearch, PenLine, Repeat, Inbox, LayoutTemplate, Gift };

export default function Robos() {
  const bots = useStore((s) => s.bots);
  const live = useStore((s) => s.session.mode === 'api');
  useStore((s) => s.leads); useStore((s) => s.outbox); useStore((s) => s.approvals);
  const robos = useStore((s) => s.robos) || {}, leads = useStore((s) => s.leads);
  const p = pipeline(getState());
  const ab = ['A', 'B'].map((v) => { const l = leads.filter((x) => x.abordagem?.versao === v); return { v, n: l.length, r: l.filter((x) => x.lastReplyAt).length }; }), total = ab[0].n + ab[1].n;
  const [edit, setEdit] = useState(null);
  return (
    <div className="page">
      <div className="page-h"><div><h1>Time de <strong>robôs</strong></h1><p>O que cada um faz de verdade e quando trabalhou pela última vez.</p></div></div>
      <motion.div className="cards" variants={listAnim} initial="hidden" animate="show">
        {bots.map((b) => {
          const Icon = ICONS[b.icon] || Radar;
          return (
            <motion.article key={b.id} className="card botc" variants={itemAnim} style={{ opacity: b.on ? 1 : 0.6 }}>
              <div className="botc-h">
                <motion.span className="botc-ic" style={{ background: b.color }} animate={b.on ? { rotate: [0, -6, 6, 0] } : {}} transition={{ duration: 0.6, delay: 0.3 }}><Icon size={20} /></motion.span>
                <div style={{ flex: 1 }}><h3>{b.name}</h3><span className="label">{b.role}</span></div>
                <Switch on={b.on} label={`Ligar ${b.name}`} onChange={() => { actions.toggleBot(b.id); toast(`${b.name} ${b.on ? 'pausado' : 'ligado'}`); }} />
              </div>
              <p>{b.desc}</p>
              <p className="roda"><b>{b.roda === 'claude' ? 'Pelo Claude' : 'Sozinho'}.</b> {b.quando}.</p>
              <ul>{b.rules.map((r) => <li key={r}><Check size={14} />{r}</li>)}</ul>
              {b.id === 'redator' && total > 0 && <div className="ab">{ab.map((x) => <div key={x.v}><b>Versão {x.v}</b><span>{x.r} de {x.n} responderam{total >= 20 && x.n > 0 ? ` (${Math.round((x.r / x.n) * 100)}%)` : ''}</span></div>)}</div>}
              <div className="botc-foot">
                <span>{b.on ? <span className="live" style={{ color: 'var(--green-hi)' }}><i />{live ? (robos[b.id] ? `Trabalhou ${ago(robos[b.id])}` : 'Ainda não trabalhou') : 'Demonstração'}</span> : 'Pausado'}{live && botLine(b.id, p) && <small>{botLine(b.id, p)}</small>}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...b, instructions: b.instructions || '', suas: (b.suasRegras || []).join('\n') })}><Settings2 size={13} />Ajustar</button>
              </div>
            </motion.article>
          );
        })}
      </motion.div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Ajustar ${edit?.name || ''}`}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>Cancelar</button><button type="button" className="btn btn-primary" onClick={() => { actions.updateBot(edit.id, { instructions: edit.instructions, suasRegras: edit.suas.split('\n').map((x) => x.trim()).filter(Boolean) }); toast('Robô atualizado'); setEdit(null); }}>Salvar</button></>}>
        {edit && (
          <>
            <p className="aviso">{['analista', 'construtor', 'redator'].includes(edit.id) ? 'Estas instruções só valem quando o Claude trabalha pelo conector. O robô do servidor não lê este texto.' : 'O robô não lê este texto: ele segue as regras fixas do cartão. Aqui fica só como anotação sua.'}</p>
            <label className="field"><span>Instruções</span><textarea id="bot-ins" className="textarea" value={edit.instructions} onChange={(e) => setEdit({ ...edit, instructions: e.target.value })} placeholder="Ex.: nunca falar de preço na primeira mensagem" /></label>
            <label className="field"><span>Suas regras (uma por linha)</span><textarea id="bot-rules" className="textarea" value={edit.suas} onChange={(e) => setEdit({ ...edit, suas: e.target.value })} /></label>
          </>
        )}
      </Modal>
    </div>
  );
}
