// Páginas públicas da venda: proposta, contrato e pagamento. Pensadas para abrir no celular, pelo WhatsApp.
import { ESCOPO, FORA, OFERTA, dataBR, reais } from '../../web/src/data/comercial.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
:root{color-scheme:light;--papel:#f6f7f4;--folha:#fff;--tinta:#0b1210;--suave:#4c5955;--linha:#dfe4df;--verde:#007a56;--claro:#e3f3ec;--erro:#b3261e}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--papel);color:var(--tinta);font:17px/1.55 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
h1,h2,h3{font-family:Sora,Inter,system-ui,sans-serif;letter-spacing:-.03em;margin:0;text-wrap:balance}
h1{font-size:clamp(34px,8vw,60px);line-height:1.03;font-weight:700}h2{font-size:clamp(24px,5vw,34px);line-height:1.12;font-weight:600}
p{margin:0}main{max-width:820px;margin:0 auto;padding:28px 20px 80px}section{padding:44px 0;border-top:1px solid var(--linha)}section:first-of-type{border:0}
.topo{display:flex;justify-content:space-between;gap:12px;font-size:14px;color:var(--suave);margin-bottom:44px}.topo b{font:700 17px Sora,sans-serif;color:var(--tinta);letter-spacing:-.03em}.topo b i{color:var(--verde);font-style:normal}
.sub{color:var(--suave);font-size:19px;margin-top:18px;max-width:38em}
ol.viu{list-style:none;margin:24px 0 0;padding:0;counter-reset:n}ol.viu li{counter-increment:n;display:grid;grid-template-columns:44px 1fr;gap:14px;padding:18px 0;border-top:1px solid var(--linha);font-size:19px;line-height:1.4}ol.viu li::before{content:counter(n);font:700 30px/1 Sora,sans-serif;color:var(--verde)}
.parte{padding:20px 0;border-top:1px solid var(--linha);display:grid;gap:12px}.parte h3{font-size:18px}.parte div{display:grid;grid-template-columns:110px 1fr;gap:12px;font-size:16px}.parte div span{color:var(--suave);font-size:14px;padding-top:2px}
@media(min-width:720px){.parte{grid-template-columns:200px 1fr 1fr;gap:24px}.parte div{grid-template-columns:1fr;gap:4px;align-content:start}}
.preco{display:grid;gap:12px;margin-top:22px}@media(min-width:620px){.preco{grid-template-columns:1fr 1fr}}
.opcao{display:grid;gap:4px;padding:20px;border:2px solid var(--linha);border-radius:16px;background:var(--folha);cursor:pointer;position:relative}.opcao strong{font:700 30px/1.1 Sora,sans-serif;letter-spacing:-.03em}.opcao small{color:var(--suave);font-size:15px}
.opcao input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.opcao:has(input:checked){border-color:var(--verde);background:var(--claro)}.opcao:has(input:focus-visible){outline:3px solid var(--verde);outline-offset:3px}
.mes{margin-top:14px;padding:18px 20px;border-radius:16px;background:var(--tinta);color:#fff;display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}.mes strong{font:700 26px Sora,sans-serif}.mes span{color:#c3cfca;font-size:15px}
ul.fora{margin:18px 0 0;padding-left:20px;color:var(--suave)}ul.fora li{margin:8px 0}
form{display:grid;gap:16px;margin-top:22px}label.c{display:grid;gap:6px;font-size:15px;font-weight:600}label.c input{height:52px;padding:0 14px;border:1.5px solid #8b9792;border-radius:12px;background:var(--folha);font:400 17px Inter,sans-serif;color:var(--tinta)}label.c input:focus{outline:3px solid var(--verde);outline-offset:1px}
.ok{display:grid;grid-template-columns:28px 1fr;gap:10px;font-size:15.5px;align-items:start}.ok input{appearance:none;width:26px;height:26px;margin:0;border:2px solid #6c7974;border-radius:8px;background:var(--folha);display:grid;place-items:center;cursor:pointer}.ok input:checked{background:var(--verde);border-color:var(--verde)}.ok input:checked::after{content:'';width:7px;height:12px;border:solid #fff;border-width:0 3px 3px 0;transform:rotate(45deg) translate(-1px,-1px)}.ok input:focus-visible{outline:3px solid var(--verde);outline-offset:2px}
.bt{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 28px;border:0;border-radius:999px;background:var(--verde);color:#fff;font:600 18px Inter,sans-serif;text-decoration:none;cursor:pointer}.bt:disabled{opacity:.6;cursor:wait}.bt:focus-visible{outline:3px solid var(--tinta);outline-offset:3px}.bt.b{background:var(--tinta)}
.er{color:var(--erro);font-weight:600;font-size:15px}.cx{padding:22px;border-radius:16px;background:var(--claro);display:grid;gap:12px;justify-items:start}
details{margin-top:8px;border:1px solid var(--linha);border-radius:14px;background:var(--folha)}summary{padding:16px 18px;cursor:pointer;font-weight:600}
.ct{padding:4px 18px 20px;font-size:15.5px}.ct h3{font-size:16px;margin:22px 0 6px;letter-spacing:-.01em}.ct p{margin:0 0 8px;white-space:pre-line}
.pix{word-break:break-all;font:14px/1.5 ui-monospace,monospace;padding:14px;border:1px solid var(--linha);border-radius:12px;background:var(--folha);width:100%}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 18px;margin:16px 0 0;font-size:15px}dt{color:var(--suave)}dd{margin:0;overflow-wrap:anywhere}
@media print{body{background:#fff;font-size:12pt}.np{display:none!important}main{padding:0;max-width:none}section{padding:18px 0}}
`;
const folha = (titulo, corpo) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(titulo)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Sora:wght@600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><main>${corpo}</main></body></html>`;
const topo = (dir) => `<header class="topo"><b>teleios<i>.</i></b><span>${esc(dir)}</span></header>`;

export const naoAchei = (o) => folha('Não encontrado', `${topo('')}<h1>${esc(o)}</h1><p class="sub">Confira o link com o David, da Agência Teleios.</p>`);

/* Cláusulas do plano comercial. O texto aceito é guardado inteiro, com a impressão digital (hash). */
export function textoContrato({ d, aceite, contratada }) {
  const v = d.valores, parcelado = aceite.forma === 'parcelado';
  const pagamento = parcelado ? `${OFERTA.parcelas} parcelas de ${reais(v.valorParcela)}, total de ${reais(v.valorParcela * OFERTA.parcelas)}` : `${reais(v.implantacao)}, sendo metade (${reais(v.implantacao / 2)}) para começar e metade (${reais(v.implantacao / 2)}) na entrega`;
  return [
    ['1. Partes', `CONTRATADA: ${contratada.razao}, ${contratada.documento}, ${contratada.endereco} ("Teleios").\nCONTRATANTE: ${aceite.empresa}, CPF ou CNPJ ${aceite.documento}, neste ato por ${aceite.nome} ("Cliente").`],
    ['2. Objeto', `Serviço Vitrine Teleios para a loja ${d.loja}.\n${ESCOPO.map((e) => `${e.parte}. Na implantação: ${e.uma}. Todo mês: ${e.mes}.`).join('\n')}\nNão entra: ${FORA.join('; ')}.`],
    ['3. Prazo de entrega', `${OFERTA.prazoDias} dias úteis, contados do recebimento do pagamento de entrada, dos acessos e das fotos. Atraso do Cliente no envio ou na aprovação empurra o prazo pelo mesmo tempo.`],
    ['4. Valor e vencimento', `Implantação: ${pagamento}. Mensalidade: ${reais(v.mensalidade)}, com vencimento todo dia ${v.vencimento}, a partir de 30 dias depois da entrega. Pagamento por ${v.boleto ? 'Pix ou boleto' : 'Pix'}.`],
    ['5. Atraso no pagamento', 'Multa de 2% e juros de 1% ao mês. Depois de 15 dias de atraso, a manutenção fica parada até o pagamento. O site continua no ar.'],
    ['6. Vigência', `${OFERTA.vigenciaMeses} meses. Depois, renova mês a mês.`],
    ['7. Cancelamento', `Aviso com 30 dias de antecedência. Se o Cliente cancelar antes dos ${OFERTA.vigenciaMeses} meses, paga 1 mensalidade de multa.`],
    ['8. Reajuste', 'Uma vez por ano, pelo IPCA, avisado com 30 dias de antecedência.'],
    ['9. De quem é o quê', `O domínio e os perfis do Google e do Instagram são do Cliente desde o início. O site passa a ser do Cliente depois dos ${OFERTA.vigenciaMeses} meses ou se ele quitar a diferença.`],
    ['10. Resultado', 'A Teleios não garante posição no Google nem número de vendas.'],
    ['11. Obrigações do Cliente', 'Mandar fotos e acessos, aprovar em até 2 dias úteis e responder os pedidos de orçamento.'],
    ['12. Dados pessoais', 'Os dados dos clientes da loja só são usados para prestar o serviço, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).'],
    ['13. Foro', 'Comarca de Aparecida de Goiânia (GO).'],
  ].map(([t, x]) => `${t}\n${x}`).join('\n\n');
}
const contratoHtml = (texto) => texto.split('\n\n').map((b) => { const [t, ...x] = b.split('\n'); return `<h3>${esc(t)}</h3><p>${esc(x.join('\n'))}</p>`; }).join('');

export function paginaProposta({ d, slug, status, expira, vencida, equipe }) {
  const v = d.valores, aberta = status === 'enviada' && !vencida;
  const amostra = textoContrato({ d, contratada: d.contratada, aceite: { forma: 'avista', empresa: d.loja, documento: '(o que você informar no aceite)', nome: '(quem aceitar)' } });
  return folha(`Proposta · ${d.loja}`, `${topo(`Proposta de ${dataBR(d.criada)}`)}
<section style="padding-top:0"><h1>${esc(d.loja)} mais fácil de achar e de pedir orçamento.</h1><p class="sub">A gente cuida do Google, do site e do Instagram. Você só aprova pelo WhatsApp.</p></section>
${d.problemas.length ? `<section><h2>O que a gente viu</h2><ol class="viu">${d.problemas.map((p) => `<li><span>${esc(p)}</span></li>`).join('')}</ol></section>` : ''}
<section><h2>O que a gente faz</h2><div style="margin-top:20px">${ESCOPO.map((e) => `<article class="parte"><h3>${esc(e.parte)}</h3><div><span>Para montar</span><p>${esc(e.uma)}</p></div><div><span>Todo mês</span><p>${esc(e.mes)}</p></div></article>`).join('')}</div></section>
<section><h2>No ar em ${OFERTA.prazoDias} dias úteis</h2><p class="sub">O prazo começa quando chegam a entrada, os acessos e as fotos.</p></section>
<section><h2>O que não entra</h2><ul class="fora">${FORA.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>
<section id="aceite"><h2>Quanto fica</h2>
${aberta ? `<form id="f"><div class="preco">
<label class="opcao"><input type="radio" name="forma" value="avista" checked><small>À vista no Pix</small><strong>${reais(v.implantacao)}</strong><small>Metade para começar, metade na entrega</small></label>
${v.lancamento ? '' : `<label class="opcao"><input type="radio" name="forma" value="parcelado"><small>Em ${OFERTA.parcelas} vezes no ${v.boleto ? 'boleto' : 'Pix'}</small><strong>${OFERTA.parcelas}× ${reais(v.valorParcela)}</strong><small>Total de ${reais(v.valorParcela * OFERTA.parcelas)}</small></label>`}</div>
<div class="mes"><strong>+ ${reais(v.mensalidade)} por mês</strong><span>Todo dia ${v.vencimento}, a partir de 30 dias depois da entrega</span></div>
${v.lancamento ? '<p>Preço de lançamento, em troca de um depoimento em vídeo e da permissão para mostrar os números.</p>' : ''}
<details><summary>Ler o contrato</summary><div class="ct">${contratoHtml(amostra)}</div></details>
<h3 style="font-size:22px;margin-top:14px">Aceitar a proposta</h3>
<label class="c">Seu nome completo<input name="nome" autocomplete="name" required minlength="5" maxlength="120"></label>
<label class="c">Nome ou razão social da loja<input name="empresa" autocomplete="organization" required maxlength="160" value="${esc(d.loja)}"></label>
<label class="c">CPF ou CNPJ<input name="documento" autocomplete="off" required maxlength="20"></label>
<label class="c">E-mail para receber a cobrança<input name="email" type="email" autocomplete="email" required maxlength="160"></label>
<label class="ok"><input type="checkbox" name="li" required><span>Li o contrato, posso responder pela loja e aceito os termos.</span></label>
<p class="er" id="er" role="alert" hidden></p><button class="bt" id="bt">Aceito a proposta</button>
<p style="font-size:14px;color:var(--suave)">Ao aceitar, guardamos seu nome, documento, data, hora e IP como prova do aceite. Proposta válida até ${dataBR(expira)}.</p></form>`
    : `<div class="cx" style="margin-top:20px"><h3>${status === 'aceita' ? 'Proposta aceita' : status === 'cancelada' ? 'Esta proposta foi substituída' : `Esta proposta venceu em ${dataBR(expira)}`}</h3><p>${status === 'aceita' ? 'O contrato está registrado. O próximo passo é com a gente, pelo WhatsApp.' : 'Peça uma nova pelo WhatsApp.'}</p></div>`}</section>
${d.whatsapp ? `<a class="bt b np" href="https://wa.me/${esc(d.whatsapp)}?text=${encodeURIComponent(`Oi, David! Tenho uma dúvida sobre a proposta da ${d.loja}.`)}">Tirar uma dúvida no WhatsApp</a>` : ''}
${equipe ? '<p style="margin-top:20px;font-size:14px;color:var(--suave)">Você está logado no Radar: esta visita não conta como abertura.</p>' : ''}
<script>
const f=document.getElementById('f');if(f)f.addEventListener('submit',async(e)=>{e.preventDefault();const b=document.getElementById('bt'),er=document.getElementById('er');b.disabled=true;er.hidden=true;
try{const r=await fetch(${JSON.stringify(`/proposta/${slug}/aceitar`)},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});const j=await r.json();if(!r.ok)throw Error(j.error||'Não deu certo. Tente de novo.');location.href=j.contrato}
catch(x){er.textContent=x.message;er.hidden=false;b.disabled=false}});
</script>`);
}

export function paginaContrato({ texto, hash, aceite, whatsapp }) {
  return folha('Contrato · Vitrine Teleios', `${topo(`Aceito em ${dataBR(aceite.em)}`)}
<section style="padding-top:0"><h1>Contrato registrado</h1><p class="sub">Guarde este link. Você também pode salvar em PDF.</p>
<p class="np" style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap"><button class="bt" onclick="print()">Salvar em PDF</button>${whatsapp ? `<a class="bt b" href="https://wa.me/${esc(whatsapp)}?text=${encodeURIComponent('Oi, David! Aceitei a proposta. Qual o próximo passo?')}">Avisar no WhatsApp</a>` : ''}</p></section>
<section><h2>Contrato de prestação de serviços</h2><div class="ct" style="padding:10px 0 0">${contratoHtml(texto)}</div></section>
<section><h2>Registro do aceite</h2><dl><dt>Quem aceitou</dt><dd>${esc(aceite.nome)}</dd><dt>Documento</dt><dd>${esc(aceite.documento)}</dd><dt>Data e hora</dt><dd>${esc(new Date(aceite.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))} (Brasília)</dd><dt>IP</dt><dd>${esc(aceite.ip)}</dd><dt>Código do texto</dt><dd>${esc(hash)}</dd></dl></section>`);
}

export function paginaPagar({ c, loja, pix, qr }) {
  const venceu = c.status === 'aberta' && String(c.vence) < new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  return folha(`Pagamento · ${c.descricao}`, `${topo(loja)}
<section style="padding-top:0"><p style="color:var(--suave)">${esc(c.descricao)}</p><h1>${reais(c.valor)}</h1><p class="sub">${c.status === 'paga' ? `Pago em ${dataBR(new Date(c.paga_em).getTime())}. Obrigado!` : c.status === 'cancelada' ? 'Esta cobrança foi cancelada.' : `${venceu ? 'Venceu' : 'Vence'} em ${dataBR(c.vence)}`}</p></section>
${c.status === 'aberta' && pix ? `<section><h2>Pague com Pix</h2><div style="display:grid;gap:18px;justify-items:start;margin-top:20px"><img src="${qr}" width="240" height="240" alt="QR code do Pix" style="border-radius:14px;background:#fff"><button class="bt" id="cp">Copiar código Pix</button><p class="pix" id="px">${esc(pix)}</p><p style="font-size:15px;color:var(--suave)">Confira o nome de quem recebe antes de confirmar. Depois de pagar, mande o comprovante no WhatsApp.</p></div></section>
<script>document.getElementById('cp').addEventListener('click',async(e)=>{try{await navigator.clipboard.writeText(document.getElementById('px').textContent);e.target.textContent='Código copiado'}catch{getSelection().selectAllChildren(document.getElementById('px'));e.target.textContent='Segure o código para copiar'}})</script>` : ''}`);
}
