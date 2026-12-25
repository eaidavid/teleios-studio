// Aba Negócio: a oferta Vitrine com preço, o que foi achado neste lead e o próximo passo com botão.
import React from 'react';
import { Check, FileText, Gift, MessageCircle } from 'lucide-react';
import { useStore } from '../data/store';
import { ESCOPO, OFERTA, problemas, reais } from '../data/comercial';

export default function BusinessLead({ lead, venda, onProposta, onMensagem, onPresente, pedido }) {
  const v = useStore((s) => s.settings.vitrine) || OFERTA;
  const p = problemas(lead).slice(0, 3), presente = useStore((s) => s.presentes.find((x) => x.lead === lead.id));
  const passo = lead.blocked || lead.stage === 'lost' ? null
    : ['qual', 'prop', 'won'].includes(lead.stage) ? null
      : !lead.presente ? { t: pedido ? 'O presente está na fila do Claude' : 'Criar o presente', d: pedido ? 'Diga a ele: “Faz os pedidos do Radar”.' : 'É ele que abre a conversa.', bt: !pedido && <button type="button" className="btn btn-primary" onClick={onPresente}><Gift size={15} />Criar presente</button> }
        : !lead.lastContactAt ? { t: 'Mandar a 1ª mensagem', d: 'Curta, sem link. O presente vai depois do “pode”.', bt: <button type="button" className="btn btn-primary" onClick={() => onMensagem({ inicial: 'primeira' })}><MessageCircle size={15} />Mandar mensagem</button> }
          : lead.stage === 'accepted' && !lead.presenteEnviado ? { t: 'Mandar o presente', d: 'A loja aceitou receber.', bt: <button type="button" className="btn btn-primary" onClick={() => onMensagem({ inicial: 'presente' })}><Gift size={15} />Mandar o link</button> }
            : presente?.aberturas ? { t: 'Abriu o presente. Hora de propor.', d: `${presente.aberturas} ${presente.aberturas === 1 ? 'abertura' : 'aberturas'}.`, bt: <button type="button" className="btn btn-primary" onClick={onProposta}><FileText size={15} />Gerar proposta</button> }
              : { t: 'Esperar a resposta', d: 'O retorno já está programado.' };
  return (
    <div className="negocio">
      {passo && <section className="bloco destaque"><div><span className="label">Próximo passo</span><h3>{passo.t}</h3><p className="muted">{passo.d}</p></div>{passo.bt}</section>}
      {['qual', 'prop', 'won'].includes(lead.stage) && <section className="bloco"><h3>Venda</h3>{venda}</section>}
      <section className="bloco"><h3>O que achamos nesta loja</h3>
        {p.length ? <ol className="achados">{p.map((x) => <li key={x.id}>{x.texto}</li>)}</ol> : <p className="muted">Nada confirmado ainda. Investigue a empresa na aba Inteligência ou anote o que você viu no Google.</p>}</section>
      <section className="bloco"><div className="bloco-h"><h3>{OFERTA.nome}</h3><span className="preco-v"><strong>{reais(v.implantacao)}</strong> + {reais(v.mensalidade)}/mês</span></div>
        <p className="muted">Ou {OFERTA.parcelas}× {reais(v.valorParcela)}. No ar em {OFERTA.prazoDias} dias úteis, contrato de {OFERTA.vigenciaMeses} meses.</p>
        <ul className="limpa">{ESCOPO.map((e) => <li key={e.parte}><Check size={14} /><span><b>{e.parte}.</b> {e.uma}</span></li>)}</ul></section>
    </div>
  );
}
