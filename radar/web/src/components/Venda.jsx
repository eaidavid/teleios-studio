// Peças da venda usadas na ficha, no Funil e em Ligar agora: mensagem pronta, resultado da ligação,
// motivo da perda, proposta e cobrança.
import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, FileText, MessageCircle, Phone, QrCode, ReceiptText, Send, Smartphone } from 'lucide-react';
import { actions, useStore } from '../data/store';
import { MODELOS, MOTIVOS, OFERTA, RESULTADOS, preencher, problemas, reais, dataBR, nomeLoja } from '../data/comercial';
import { Modal, Select, ago, confirmar, quando, toast } from './ui';

export const foneBR = (f) => { const d = String(f || '').replace(/\D/g, '').replace(/^0+/, ''); return d.length === 10 || d.length === 11 ? `55${d}` : d; };
export const copiar = (t, ok = 'Copiado') => navigator.clipboard?.writeText(t).then(() => toast(ok), () => toast('Não foi possível copiar'));
const falha = (e) => toast(e.message);

/* Etapa Perdidas: o motivo é obrigatório */
export function Perder({ leads, onClose, onDone, titulo = 'Por que perdeu?' }) {
  const [motivo, setMotivo] = useState(null), [nota, setNota] = useState('');
  const aberto = !!leads?.length;
  useEffect(() => { if (aberto) { setMotivo(null); setNota(''); } }, [aberto]);
  const salvar = () => { if (onDone) onDone({ motivo, nota }); else { actions.moveLeads(leads, 'lost', { motivo, nota }); toast(leads.length > 1 ? `${leads.length} marcadas como perdidas` : 'Marcada como perdida'); } onClose(); };
  return (
    <Modal open={aberto} onClose={onClose} title={titulo} footer={<><button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button><button type="button" className="btn btn-primary" disabled={!motivo} onClick={salvar}>Salvar motivo</button></>}>
      <div className="escolhas" role="radiogroup" aria-label="Motivo da perda">{MOTIVOS.map((m) => <button type="button" key={m.id} role="radio" aria-checked={motivo === m.id} className={motivo === m.id ? 'on' : ''} onClick={() => setMotivo(m.id)}>{m.label}</button>)}</div>
      <label className="field"><span>Detalhe (opcional)</span><textarea className="textarea" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: falou que volta a ver isso em março" /></label>
      <p className="faint" style={{ margin: 0 }}>Os retornos programados param e ninguém recebe mais mensagem.</p>
    </Modal>
  );
}

/* Resultado da ligação em 1 toque; cada um agenda o próximo passo */
export function Resultado({ lead, onDone }) {
  const [busy, setBusy] = useState(false), [perder, setPerder] = useState(false);
  const salvar = async (resultado, extra = {}) => {
    setBusy(true);
    try {
      const r = await actions.servidor(`/leads/${lead.id}/ligacao`, { resultado, ...extra });
      toast(r.proximo ? `Registrado. ${RESULTADOS.find((x) => x.id === resultado).passo}${['ligar'].includes(r.proximo.tipo) ? ` (${quando(r.proximo.due)})` : ''}.` : 'Registrado em Perdidas');
      onDone?.(resultado, r.proximo);
    } catch (e) { falha(e); }
    setBusy(false);
  };
  return (
    <>
      <div className="resultado" role="group" aria-label="Resultado da ligação">{RESULTADOS.map((r) => <button type="button" key={r.id} disabled={busy} className={r.bom ? 'bom' : r.ruim ? 'ruim' : ''} onClick={() => (r.id === 'nao_quer' ? setPerder(true) : salvar(r.id))}><b>{r.label}</b><small>{r.passo}</small></button>)}</div>
      <Perder leads={perder ? [lead.id] : null} titulo="Por que não quer?" onClose={() => setPerder(false)} onDone={(m) => salvar('nao_quer', m)} />
    </>
  );
}

/* Mensagem do plano, já preenchida. Pelo Radar sai com ritmo; pelo celular abre o WhatsApp e registra. */
export function Mensagem({ lead, open, onClose, inicial, retorno, onDone, pronto }) {
  const conv = useStore((s) => s.conversations[lead?.id]), wa = useStore((s) => s.wa?.state);
  const primeira = lead && !lead.lastContactAt && !lead.lastReplyAt;
  const [m, setM] = useState('primeira'), [texto, setTexto] = useState(''), [versao, setVersao] = useState(null), [busy, setBusy] = useState(false);
  const usar = async (id) => {
    setM(id); setVersao(null);
    if (id === 'primeira') { try { const p = await actions.primeira(lead.id); setTexto(p.texto); setVersao(p.versao); return; } catch { /* sem servidor ou Redator pausado: usa a versão A */ } }
    setTexto(preencher(MODELOS.find((x) => x.id === id).texto, lead));
  };
  useEffect(() => { if (open && lead && pronto) { setM('cobranca'); setVersao(null); setTexto(pronto); } else if (open && lead) usar(inicial || (primeira ? 'primeira' : conv?.at(-1)?.t === 'in' ? (lead.presente ? 'presente' : 'respondeu') : 'abriu')); }, [open, lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lead) return null;
  const semLink = m === 'presente' && !lead.presente;
  const mandar = async (via) => {
    if (via === 'celular') window.open(`https://wa.me/${foneBR(lead.phone)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    setBusy(true);
    try {
      if (via === 'celular' && !(await confirmar('O WhatsApp abriu com a mensagem pronta. Você mandou?', { sim: 'Mandei' }))) { setBusy(false); return; }
      const r = await actions.servidor(`/leads/${lead.id}/mensagem`, { texto, via, modelo: m, versao, retorno });
      toast(r.destino === 'fila' ? (r.whatsapp === 'open' ? 'Na fila. Sai no ritmo seguro, no seu horário.' : 'Na fila, mas o WhatsApp está desconectado.') : r.destino === 'registrada' ? 'Registrada. O Radar vai te lembrar do retorno.' : 'Enviada');
      onDone?.(); onClose();
    } catch (e) { falha(e); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={`WhatsApp · ${nomeLoja(lead)}`}
      footer={<><button type="button" className="btn btn-ghost" disabled={busy || !texto.trim() || semLink} onClick={() => mandar('celular')}><Smartphone size={15} />Pelo celular</button><button type="button" className="btn btn-primary" disabled={busy || !texto.trim() || semLink || (!primeira && wa !== 'open')} onClick={() => mandar('radar')}><Send size={15} />{primeira ? 'Pôr na fila' : 'Enviar pelo Radar'}</button></>}>
      {!pronto && <div className="field"><span>Momento</span><Select id="msg-modelo" label="Momento da conversa" value={m} onChange={usar} options={MODELOS.filter((x) => x.versao !== 'B').map((x) => ({ value: x.id, label: x.quando }))} /></div>}
      <label className="field"><span>Mensagem{versao ? ` · versão ${versao}` : ''}</span><textarea className="textarea" style={{ minHeight: 130 }} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      {semLink && <p className="aviso">Esse lead ainda não tem presente. Crie o presente antes de mandar o link.</p>}
      {lead.instagramFonte === 'busca' && m === 'respondeu' && <p className="aviso">O Instagram veio de uma busca. Confira se é o perfil certo.</p>}
      {primeira && m === 'primeira' && <p className="faint" style={{ margin: 0 }}>Se não responderem, o robô volta no dia 2 e pela última vez no dia 5.</p>}
      {!primeira && wa !== 'open' && <p className="faint" style={{ margin: 0 }}>O WhatsApp do Radar está desconectado. Dá para mandar pelo celular.</p>}
    </Modal>
  );
}

/* Proposta Vitrine: você confere os 3 problemas antes de o cliente ver */
export function Proposta({ lead, open, onClose }) {
  const [itens, setItens] = useState(['', '', '']), [lanc, setLanc] = useState(false), [busy, setBusy] = useState(false), [feita, setFeita] = useState(null);
  const v = useStore((s) => s.settings.vitrine) || OFERTA;
  useEffect(() => { if (open && lead) { const p = problemas(lead).map((x) => x.texto); setItens([0, 1, 2].map((i) => p[i] || '')); setLanc(false); setFeita(null); } }, [open, lead?.id]);
  if (!lead) return null;
  const gerar = async () => { setBusy(true); try { setFeita(await actions.servidor(`/leads/${lead.id}/proposta`, { problemas: itens.filter((x) => x.trim()), lancamento: lanc })); } catch (e) { falha(e); } setBusy(false); };
  return (
    <Modal open={open} onClose={onClose} title={feita ? 'Proposta pronta' : 'Gerar proposta Vitrine'}
      footer={feita ? <><a className="btn btn-ghost" href={feita.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Abrir</a><button type="button" className="btn btn-primary" onClick={() => copiar(feita.url, 'Link copiado')}><Copy size={15} />Copiar link</button></> : <><button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button><button type="button" className="btn btn-primary" disabled={busy} onClick={gerar}><FileText size={15} />Gerar proposta</button></>}>
      {feita ? <p style={{ margin: 0 }}>Vale até {dataBR(feita.expira)}. Quando {nomeLoja(lead)} aceitar, o contrato fica registrado e a ficha de cliente é criada.</p> : <>
        <div className="field"><span>O que a gente viu (aparece na proposta)</span>{itens.map((x, i) => <input key={i} className="input" value={x} maxLength={240} onChange={(e) => setItens(itens.map((y, k) => (k === i ? e.target.value : y)))} placeholder={i ? 'Outro problema real que você conferiu' : 'Ex.: o perfil do Google não leva para nenhum site'} aria-label={`Problema ${i + 1}`} />)}<small>Só escreva o que você conferiu. O cliente vai checar.</small></div>
        <div className="escolhas" role="radiogroup" aria-label="Preço"><button type="button" role="radio" aria-checked={!lanc} className={!lanc ? 'on' : ''} onClick={() => setLanc(false)}>{reais(v.implantacao)} ou {OFERTA.parcelas}× {reais(v.valorParcela)}<small>+ {reais(v.mensalidade)} por mês</small></button><button type="button" role="radio" aria-checked={lanc} className={lanc ? 'on' : ''} onClick={() => setLanc(true)}>{reais(v.implantacaoLancamento)} de lançamento<small>3 primeiros clientes, em troca de depoimento</small></button></div>
      </>}
    </Modal>
  );
}

/* Situação da venda dentro da ficha */
export function Venda({ lead, onProposta }) {
  const propostas = useStore((s) => s.propostas), cobrancas = useStore((s) => s.cobrancas), cliente = useStore((s) => s.clientes.find((c) => c.lead === lead.id));
  const p = propostas.find((x) => x.lead === lead.id && x.status !== 'cancelada'), cs = cobrancas.filter((c) => c.lead === lead.id);
  if (!p) return <button type="button" className="btn btn-primary" onClick={onProposta}><FileText size={15} />Gerar proposta Vitrine</button>;
  const ST = { enviada: ['cool', p.aberturas ? `Aberta ${p.aberturas}×` : 'Não abriu ainda'], vencida: ['warn', 'Venceu'], aceita: ['ok', 'Aceita'] }[p.status];
  return (
    <div className="linhas">
      <div><FileText size={16} /><span><b>Proposta de {dataBR(p.criada)}</b><small>{reais(p.valores.implantacao)} + {reais(p.valores.mensalidade)} por mês{p.status === 'enviada' ? ` · vale até ${dataBR(p.expira)}` : ''}</small></span><span className={`pill ${ST[0]}`}>{ST[1]}</span><button type="button" className="btn-icon sm" aria-label="Copiar link da proposta" onClick={() => copiar(p.url, 'Link copiado')}><Copy size={13} /></button></div>
      {cliente?.contrato && <div><FileText size={16} /><span><b>Contrato registrado</b><small>Com data, hora, documento e IP do aceite</small></span><a className="link" href={cliente.contrato} target="_blank" rel="noopener noreferrer">Abrir <ExternalLink size={12} /></a></div>}
      {cs.map((c) => <Cobranca key={c.id} c={c} />)}
      {['vencida', 'enviada'].includes(p.status) && <button type="button" className="btn btn-ghost btn-sm" onClick={onProposta}>Gerar outra proposta</button>}
      {p.status === 'aceita' && !cs.length && <GerarCobranca lead={lead.id} tipo="implantacao" label="Gerar cobrança da implantação" />}
      {cliente && <a className="btn btn-ghost btn-sm" href={`#clientes-${lead.id}`}>Abrir ficha de cliente</a>}
    </div>
  );
}
export function GerarCobranca({ lead, tipo, label, className = 'btn btn-primary btn-sm' }) {
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const r = await actions.servidor(`/leads/${lead}/cobranca`, { tipo }); if (r.assinatura) toast('Mensalidade recorrente criada na plataforma'); else { await copiar(r.url, 'Cobrança gerada. O link foi copiado.'); } } catch (e) { falha(e); } setBusy(false); };
  return <button type="button" className={className} disabled={busy} onClick={go}><QrCode size={14} />{label}</button>;
}
export function Cobranca({ c }) {
  const lead = useStore((s) => s.leads.find((l) => l.id === c.lead)), todos = useStore((s) => s.comprovantes), comps = (todos || []).filter((x) => x.cobranca === c.id), [mandar, setMandar] = useState(false);
  const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10), atrasada = c.status === 'aberta' && c.vence < hoje;
  const paga = async (v) => { try { await actions.servidor(`/cobrancas/${c.id}/paga`, { paga: v }); toast(v ? 'Marcada como paga' : 'Voltou para em aberto'); } catch (e) { falha(e); } };
  return (
    <>
    <div><QrCode size={16} /><span><b>{reais(c.valor)}</b><small>{c.descricao} · {c.status === 'paga' ? `paga em ${dataBR(c.pagaEm)}` : `vence ${dataBR(c.vence)}`}</small></span>
      <span className={`pill ${c.status === 'paga' ? 'ok' : atrasada ? 'bad' : 'cool'}`}>{c.status === 'paga' ? 'Paga' : atrasada ? 'Atrasada' : 'Em aberto'}</span>
      <button type="button" className="btn-icon sm" aria-label="Copiar link de pagamento" onClick={() => copiar(c.url, 'Link copiado')}><Copy size={13} /></button>
      {c.provedor === 'pix' && <button type="button" className="link" onClick={() => paga(c.status !== 'paga')}>{c.status === 'paga' ? 'Desfazer' : 'Recebi'}</button>}</div>
    {c.status === 'aberta' && c.provedor === 'pix' && lead && <div className="cob-acao"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setMandar(true)}><Send size={14} />Mandar o Pix no WhatsApp</button></div>}
    {comps.map((x) => <div key={x.id} className="comprovante"><ReceiptText size={16} /><span><b>{x.situacao === 'novo' ? 'Arquivo recebido' : x.situacao === 'confere' ? 'Os dados conferem' : 'Não confere'}</b><small>{x.situacao === 'novo' ? 'Na fila do Claude para ler' : x.situacao === 'confere' ? (c.status === 'paga' ? 'Pagamento confirmado por você' : 'Veja no extrato se caiu e toque em Recebi') : `${x.avisos.join('. ')}.`}</small></span><span className={`pill ${x.situacao === 'confere' ? 'ok' : x.situacao === 'diverge' ? 'bad' : 'cool'}`}>{ago(x.at)}</span><a className="link" href={`/api/comprovantes/${x.id}/arquivo`} target="_blank" rel="noopener noreferrer">Ver</a></div>)}
    <Mensagem lead={lead} open={mandar} onClose={() => setMandar(false)} pronto={`Segue o Pix: ${c.descricao}, ${reais(c.valor)}.\n${c.url}\n\nDepois de pagar, me manda o comprovante por aqui?`} />
    </>
  );
}
export const Ligar = ({ lead, className = 'btn btn-ghost', children = 'Ligar', onClick }) => (lead.phone && !lead.blocked
  ? <a className={className} href={`tel:+${foneBR(lead.phone)}`} onClick={onClick}><Phone size={15} />{children}</a>
  : <button type="button" className={className} disabled title={lead.blocked || 'Sem telefone'}><Phone size={15} />{children}</button>);
export const IconeWhats = MessageCircle;
