// Página do presente, versão 2 (Agência Teleios).
// Um celular fixo mostra o perfil da loja virando outro enquanto a pessoa rola. Começa em 390 px de largura.
// As artes são desenhadas no navegador (canvas) em cima das fotos reais, e o ZIP sai delas.
// Todo texto vindo do lead passa por esc().

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- cores: deriva a paleta inteira das 3 cores do Radar ----------
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgb2hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
export function paleta({ fundo = '#F4EFE8', tinta = '#2B2118', destaque = '#B07A4A' } = {}) {
  // garante tinta escura e fundo claro
  if (lum(tinta) > lum(fundo)) [tinta, fundo] = [fundo, tinta];
  let ouro = mix(destaque, '#FFFFFF', .35);
  if (contraste(ouro, tinta) < 4.5) ouro = mix(destaque, '#FFFFFF', .55);
  let rotulo = mix(destaque, tinta, .25);
  if (contraste(rotulo, fundo) < 4.5) rotulo = mix(destaque, tinta, .5);
  return {
    bg: fundo, bg2: mix(fundo, destaque, .1), ink: tinta, soft: mix(tinta, fundo, .2), mute: mix(tinta, fundo, .38),
    car: destaque, gold: ouro, label: rotulo, card: mix(fundo, '#FFFFFF', .75), line: mix(fundo, tinta, .15),
    night: mix(tinta, '#000000', .3), deep: mix(tinta, '#000000', .5), nightSoft: mix(fundo, tinta, .25), nightLine: mix(tinta, fundo, .2),
    onCar: contraste('#1E1610', destaque) >= 4.5 ? mix(tinta, '#000000', .3) : fundo,
  };
}

// ---------- ícones dos destaques ----------
export const ICON = {
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/><path d="M5 18v2M19 18v2"/>',
  caminhao: '<path d="M2 6.5h12v9H2z"/><path d="M14 9.5h3.6l3.4 3.4v2.6h-7"/><circle cx="6" cy="17.6" r="1.7" fill="var(--ink)"/><circle cx="17.5" cy="17.6" r="1.7" fill="var(--ink)"/>',
  estrela: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  conversa: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  coracao: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  etiqueta: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  local: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  antes: '<path d="M4 4h7v16H4zM13 4h7v16h-7z"/><path d="M7.5 9v6M16.5 9l-2 3h4l-2 3"/>',
};

/* Fotos que a página pode usar: artes prontas primeiro, depois as fotos reais da loja.
   Só esta lista passa pelo proxy /presente/:slug/foto/:n. */
export function fotosDoPresente(d, lead = {}) {
  const prontas = [...(d.posts || []), ...(d.destaques || []), ...(d.reels || [])].map((x) => x.imagem);
  const reais = [...(d.fotos || []), ...(lead.sitePhotos || []), ...(lead.gallery || [])].map((x) => (typeof x === 'string' ? x : x?.url));
  return { lista: [...new Set([...prontas, ...reais].filter((u) => /^https:\/\//.test(u || '')))].slice(0, 24), reais: [...new Set(reais.filter((u) => /^https:\/\//.test(u || '')))].slice(0, 16) };
}
/* Lojas da mesma cidade e categoria que o Radar conhece, só com números do Google */
function comparacao(d, lead) {
  const itens = (lead.intelligence?.competition?.items || []).filter((x) => x.name && x.reviews > (Number(d.avaliacoes) || 0)).sort((a, b) => b.reviews - a.reviews).slice(0, 3);
  return itens.length < 2 ? [] : [...itens.map((x) => ({ nome: x.name, nota: x.rating, n: x.reviews })), { nome: d.marca, nota: Number(String(d.nota).replace(',', '.')) || null, n: Number(d.avaliacoes) || 0, eu: true }];
}
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

export function renderPresente(d, { slug = '', lead = {}, equipe = false } = {}) {
  const P = paleta(d.paleta), { lista, reais } = fotosDoPresente(d, lead);
  const url = (u) => { const i = lista.indexOf(u); return i < 0 ? '' : `/presente/${slug}/foto/${i}`; };
  const fotos = reais.map(url), comp = comparacao(d, lead), topo = comp[0]?.n || 1;
  const arroba = String(lead.instagram || '').replace(/^@/, '') || String(d.marca).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 24);
  const atual = d.perfilAtual || null;
  const wa = `https://wa.me/${String(d.whatsappAgencia).replace(/\D/g, '')}?text=${encodeURIComponent(`Oi! Vi o presente da ${d.marca} e quero ajuda com isso.`)}`;
  const dados = {
    marca: d.marca, cidade: d.cidade, nota: d.nota, avaliacoes: d.avaliacoes, bio: d.bio, cores: P, fotos, slug,
    posts: d.posts.map((p) => ({ ...p, imagem: url(p.imagem) })), destaques: d.destaques.map((x) => ({ ...x, imagem: url(x.imagem), svg: ICON[x.icone] || ICON.estrela })), reels: d.reels,
  };
  const avatar = `<span class="av"${fotos[0] ? ` style="background-image:url(${fotos[0]})"` : ''}>${fotos[0] ? '' : esc([...d.marca][0])}</span>`;
  const passos = [atual ? 'É assim que a loja aparece hoje.' : 'É aqui que o cliente decide se chama vocês.', 'A bio agora diz o que vocês vendem.', 'Os destaques respondem antes de o cliente perguntar.', 'Os primeiros posts viram a vitrine da loja.'];
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Presente · ${esc(d.marca)}</title>
<meta name="theme-color" content="${P.deep}"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light;${Object.entries(P).map(([k, v]) => `--${k}:${v}`).join(';')};--e:cubic-bezier(.2,.8,.2,1)}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:'Bricolage Grotesque',system-ui,sans-serif;margin:0;letter-spacing:-.03em;text-wrap:balance}p{margin:0}img{display:block;max-width:100%}
h2{font-size:clamp(32px,8.4vw,58px);line-height:1.02;font-weight:800}.w{max-width:1080px;margin:0 auto;padding-inline:20px}
.bt{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 26px;border:0;border-radius:999px;font:600 17px Inter,sans-serif;text-decoration:none;cursor:pointer;background:var(--ink);color:var(--bg);transition:transform .2s var(--e)}.bt:active{transform:scale(.97)}.bt.c{background:var(--car);color:var(--onCar)}.bt:disabled{opacity:.6}
.bt:focus-visible,summary:focus-visible{outline:3px solid var(--car);outline-offset:3px}
.ab{min-height:100svh;background:var(--deep);color:var(--bg);display:grid;align-content:end;padding:0 0 13svh;position:relative;overflow:hidden;isolation:isolate}
.ab .ft{position:absolute;inset:0;z-index:-1;background:center/cover;opacity:.62}.ab .ft::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,color-mix(in srgb,var(--deep) 30%,transparent),transparent 35%,var(--deep) 88%)}
.ab h1{font-size:clamp(46px,13.5vw,120px);line-height:.92;font-weight:800;max-width:10ch}.ab p{margin-top:18px;font-size:19px;max-width:28ch;color:var(--bg)}
.ro{position:absolute;left:50%;bottom:max(22px,env(safe-area-inset-bottom));width:26px;height:42px;margin-left:-13px;border:2px solid var(--bg);border-radius:20px}.ro::after{content:'';position:absolute;left:50%;top:7px;width:4px;height:8px;margin-left:-2px;border-radius:4px;background:var(--bg);animation:ro 1.6s var(--e) infinite}@keyframes ro{to{transform:translateY(14px);opacity:0}}
.palco{position:relative;background:var(--bg2)}.fixo{position:sticky;top:0;height:100svh;display:grid;grid-template-rows:auto minmax(0,1fr);justify-items:center;gap:14px;padding:22px 20px 18px;overflow:hidden}
.fala{position:relative;width:100%;max-width:520px;height:5.4em;text-align:center;font:800 clamp(25px,6.6vw,40px)/1.08 'Bricolage Grotesque',sans-serif;letter-spacing:-.03em}.fala span{position:absolute;inset:0;display:grid;place-items:center;opacity:0;transform:translateY(14px);transition:.5s var(--e);text-wrap:balance}
.palco[data-p='0'] .fala span:nth-child(1),.palco[data-p='1'] .fala span:nth-child(2),.palco[data-p='2'] .fala span:nth-child(3),.palco[data-p='3'] .fala span:nth-child(4){opacity:1;transform:none}
.marco{height:90svh}.marco:last-child{height:60svh}.marcos{position:absolute;inset:0;pointer-events:none}
.cel{width:min(350px,100%,calc((100svh - 190px)*.56));aspect-ratio:9/16.2;height:auto;max-height:100%;border-radius:clamp(30px,10vw,42px);background:#fff;color:#141414;border:9px solid #121212;box-shadow:0 40px 80px -40px color-mix(in srgb,var(--ink) 70%,transparent);overflow:hidden;container-type:inline-size;font-size:4.1cqi;align-self:start}
.pf{padding:4cqi 4.6cqi 0}.pf .ar{font-weight:600;font-size:4.7cqi;margin-bottom:3.4cqi}.pf .li{display:flex;gap:4cqi;align-items:center}.av{flex:none;width:19cqi;height:19cqi;border-radius:50%;background:var(--ink) center/cover;color:var(--bg);display:grid;place-items:center;font:800 9cqi 'Bricolage Grotesque',sans-serif}
.nu{display:flex;flex:1;justify-content:space-around;text-align:center;line-height:1.2;font-size:3.5cqi}.nu b{display:block;font-size:4.5cqi}
.bio{position:relative;height:28cqi;margin-top:3cqi;line-height:1.36;font-size:3.75cqi}.bio>div{position:absolute;inset:0;transition:.55s var(--e);overflow:hidden}.bio b{display:block}.bio p{white-space:pre-line}.nova{opacity:0;transform:translateY(5cqi)}
.palco:not([data-p='0']) .nova{opacity:1;transform:none}.palco:not([data-p='0']) .velha{opacity:0;transform:translateY(-4cqi)}
.sk{display:block;height:3cqi;border-radius:2cqi;background:#e7e7e7;margin:0 0 2.2cqi}
.des{display:flex;gap:3.4cqi;padding:1cqi 4.6cqi 3.4cqi;height:26cqi}.des div{width:16cqi;text-align:center;font-size:2.9cqi;white-space:nowrap}.des i{display:block;width:16cqi;height:16cqi;border-radius:50%;margin-bottom:1.4cqi;background:#ececec;overflow:hidden;position:relative}.des canvas{width:100%;height:100%;display:block;opacity:0;transform:scale(.3) rotate(-40deg);transition:.6s var(--e);transition-delay:calc(var(--i)*90ms)}.des em{font-style:normal;opacity:0;transition:opacity .4s}
.palco[data-p='2'] .des canvas,.palco[data-p='3'] .des canvas{opacity:1;transform:none}.palco[data-p='2'] .des em,.palco[data-p='3'] .des em{opacity:1}
.gr{display:grid;grid-template-columns:repeat(3,1fr);gap:.6cqi}.gr>div{aspect-ratio:4/5;background:#ececec;overflow:hidden}.gr canvas,.gr img{width:100%;height:100%;object-fit:cover;display:block;opacity:0;transform:scale(1.14);transition:.7s var(--e);transition-delay:calc(var(--i)*80ms)}.palco[data-p='3'] .gr :is(canvas,img){opacity:1;transform:none}
.lev{padding:84px 0 76px}.lev p{margin:16px 0 26px;max-width:34ch;color:var(--soft);font-size:18px}.ac{display:flex;flex-wrap:wrap;gap:10px}.ac .bt{flex:1 1 220px;max-width:340px}
.artes{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:34px 20px 8px;margin-inline:-20px;scrollbar-width:none}.artes::-webkit-scrollbar{display:none}.artes canvas{flex:none;width:min(74vw,320px);height:auto;aspect-ratio:4/5;border-radius:18px;scroll-snap-align:center}
.re{background:var(--deep);color:var(--bg);padding:84px 0}.re h2{max-width:12ch}.tri{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:34px 20px 6px;margin-inline:-20px;scrollbar-width:none}.tri::-webkit-scrollbar{display:none}.rl{flex:0 0 min(74vw,300px);scroll-snap-align:center}
.vd{position:relative;aspect-ratio:9/16;border-radius:22px;overflow:hidden;background:var(--car)}.vd i{position:absolute;inset:-4%;background:center/cover;animation:kb 6s ease-in-out infinite alternate}@keyframes kb{from{transform:scale(1)}to{transform:scale(1.18) translate(-2%,-2%)}}.vd::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,rgba(0,0,0,.78))}
.vd h3{position:absolute;z-index:1;inset:auto 18px 34px;color:#fff;font-size:27px;line-height:1.06;font-weight:800}.vd h3 span{display:inline-block;animation:pl 6s var(--e) infinite;animation-delay:calc(var(--i)*110ms)}@keyframes pl{0%,4%{opacity:0;transform:translateY(16px)}14%,92%{opacity:1;transform:none}100%{opacity:0}}
.vd u{position:absolute;z-index:1;left:18px;right:18px;bottom:16px;height:3px;border-radius:3px;background:rgba(255,255,255,.35);overflow:hidden}.vd u::after{content:'';position:absolute;inset:0;background:#fff;transform-origin:0 0;animation:br 6s linear infinite}@keyframes br{from{transform:scaleX(0)}}
.rl details{margin-top:12px;color:var(--nightSoft);font-size:15.5px}.rl summary{cursor:pointer;font-weight:600;color:var(--bg);padding:8px 0}.rl details p+p{margin-top:8px}
.mel{padding:84px 0}.cmp{margin:32px 0 10px;display:grid;gap:16px}.cmp div{display:grid;gap:7px}.cmp span{display:flex;justify-content:space-between;gap:12px;font-size:16px}.cmp i{display:block;height:14px;border-radius:14px;background:var(--line);width:calc(var(--v)*1%);min-width:14px}.cmp .eu{font-weight:600}.cmp .eu i{background:var(--car)}.fo{font-size:14px;color:var(--mute)}
.it{padding:26px 0;border-top:1px solid var(--line)}.it h3{font-size:25px;line-height:1.12;font-weight:800}.it p{margin-top:8px;color:var(--soft);max-width:46ch}.its{margin-top:36px}
.fim{background:var(--car);color:var(--onCar);padding:84px 0 calc(84px + env(safe-area-inset-bottom))}.fim .bt{margin-top:28px;background:var(--deep);color:var(--bg);width:100%;max-width:380px}.fim p{margin-top:16px;max-width:34ch;font-size:18px}
footer{background:var(--deep);color:var(--nightSoft);font-size:14px;padding:22px 0}
@media(min-width:900px){.fixo{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:1fr;align-items:center;max-width:1080px;margin:0 auto;gap:60px}.fala{text-align:left;font-size:54px;height:4.6em}.fala span{place-items:center start}.cel{align-self:center;width:min(370px,calc((100svh - 60px)*.56))}.lev,.re,.mel,.fim{padding-block:130px}.mel .w{display:grid;grid-template-columns:1fr 1fr;gap:70px}.its{margin-top:0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
</style></head><body>
<header class="ab"><div class="ft"${fotos[1] || fotos[0] ? ` style="background-image:url(${fotos[1] || fotos[0]})"` : ''}></div><div class="w" style="width:100%"><h1>${esc(d.marca)}, isto é de vocês.</h1><p>Um Instagram novo para a loja, de presente. Pode usar tudo.</p></div><span class="ro" aria-hidden="true"></span></header>
<main>
<section class="palco" id="palco" data-p="3" aria-label="O perfil da loja, antes e depois">
<div class="fixo"><p class="fala">${passos.map((t) => `<span>${esc(t)}</span>`).join('')}</p>
<div class="cel" role="img" aria-label="Perfil novo da ${esc(d.marca)}: ${esc(d.bio.texto)}"><div class="pf"><p class="ar">${esc(arroba)}</p><div class="li">${avatar}${atual?.seguidores != null ? `<div class="nu"><span><b>${esc(atual.posts ?? '')}</b>posts</span><span><b>${esc(atual.seguidores)}</b>seguidores</span></div>` : `<div class="nu"><span><b>${esc(d.nota)}</b>no Google</span><span><b>${esc(d.avaliacoes)}</b>avaliações</span></div>`}</div>
<div class="bio"><div class="velha">${atual ? `<b>${esc(atual.nome || d.marca)}</b><p>${esc(atual.bio || 'Sem bio')}</p>` : '<span class="sk" style="width:46%"></span><span class="sk" style="width:82%"></span><span class="sk" style="width:68%"></span>'}</div><div class="nova"><b>${esc(d.bio.nome)}</b><p>${esc(d.bio.texto)}</p></div></div></div>
<div class="des">${d.destaques.slice(0, 5).map((x, i) => `<div style="--i:${i}"><i><canvas data-d="${i}" width="270" height="270"></canvas></i><em>${esc(x.titulo)}</em></div>`).join('')}</div>
<div class="gr">${Array.from({ length: 6 }, (_, i) => `<div style="--i:${i}">${i < d.posts.length ? `<canvas data-a="${i}" width="432" height="540"></canvas>` : fotos.length ? `<img src="${fotos[(i - d.posts.length + 2) % fotos.length]}" alt="" loading="lazy">` : ''}</div>`).join('')}</div></div></div>
<div class="marcos">${passos.map((_, i) => `<div class="marco" data-m="${i}"></div>`).join('')}</div></section>

<section class="lev"><div class="w"><h2>Pode levar.</h2><p>${d.posts.length} posts e ${d.destaques.length} capas prontas para publicar, a bio e os roteiros.</p><div class="ac"><button class="bt c" id="zip" type="button">Baixar tudo em ZIP</button><button class="bt" id="bio" type="button">Copiar a bio</button></div>
<div class="artes">${d.posts.map((p, i) => `<canvas data-a="${i}" width="1080" height="1350" role="img" aria-label="${esc(p.nome)}: ${esc(p.titulo || p.citacao || '')}"></canvas>`).join('')}</div></div></section>

<section class="re"><div class="w"><h2>${d.reels.length === 1 ? 'Um vídeo' : `${d.reels.length} vídeos`} para gravar no celular.</h2><div class="tri">${d.reels.map((r, i) => { const f = url(r.imagem) || (fotos.length ? fotos[(i + 2) % fotos.length] : ''); return `<article class="rl"><div class="vd">${f ? `<i style="background-image:url(${f})"></i>` : ''}<h3>${String(r.gancho).split(/\s+/).map((p, k) => `<span style="--i:${k}">${esc(p)}</span>`).join(' ')}</h3><u></u></div><details><summary>Como gravar</summary><p>${esc(r.roteiro)}</p><p>Legenda: ${esc(r.legenda)}</p></details></article>`; }).join('')}</div></div></section>

<section class="mel" id="melhorias"><div class="w"><div><h2>${comp.length ? 'Quem o cliente encontra ao lado de vocês.' : 'O que ainda faz cliente ir para outra loja.'}</h2>
${comp.length ? `<div class="cmp">${comp.map((c) => `<div class="${c.eu ? 'eu' : ''}" style="--v:${Math.max(3, Math.round((c.n / topo) * 100))}"><span>${esc(c.nome)}<b>${c.n} avaliações${c.nota ? ` · ${String(c.nota).replace('.', ',')}` : ''}</b></span><i></i></div>`).join('')}</div><p class="fo">Números do Google Maps${lead.intelligence?.competition?.at ? `, consultados em ${new Date(lead.intelligence.competition.at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}` : ''}.</p>` : ''}</div>
<div class="its">${d.melhorias.itens.map((m) => `<article class="it"><h3>${esc(m.titulo)}</h3><p>${esc(m.texto)}</p></article>`).join('')}</div></div></section>

<section class="fim"><div class="w"><h2>Quer que a gente deixe tudo pronto?</h2><p>Sem compromisso. O presente continua sendo de vocês.</p><a class="bt" id="cta" href="${esc(wa)}">Quero ajuda com isso</a></div></section>
</main><footer><div class="w">Feito pela ${esc(d.assinatura || 'Agência Teleios')} para a ${esc(d.marca)}${equipe ? '. Você está logado no Radar: esta visita não conta.' : ''}</div></footer>
<script>
{const D=${json(dados)},C=D.cores,$=(s)=>document.querySelector(s),$$=(s)=>[...document.querySelectorAll(s)];
const ping=(t)=>{try{navigator.sendBeacon('/presente/'+D.slug+'/e?e='+t)}catch(e){}};
const palco=$('#palco');
if('IntersectionObserver' in window){palco.dataset.p=0;palco.style.height='370svh';const io=new IntersectionObserver((es)=>es.forEach((e)=>{if(e.isIntersecting)palco.dataset.p=e.target.dataset.m}),{rootMargin:'-50% 0px -50% 0px'});$$('.marco').forEach((m)=>io.observe(m));
const fim=new IntersectionObserver((es)=>{if(es[0].isIntersecting){ping('chegou-fim');fim.disconnect()}},{threshold:.2});fim.observe($('#melhorias'))}
const carrega=(src)=>new Promise((ok)=>{if(!src)return ok(null);const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=src});
const F="'Bricolage Grotesque',sans-serif",I='Inter,sans-serif';
const cobre=(c,im,W,H)=>{const s=Math.max(W/im.width,H/im.height),w=im.width*s,h=im.height*s;c.drawImage(im,(W-w)/2,(H-h)/2,w,h)};
const linhas=(c,t,max)=>{const out=[];let l='';for(const p of String(t||'').split(/\\s+/)){const n=l?l+' '+p:p;if(l&&c.measureText(n).width>max){out.push(l);l=p}else l=n}if(l)out.push(l);return out};
const bloco=(c,t,x,y,max,tam,lim,alt,peso,fam)=>{let s=tam,L;do{c.font=peso+' '+s+'px '+fam;L=linhas(c,t,max);s-=4}while((L.length*(s+4)*alt>lim||L.some((l)=>c.measureText(l).width>max))&&s>28);s+=4;L.forEach((l,i)=>c.fillText(l,x,y+s*(.82+i*alt)));return y+L.length*s*alt};
function arte(cv,p,im,pronta){const c=cv.getContext('2d'),W=1080,H=1350;c.setTransform(cv.width/W,0,0,cv.height/H,0,0);c.clearRect(0,0,W,H);
if(pronta){cobre(c,pronta,W,H);return}
const av=p.tipo==='avaliacao',ci=p.tipo==='citacao',corte=av?620:ci?560:H;
c.fillStyle=av?C.bg:ci?C.car:C.deep;c.fillRect(0,0,W,H);
if(im){c.save();c.beginPath();c.rect(0,0,W,corte);c.clip();const s=Math.max(W/im.width,corte/im.height),w=im.width*s,h=im.height*s;c.drawImage(im,(W-w)/2,(corte-h)/2,w,h);c.restore()}
if(!av&&!ci){const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,C.deep+'59');g.addColorStop(.42,C.deep+(im?'B3':'FF'));g.addColorStop(1,C.deep);c.fillStyle=g;c.fillRect(0,0,W,H);
c.fillStyle=C.bg;const y=bloco(c,p.titulo||p.nome,80,96,900,128,520,1,800,F);let k=Math.max(y+70,H-130-(p.passos||[]).length*132);(p.passos||[]).slice(0,4).forEach((t,i)=>{c.fillStyle=C.gold;c.font='800 74px '+F;c.fillText(i+1,80,k+66);c.fillStyle=C.bg;bloco(c,t,170,k+14,830,44,110,1.15,500,I);k+=132});c.fillStyle=C.nightSoft;c.font='500 32px '+I;c.fillText(D.marca,80,H-60);return}
const y0=im?corte+64:110,cor=av?C.ink:C.onCar,fala=av?p.citacao:p.titulo;c.fillStyle=cor;
let y=bloco(c,av?'“'+fala+'”':fala,80,y0,920,av?84:98,im?430:760,1.06,800,F);
if(ci&&p.citacao){c.font='500 38px '+I;y=bloco(c,'“'+p.citacao+'”',80,y+34,920,40,170,1.3,500,I)}
c.font='600 36px '+I;c.fillText([p.autor,av?'cliente no Google':''].filter(Boolean).join(', '),80,H-104);c.font='400 32px '+I;c.fillText(av?'Nota '+D.nota+' com '+D.avaliacoes+' avaliações':D.marca,80,H-56)}
async function capa(cv,x){const c=cv.getContext('2d'),W=1080;c.setTransform(cv.width/W,0,0,cv.height/W,0,0);c.fillStyle=C.ink;c.fillRect(0,0,W,W);const p=await carrega(x.imagem);if(p){cobre(c,p,W,W);return}
const s='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 24 24" fill="none" stroke="'+C.gold+'" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">'+x.svg.replaceAll('var(--ink)',C.ink)+'</svg>';const im=await carrega('data:image/svg+xml,'+encodeURIComponent(s));if(im)c.drawImage(im,300,300,480,480)}
const pronto=(async()=>{try{await Promise.all([document.fonts.load('800 80px '+F.split(',')[0]),document.fonts.load('500 40px Inter')])}catch(e){}
const ims=await Promise.all(D.posts.map(async(p,i)=>[await carrega(p.imagem),await carrega(D.fotos.length?D.fotos[i%D.fotos.length]:'')]));
$$('canvas[data-a]').forEach((cv)=>{const i=+cv.dataset.a;arte(cv,D.posts[i],ims[i][1],ims[i][0])});await Promise.all($$('canvas[data-d]').map((cv)=>capa(cv,D.destaques[+cv.dataset.d])));return ims})();
/* ZIP sem compressão: as imagens já são comprimidas */
const T=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),crc=(b)=>{let c=~0;for(const x of b)c=T[(c^x)&255]^(c>>>8);return~c>>>0};
function zip(arqs){const e=new TextEncoder(),out=[],dir=[];let off=0;for(const[nome,b]of arqs){const n=e.encode(nome),k=crc(b),h=new DataView(new ArrayBuffer(30));[[0,0x04034b50,4],[4,20,2],[6,0x800,2],[12,0x21,2],[14,k,4],[18,b.length,4],[22,b.length,4],[26,n.length,2]].forEach(([o,v,s])=>s===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
const d=new DataView(new ArrayBuffer(46));[[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x800,2],[14,0x21,2],[16,k,4],[20,b.length,4],[24,b.length,4],[28,n.length,2],[42,off,4]].forEach(([o,v,s])=>s===4?d.setUint32(o,v,true):d.setUint16(o,v,true));out.push(h.buffer,n,b);dir.push(d.buffer,n);off+=30+n.length+b.length}
const t=dir.reduce((s,x)=>s+x.byteLength,0),f=new DataView(new ArrayBuffer(22));f.setUint32(0,0x06054b50,true);f.setUint16(8,arqs.length,true);f.setUint16(10,arqs.length,true);f.setUint32(12,t,true);f.setUint32(16,off,true);return new Blob([...out,...dir,f.buffer],{type:'application/zip'})}
const png=(cv)=>new Promise((ok,no)=>cv.toBlob(async(b)=>b?ok(new Uint8Array(await b.arrayBuffer())):no(Error('imagem')),'image/png'));
const novo=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
$('#zip').addEventListener('click',async(ev)=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Montando o ZIP…';try{const ims=await pronto,e=new TextEncoder(),arqs=[['bio.txt',e.encode('NOME\\n'+D.bio.nome+'\\n\\nBIO\\n'+D.bio.texto)]];
for(const[i,p]of D.posts.entries()){const cv=novo(1080,1350);arte(cv,p,ims[i][1],ims[i][0]);arqs.push(['posts/post-'+(i+1)+'.png',await png(cv)])}
for(const[i,x]of D.destaques.entries()){const cv=novo(1080,1080);await capa(cv,x);arqs.push(['destaques/'+(i+1)+'-'+x.titulo.normalize('NFD').replace(/[^ -~]/g,'').replace(/[^A-Za-z0-9]+/g,'-').toLowerCase()+'.png',await png(cv)])}
arqs.push(['reels.txt',e.encode(D.reels.map((r,i)=>'VÍDEO '+(i+1)+'\\nGancho: '+r.gancho+'\\nComo gravar: '+r.roteiro+'\\nLegenda: '+r.legenda).join('\\n\\n'))]);
const a=document.createElement('a');a.href=URL.createObjectURL(zip(arqs));a.download='presente-'+D.slug+'.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3e4);ping('baixou');b.textContent='ZIP baixado'}catch(x){b.textContent='Não deu certo, tente de novo'}b.disabled=false});
$('#bio').addEventListener('click',async(ev)=>{const b=ev.currentTarget;ping('copiou-bio');try{await navigator.clipboard.writeText(D.bio.texto);b.textContent='Bio copiada'}catch(x){prompt('Copie a bio:',D.bio.texto)}});
$('#cta').addEventListener('click',()=>ping('cta'))}
</script></body></html>`;
}
