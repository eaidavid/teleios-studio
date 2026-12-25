import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, Check, CheckCircle2, Gift, Inbox, LayoutTemplate, MessageCircle, PenLine, Phone, Radar, Repeat, ScanSearch, Send, Sparkles, Target, Wand2, X, Zap,
} from 'lucide-react';
import { actions, useStore } from '../data/store';
import { PESO_INTENCAO, esperando, reais } from '../data/comercial';
import { fotoDe } from '../data/leadView';
import { Mensagem } from '../components/Venda';
import { respostaPronta } from '../data/respostas';
import { STAGES } from '../data/seed';
import { useApp } from '../App';
import ClaudeQueue, { PHRASE } from '../components/ClaudeQueue';
import { Avatar, CountUp, Empty, ago, ease, itemAnim, listAnim, quando, toast } from '../components/ui';

export const BOT_ICON = { cacador: Radar, analista: ScanSearch, construtor: LayoutTemplate, redator: PenLine, followup: Repeat, triagem: Inbox, presente: Gift };
const INTENT = {
  interessado: { label: 'Quer', cls: 'ok', icon: Sparkles },
  ligacao: { label: 'Pediu ligação', cls: 'warn', icon: Phone },
  duvida: { label: 'Dúvida', cls: 'cool', icon: MessageCircle },
  sem_interesse: { label: 'Não quer', cls: 'bad', icon: X },
  neutro: { label: 'Respondeu', cls: '', icon: MessageCircle },
};
export { INTENT };

/* Sugestões tiradas das suas campanhas; sem campanha, o nicho e as cidades do plano */
const PLANO = ['Goiânia', 'Aparecida de Goiânia', 'Anápolis', 'Senador Canedo'].map((c) => `Móveis planejados em ${c}`);
export function sugestoes(campanhas = []) {
  const l = campanhas.filter((c) => c.status === 'running').flatMap((c) => (c.cidades?.length ? c.cidades : [c.city]).filter(Boolean).map((x) => `${c.category || c.name} em ${x}`));
  return [...new Set([...l, ...PLANO])].slice(0, 4);
}
/* A mesma frase repetida pelo mesmo robô vira uma linha só */
export function agrupar(atividade = []) {
  const m = new Map();
  for (const a of atividade) { const k = `${a.bot}|${a.text}`, x = m.get(k); if (x) x.n++; else m.set(k, { ...a, n: 1 }); }
  return [...m.values()].slice(0, 12);
}
const PORCENTAGEM_MIN = 20;

function Command() {
  const campanhas = useStore((s) => s.campaigns) || [];
  const [q, setQ] = useState('');
  const [step, setStep] = useState(-1);
  const run = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    // Vai para a fila: o Claude interpreta o pedido, cria a campanha e dispara o Caçador
    actions.request('busca', [], { texto: q.trim() }).then(() => {
      setStep(0);
      toast(`Pedido na fila do Claude. Diga a ele: "${PHRASE}"`);
    }, (er) => toast(er.message));
  };
  return (
    <section className="card cmd" aria-labelledby="cmd-h">
      <span className="cmd-orb" />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="cmd-h" style={{ margin: 0, font: '600 16px var(--f-display)', display: 'flex', gap: 10, alignItems: 'center' }}><Wand2 size={18} color="var(--green)" />Reunião da manhã</h2>
        <span className="label">Diga ao time o que buscar</span>
      </div>
      <form onSubmit={run}>
        <Sparkles size={18} />
        <input id="cmd" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pedido para o time" placeholder="Ex.: móveis planejados em Anápolis sem site" />
        <button className="btn btn-primary" type="submit"><Zap size={15} />Mandar para a fila</button>
      </form>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {sugestoes(campanhas).map((s) => <button key={s} type="button" className="chip" onClick={() => setQ(s)}>{s}</button>)}
      </div>
      {step >= 0 && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Na fila. O Claude vai criar a campanha, rodar o Caçador e analisar as empresas quando você disser “{PHRASE}”.</p>}
    </section>
  );
}

export default function Hoje() {
  const app = useApp();
  const leads = useStore((s) => s.leads);
  const conversations = useStore((s) => s.conversations);
  const control = useStore((s) => s.control);
  const activity = useStore((s) => s.activity);
  const bots = useStore((s) => s.bots);
  const approvals = useStore((s) => s.approvals);
  const sent = useStore((s) => s.sentToday);
  const daily = useStore((s) => s.settings.limits.daily);

  const requests = useStore((s) => s.requests) || [], retornos = useStore((s) => s.retornos) || [], presentes = useStore((s) => s.presentes) || [], propostas = useStore((s) => s.propostas) || [], comprovantes = useStore((s) => s.comprovantes) || [], cobrancas = useStore((s) => s.cobrancas) || [];
  const backup = useStore((s) => s.backup), live = useStore((s) => s.session?.mode === 'api'), whatsapp = useStore((s) => s.settings.whatsapp);
  const [msg, setMsg] = useState(null);
  const agora = Date.now();

  const queue = useMemo(() => Object.entries(conversations)
    .filter(([id, m]) => esperando(m, control[id]))
    .map(([id, m]) => ({ lead: leads.find((l) => l.id === +id), msg: m.filter((x) => !x.sys).at(-1) }))
    .filter((x) => x.lead)
    .sort((a, b) => (PESO_INTENCAO[a.msg.intent] ?? 3) - (PESO_INTENCAO[b.msg.intent] ?? 3) || b.msg.at - a.msg.at), [conversations, control, leads]);

  const counts = STAGES.map((s) => ({ ...s, n: leads.filter((l) => l.stage === s.id && !l.foraDoNicho).length }));
  const maxN = Math.max(1, ...counts.map((c) => c.n));
  const abertas = propostas.filter((p) => p.status === 'enviada');
  const abordados = leads.filter((l) => l.lastContactAt), responderam = abordados.filter((l) => l.lastReplyAt);
  const semana = Object.values(conversations).filter((m) => m.some((x) => x.t === 'in' && x.at > agora - 7 * 864e5)).length;

  // O título sai do que está parado, não de uma frase fixa
  const pedidos = requests.filter((r) => r.status === 'pending' && r.createdAt < agora - 2 * 864e5).length;
  const vencidos = retornos.filter((r) => !r.auto && r.due < agora && leads.some((l) => l.id === r.lead));
  const semResposta = presentes.filter((p) => p.aberturas > 0 && leads.some((l) => l.id === p.lead && l.stage === 'opened'));
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const pagos = comprovantes.filter((x) => cobrancas.some((c) => c.id === x.cobranca && c.status === 'aberta'));
  const pend = [
    pagos.length && { t: pl(pagos.length, 'comprovante para conferir', 'comprovantes para conferir'), href: `#clientes-${pagos[0].lead}` },
    queue.length && { t: pl(queue.length, 'resposta esperando', 'respostas esperando'), href: '#conversas' },
    vencidos.length && { t: pl(vencidos.length, 'retorno vencido', 'retornos vencidos'), href: '#ligar' },
    semResposta.length && { t: pl(semResposta.length, 'presente aberto sem resposta', 'presentes abertos sem resposta'), href: '#leads-opened' },
    pedidos && { t: `${pl(pedidos, 'pedido parado', 'pedidos parados')} na fila do Claude`, href: '#hoje' },
  ].filter(Boolean);
  const alertas = live ? [
    whatsapp?.pausado && { t: `Envios pausados. ${whatsapp.pausado}`, href: '#config-whatsapp', b: 'Resolver' },
    !backup ? { t: 'O backup diário ainda não rodou.', href: '#config-dados', b: 'Ver' } : !backup.ok || backup.em < agora - 36 * 36e5 ? { t: 'O último backup falhou ou está atrasado.', href: '#config-dados', b: 'Ver' } : !backup.fora ? { t: 'O backup está só dentro da VPS.', href: '#config-dados', b: 'Ver' } : null,
  ].filter(Boolean) : [];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div className="page">
      <div className="page-h">
        <div>
          <h1>{greet}, David. {pend.length ? <strong>{pend[0].t}.</strong> : <strong>Nada atrasado.</strong>}</h1>
          <p>{pend.length > 1 ? <>Também: {pend.slice(1).map((x, i) => <React.Fragment key={x.t}>{i > 0 && ', '}<a className="link" href={x.href}>{x.t}</a></React.Fragment>)}.</> : `${pl(sent, 'mensagem enviada', 'mensagens enviadas')} hoje.`}</p>
        </div>
        <div className="page-actions"><a className="btn btn-primary" href="#ligar"><Phone size={15} />Ligar agora</a></div>
      </div>
      {alertas.map((x) => <p className="aviso linha" key={x.t}>{x.t} <a className="link" href={x.href}>{x.b}</a></p>)}

      <motion.div className="kpis" variants={listAnim} initial="hidden" animate="show">
        {[
          { label: 'Mensagens hoje', v: sent, sub: `de ${daily} permitidas`, icon: Send },
          { label: 'Responderam', v: responderam.length, sub: abordados.length >= PORCENTAGEM_MIN ? `${Math.round((responderam.length / abordados.length) * 100)}% de ${abordados.length} abordagens` : `de ${pl(abordados.length, 'abordagem', 'abordagens')}`, icon: MessageCircle },
          { label: 'Conversas na semana', v: semana, sub: queue.length ? pl(queue.length, 'espera você', 'esperam você') : 'nenhuma esperando', icon: Inbox },
          { label: 'Propostas abertas', v: abertas.reduce((t, p) => t + p.valores.implantacao, 0), f: (x) => reais(Math.round(x)), sub: `${pl(abertas.length, 'empresa', 'empresas')}, só a implantação`, icon: Target },
        ].map((k) => (
          <motion.div key={k.label} className="card kpi" variants={itemAnim}>
            <div className="kpi-top"><span className="label">{k.label}</span><span className="kpi-ic"><k.icon size={16} /></span></div>
            <strong><CountUp to={k.v} format={k.f} /></strong>
            <small>{k.sub}</small>
          </motion.div>
        ))}
      </motion.div>

      <div className="today">
        <div className="col">
          <section className="card">
            <div className="card-h"><h2><Inbox size={17} />Precisa de você {queue.length > 0 && <span className="badge">{queue.length}</span>}</h2><a className="link" href="#conversas">Abrir conversas <ArrowRight size={13} /></a></div>
            {queue.length === 0 ? (
              <Empty icon={<CheckCircle2 size={22} />} title="Ninguém esperando por você">Quando alguém responder, a conversa aparece aqui, com quem quer no topo.</Empty>
            ) : (
              <motion.div variants={listAnim} initial="hidden" animate="show">
                <AnimatePresence>
                  {queue.map(({ lead, msg }) => {
                    const it = INTENT[msg.intent] || INTENT.neutro, sug = respostaPronta(msg.intent, lead, msg.text);
                    return (
                      <motion.article key={lead.id} className="q" variants={itemAnim} exit={{ opacity: 0, x: 30, transition: { duration: 0.25 } }} layout>
                        <Avatar name={lead.name} foto={fotoDe(lead)} />
                        <div className="q-who">
                          <b>{lead.name}</b>
                          <span className="q-meta">{lead.contact} <span className={`pill ${it.cls}`}><it.icon />{it.label}</span></span>
                          <blockquote>“{msg.text}”</blockquote>
                          {sug && <div className="ai-sug"><Sparkles size={15} /><span><b>Resposta do plano:</b> {sug}</span></div>}
                        </div>
                        <div className="q-acts">
                          <time>{ago(msg.at)}</time>
                          <a className="btn btn-primary btn-sm" href={`#conversas-${lead.id}`} >Responder</a>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => app.openLead(lead.id)}>Ver lead</button>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            )}
          </section>

          <Command />
          <ClaudeQueue />

          <section className="card">
            <div className="card-h"><h2><Zap size={17} />O que aconteceu</h2><a className="link" href="#robos">Time de robôs <ArrowRight size={13} /></a></div>
            <motion.ul className="feed" variants={listAnim} initial="hidden" animate="show">
              {agrupar(activity).map((a, i) => {
                // Presentes e atividades antigas podem não pertencer a um robô cadastrado.
                const b = bots.find((x) => x.id === a.bot) || { name: a.bot === 'presente' ? 'Presente' : 'Radar', color: 'var(--green)' };
                const Icon = BOT_ICON[a.bot] || Radar;
                return (
                  <motion.li key={a.id ?? `${a.bot}-${a.at}-${i}`} variants={itemAnim}>
                    <span className="bot-ic" style={{ background: b.color }}><Icon size={15} /></span>
                    <p><b>{b.name}</b> {a.text}{a.n > 1 && <span className="pill">{a.n}×</span>}</p>
                    <time>{ago(a.at)}</time>
                  </motion.li>
                );
              })}
            </motion.ul>
          </section>
        </div>

        <div className="col">
          <section className="card">
            <div className="card-h"><h2><Repeat size={17} />Próximos passos</h2><a className="link" href="#ligar">Ligar agora <ArrowRight size={13} /></a></div>
            {retornos.length === 0 ? <Empty icon={<Repeat size={22} />} title="Nada programado">Os retornos aparecem aqui depois da primeira mensagem ou ligação.</Empty> : (
              <ul className="rows">
                {retornos.map((r) => ({ r, l: leads.find((x) => x.id === r.lead) })).filter((x) => x.l).slice(0, 6).map(({ r, l }) => (
                  <li key={r.id}>
                    <button type="button" className="grow linha-lead" onClick={() => app.openLead(l.id)}><b>{l.name}</b><small>{r.tipo === 'ligar' ? 'Ligar' : r.tipo === 'proposta' ? 'Gerar proposta' : r.modelo === 'dia5' ? 'Último contato' : 'Retorno no WhatsApp'}, {quando(r.due)}</small></button>
                    {!r.auto && r.tipo === 'whatsapp' ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMsg({ lead: l, r })}>Mandar</button> : <span className={`pill ${r.auto ? 'cool' : 'warn'}`}>{r.auto ? 'Robô' : 'Você'}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-h"><h2><PenLine size={17} />Aprovar antes de enviar {approvals.length > 0 && <span className="pill warn">{approvals.length}</span>}</h2>{approvals.length > 1 && <button type="button" className="btn btn-primary btn-sm" onClick={() => { approvals.forEach((a) => actions.approve(a.lead, document.getElementById(`apv-${a.lead}`)?.value)); toast(`${approvals.length} mensagens na fila de envio`); }}><Check size={14} />Aprovar todas</button>}</div>
            {approvals.length === 0 ? (
              <Empty icon={<Check size={22} />} title="Tudo aprovado">O Redator manda para revisão as mensagens em que fica em dúvida.</Empty>
            ) : (
              <ul className="rows">
                <AnimatePresence>
                  {approvals.map((a) => {
                    const l = leads.find((x) => x.id === a.lead);
                    if (!l) return null;
                    const msg = a.text || '';
                    return (
                      <motion.li key={a.lead} layout exit={{ opacity: 0, height: 0 }} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Avatar name={l.name} size="sm" /><b style={{ fontWeight: 600 }}>{l.name}</b></div>
                        <textarea className="textarea msg-box" style={{ fontSize: 12.5, minHeight: 92 }} defaultValue={msg} id={`apv-${a.lead}`} aria-label={`Mensagem para ${l.name}`} />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => { actions.approve(l.id, document.getElementById(`apv-${a.lead}`)?.value); toast('Na fila de envio, no ritmo seguro'); }}><Check size={14} />Aprovar</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => app.openLead(l.id)}>Ver lead</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { actions.rejectApproval(l.id); toast('Mensagem descartada'); }}>Descartar</button>
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-h"><h2><Target size={17} />Funil agora</h2><a className="link" href="#funil">Abrir <ArrowRight size={13} /></a></div>
            <div className="funnel-mini">
              {counts.map((c, i) => (
                <div className="funnel-row" key={c.id}>
                  <span className="muted">{c.name}</span>
                  <div className="bar"><motion.i style={{ background: c.color }} initial={{ width: 0 }} animate={{ width: `${(c.n / maxN) * 100}%` }} transition={{ delay: 0.1 + i * 0.06, duration: 0.8, ease }} /></div>
                  <b className="tnum" style={{ textAlign: 'right' }}>{c.n}</b>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      <Mensagem lead={msg?.lead} open={!!msg} inicial={msg?.r.modelo} retorno={msg?.r.id} onClose={() => setMsg(null)} />
    </div>
  );
}
