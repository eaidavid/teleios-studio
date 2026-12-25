// Clientes Vitrine: implantação em 7 dias úteis, cobrança, relatório do dia 5 e renovação.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, HandCoins, Users } from 'lucide-react';
import { actions, useStore } from '../data/store';
import { CHECKLIST, OFERTA, agoraBR, dataBR, podeIniciar, reais, somaDias, somaMeses, somaUteis } from '../data/comercial';
import { fotoDe } from '../data/leadView';
import { useApp } from '../App';
import { Cobranca, GerarCobranca, Ligar } from '../components/Venda';
import { Avatar, Empty, Select, confirmar, toast } from '../components/ui';

const mesNome = (m) => { const t = new Date(`${m}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }); return t[0].toUpperCase() + t.slice(1); };
/* Prazo de cada passo, em dias úteis a partir do início */
export const prazoPasso = (inicio, fase) => (inicio && fase ? (fase === 1 ? inicio : somaUteis(inicio, fase - 1)) : null);
export function situacao(c, cobrancas, hoje = agoraBR().dia) {
  const atrasadas = cobrancas.filter((x) => x.lead === c.lead && x.status === 'aberta' && x.vence < hoje);
  const prox = CHECKLIST.find((p) => !c.feitos[p.id]);
  const entrega = c.inicio && !c.entregue ? prazoPasso(c.inicio, OFERTA.prazoDias) : null;
  const mes = hoje.slice(0, 7), devendo = c.status === 'ativo' && c.entregue && c.entregue.slice(0, 7) < mes && Number(hoje.slice(8)) >= 5 && !c.relatorios[mes];
  return { atrasadas, prox, entrega, entregaAtrasada: !!entrega && entrega < hoje, relatorio: devendo ? mes : null, renova: c.status !== 'encerrado' && !!c.renovacao && c.renovacao <= somaDias(hoje, 30) };
}
const avisar = (p) => p.catch((e) => toast(e.message));

function Ficha({ c, lead }) {
  const app = useApp();
  const cobrancas = useStore((s) => s.cobrancas), propostas = useStore((s) => s.propostas);
  const cs = cobrancas.filter((x) => x.lead === c.lead), prop = propostas.find((p) => p.lead === c.lead && p.status === 'aceita'), st = situacao(c, cobrancas), hoje = agoraBR().dia;
  const passo = (id, feito) => avisar(actions.servidor(`/clientes/${c.lead}/passo`, { passo: id, feito }));
  const mudar = (body, ok) => avisar(actions.servidor(`/clientes/${c.lead}`, body, 'PATCH').then(() => toast(ok)));
  const tem = (t) => cs.some((x) => x.tipo === t), paga = (t) => cs.some((x) => x.tipo === t && x.status === 'paga'), parcelado = cs.some((x) => x.tipo.startsWith('parcela'));
  const meses = c.entregue ? Array.from({ length: 6 }, (_, i) => somaMeses(`${c.entregue.slice(0, 7)}-01`, i + 1).slice(0, 7)).filter((m) => m <= hoje.slice(0, 7)) : [];
  return (
    <article className="cliente-ficha">
      <header className="card cliente-topo"><Avatar name={lead.name} foto={fotoDe(lead)} size="lg" /><div className="grow"><h2>{lead.name}</h2><p className="muted">{c.status === 'encerrado' ? 'Contrato encerrado' : c.entregue ? `No ar desde ${dataBR(c.entregue)}` : c.inicio ? `Entrega até ${dataBR(st.entrega)}` : 'Esperando entrada, acessos e fotos'}</p></div><div className="linha-bt"><Ligar lead={lead} className="btn btn-ghost btn-sm" /><button type="button" className="btn btn-ghost btn-sm" onClick={() => app.openLead(lead.id)}>Ficha do lead</button>{c.contrato && <a className="btn btn-ghost btn-sm" href={c.contrato} target="_blank" rel="noopener noreferrer">Contrato <ExternalLink size={13} /></a>}</div></header>
      <div className="cliente-col">
        <section className="card bloco"><div className="bloco-h"><h3>Implantação</h3><span className="faint">{CHECKLIST.filter((p) => c.feitos[p.id]).length} de {CHECKLIST.length}</span></div>
          {!podeIniciar(c.feitos) && <p className="aviso">O prazo de {OFERTA.prazoDias} dias úteis começa quando os 3 primeiros itens chegarem.</p>}
          <ul className="checklist">{CHECKLIST.map((p) => { const on = !!c.feitos[p.id], d = prazoPasso(c.inicio, p.fase); return <li key={p.id}><button type="button" role="checkbox" aria-checked={on} className={on ? 'on' : ''} onClick={() => passo(p.id, !on)}><span className={`cbx ${on ? 'on' : ''}`}>{on && <Check size={12} strokeWidth={3} />}</span><span><b>{p.t}</b>{p.x && <small>{p.x}</small>}</span>{d && !on && <span className={`pill ${d < hoje ? 'bad' : ''}`}>{dataBR(d).slice(0, 5)}</span>}</button></li>; })}</ul></section>
        <div className="col">
          <section className="card bloco"><h3>Cobrança</h3><div className="linhas">{cs.map((x) => <Cobranca key={x.id} c={x} />)}{!cs.length && <p className="muted">Nenhuma cobrança gerada.</p>}</div>
            {prop && c.status !== 'encerrado' && <div className="linha-bt">{!cs.length && <GerarCobranca lead={c.lead} tipo="implantacao" label="Cobrar a implantação" />}
              {paga('entrada') && !tem('entrega') && <GerarCobranca lead={c.lead} tipo="entrega" label="Cobrar a 2ª metade" />}{parcelado && !tem('parcela2') && <GerarCobranca lead={c.lead} tipo="parcela2" label="Gerar 2ª parcela" />}{parcelado && tem('parcela2') && !tem('parcela3') && <GerarCobranca lead={c.lead} tipo="parcela3" label="Gerar 3ª parcela" />}
              {c.entregue && !c.assinatura && <GerarCobranca lead={c.lead} tipo="mensalidade" label="Gerar mensalidade" className="btn btn-ghost btn-sm" />}</div>}
            {!prop && <p className="aviso">Este cliente entrou sem proposta aceita no Radar, então não tem contrato nem valor para cobrar por aqui.</p>}
            {c.assinatura && <p className="faint">Mensalidade recorrente ligada na plataforma.</p>}
            <div className="field"><span>Vencimento da mensalidade</span><Select id="cli-venc" label="Dia do vencimento" value={c.vencimento} options={Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: `Dia ${i + 1}` }))} onChange={(v) => mudar({ vencimento: v }, 'Vencimento atualizado')} disabled={c.assinatura} /></div></section>
          <section className="card bloco"><h3>Relatório do dia 5</h3>{meses.length ? <div className="linha-bt">{meses.map((m) => { const ok = !!c.relatorios[m]; return <button type="button" key={m} className={`chip ${ok ? 'on' : ''}`} aria-pressed={ok} onClick={() => mudar({ relatorio: m, enviado: !ok }, ok ? 'Desmarcado' : 'Relatório marcado como enviado')}>{ok && <Check size={13} />}{mesNome(m)}</button>; })}</div> : <p className="muted">O primeiro é no mês seguinte à entrega.</p>}</section>
          <section className="card bloco"><h3>Renovação</h3><p>{c.renovacao ? `${dataBR(c.renovacao)}${st.renova ? '. Hora da conversa de renovação, com os relatórios juntos.' : ''}` : 'A data aparece quando a implantação começar.'}</p>{c.status !== 'encerrado' && <div className="linha-bt">{c.renovacao && c.renovacao <= somaDias(hoje, 30) && <button type="button" className="btn btn-primary btn-sm" onClick={() => mudar({ renovar: true }, 'Renovado por mais 1 mês')}>Renovou por 1 mês</button>}<button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (await confirmar(`Encerrar o contrato de ${lead.name}? As cobranças já geradas continuam na lista.`, { sim: 'Encerrar', perigo: true })) mudar({ encerrar: true }, 'Contrato encerrado'); }}>Encerrar contrato</button></div>}</section>
        </div>
      </div>
    </article>
  );
}

export default function Clientes() {
  const app = useApp();
  const clientes = useStore((s) => s.clientes), leads = useStore((s) => s.leads), cobrancas = useStore((s) => s.cobrancas), propostas = useStore((s) => s.propostas);
  const [cur, setCur] = useState(+app.param || null);
  useEffect(() => { setCur(+app.param || null); }, [app.param]);
  const lista = clientes.map((c) => ({ c, lead: leads.find((l) => l.id === c.lead), st: situacao(c, cobrancas) })).filter((x) => x.lead);
  const aberto = lista.find((x) => x.c.lead === cur);
  if (aberto) return <div className="page"><a href="#clientes" className="back-link"><ArrowLeft size={14} />Clientes</a><Ficha key={cur} c={aberto.c} lead={aberto.lead} /></div>;
  const valor = (c) => propostas.find((p) => p.lead === c.lead && p.status === 'aceita')?.valores.mensalidade || 0;
  const ativos = lista.filter((x) => x.c.status === 'ativo');
  return (
    <div className="page">
      <div className="page-h"><div><h1><strong>Clientes</strong> <em>{lista.filter((x) => x.c.status !== 'encerrado').length}</em></h1><p>Da assinatura à renovação.</p></div></div>
      {!lista.length ? <div className="card"><Empty icon={<Users size={22} />} title="Nenhum cliente ainda" action={<a className="btn btn-primary btn-sm" href="#ligar">Ligar agora</a>}>Quando uma loja aceita a proposta, a ficha de cliente nasce sozinha.</Empty></div> : <>
        <div className="kpis tres">{[['Mensalidade dos ativos', reais(ativos.reduce((a, x) => a + valor(x.c), 0))], ['Com pagamento atrasado', lista.filter((x) => x.st.atrasadas.length).length], ['Renovam em 30 dias', lista.filter((x) => x.st.renova).length]].map(([t, v]) => <div key={t} className="card kpi"><span className="label">{t}</span><strong className="tnum">{v}</strong></div>)}</div>
        <div className="card lista-cli">{lista.map(({ c, lead, st }) => <a key={c.lead} href={`#clientes-${c.lead}`}><Avatar name={lead.name} foto={fotoDe(lead)} /><span className="grow"><b>{lead.name}</b><small>{c.status === 'encerrado' ? 'Encerrado' : c.entregue ? `Vence todo dia ${c.vencimento}` : `Falta: ${st.prox?.t || 'nada'}`}</small></span>{st.atrasadas.length > 0 && <span className="pill bad"><HandCoins />Atrasado</span>}{st.entregaAtrasada && <span className="pill bad">Entrega atrasada</span>}{st.relatorio && <span className="pill warn">Relatório</span>}{st.renova && <span className="pill warn">Renovação</span>}<span className={`pill ${c.status === 'ativo' ? 'ok' : c.status === 'encerrado' ? '' : 'cool'}`}>{{ ativo: 'Ativo', implantacao: 'Implantação', encerrado: 'Encerrado' }[c.status]}</span></a>)}</div>
      </>}
    </div>
  );
}
