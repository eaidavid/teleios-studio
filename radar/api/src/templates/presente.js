// Molde da página do presente · Agência Teleios
// Usado pela rota pública /presente/:slug (server.js) e pela ferramenta criar_presente (mcp.js).
// Todo texto vindo do lead passa por esc(); **negrito** vira <strong>.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

// ---------- cores: deriva a paleta inteira das 3 cores do Radar ----------
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgb2hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
function paleta({ fundo = '#F4EFE8', tinta = '#2B2118', destaque = '#B07A4A' } = {}) {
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
const ICON = {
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
const icon = (k, w = '42%', sw = 1.4) => `<svg style="width:${w}" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.estrela}</svg>`;

// ---------- desenhos do topo (um por segmento; "vitrine" serve pra qualquer loja) ----------
const FIGURA = {
  sofa: `<path class="d" d="M90 170v-60a30 30 0 0 1 30-30h280a30 30 0 0 1 30 30v60"/>
      <path class="d" d="M60 260v-70a32 32 0 0 1 64 0v30h272v-30a32 32 0 0 1 64 0v70a14 14 0 0 1-14 14H74a14 14 0 0 1-14-14z" fill="var(--car)"/>
      <path class="d" d="M124 220v-26a16 16 0 0 1 16-16h240a16 16 0 0 1 16 16v26"/><path class="d" d="M260 178v42"/><path class="d" d="M88 274v26M432 274v26"/>`,
  vitrine: `<path class="d" d="M80 140h360v160H80z" fill="var(--car)"/>
      <path class="d" d="M60 140l30-60h340l30 60z"/><path class="d" d="M60 140q30 30 60 0q30 30 60 0q30 30 60 0q30 30 60 0q30 30 60 0q30 30 60 0"/>
      <path class="d" d="M120 300v-110h90v110M260 190h140v80H260z"/>`,
};

// ---------- posts: arte pronta (imagem) ou versão tipográfica ----------
function post(p, P, d) {
  if (p.imagem) return `<img class="post" src="${esc(p.imagem)}" alt="${esc(p.alt || p.titulo)}" style="width:100%;object-fit:cover">`;
  if (p.tipo === 'avaliacao') return `<div class="post" style="background:var(--bg);color:var(--ink)">
      <p class="k" style="color:var(--car);font-size:6cqi;letter-spacing:.1em">★★★★★</p>
      <h3>"${esc(p.citacao)}"</h3>
      <p style="margin:4cqi 0 0;font-size:3.8cqi;font-weight:600">${esc(p.autor)} <span style="font-weight:400;color:var(--mute)">· cliente, no Google</span></p>
      <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;border-top:1.5px solid var(--ink);padding-top:3cqi"><span style="font-family:'Bricolage Grotesque';font-size:9cqi;font-weight:800;line-height:1">${esc(d.nota)}</span><span style="font-size:3cqi;text-align:right;color:var(--soft)">${esc(d.avaliacoes)} avaliações no Google<br>${esc(d.cidade)}</span></div>
    </div>`;
  if (p.tipo === 'citacao') return `<div class="post" style="background:var(--car);color:var(--onCar)">
      <p class="k">${esc(p.rotulo || '')}</p><h3>${esc(p.titulo)}</h3>
      <div style="margin-top:auto;background:var(--bg);color:var(--ink);border-radius:4cqi;padding:5cqi"><p style="margin:0;font-size:4cqi;font-weight:600;line-height:1.35">"${esc(p.citacao)}"</p><p style="margin:2cqi 0 0;font-size:3cqi;color:var(--soft)">${esc(p.autor)}</p></div>
    </div>`;
  // passos (padrão)
  return `<div class="post" style="background:var(--deep);color:var(--bg)">
      <p class="k" style="color:var(--gold)">${esc(p.rotulo || d.marca.toUpperCase())}</p><h3>${esc(p.titulo)}</h3>
      <div class="st">${(p.passos || []).map((s, i) => `<div><b>${i + 1}</b>${esc(s)}</div>`).join('')}</div>
      ${p.rodape ? `<p style="margin:5cqi 0 0;font-size:3cqi;color:var(--nightSoft)">${esc(p.rodape)}</p>` : ''}
    </div>`;
}

export function renderPresente(d) {
  const P = paleta(d.paleta);
  const wa = `https://wa.me/${String(d.whatsappAgencia).replace(/\D/g, '')}?text=${encodeURIComponent(`Oi! Vi o presente da ${d.marca} e quero ajuda com isso.`)}`;
  const vars = Object.entries(P).map(([k, v]) => `--${k}:${v}`).join(';');
  const fig = FIGURA[d.figura] || FIGURA.vitrine;
  const nMel = d.melhorias.itens.length;
  const bioLen = [...d.bio.texto].length;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Presente · ${esc(d.marca)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<script>document.documentElement.classList.add('js')</script>
<style>
:root{color-scheme:light;${vars}}
*{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:'Bricolage Grotesque',system-ui,sans-serif;margin:0;text-wrap:balance;letter-spacing:-.02em}
.wrap{max-width:1180px;margin:0 auto;padding-inline:max(5vw,18px)}
.lbl{font-size:14px;font-weight:600;color:var(--label);margin:0 0 14px}
.btn{display:inline-flex;align-items:center;gap:10px;min-height:48px;padding:0 26px;border-radius:999px;font:600 16px Inter,sans-serif;text-decoration:none;border:0;cursor:pointer;transition:transform .25s}
.btn:hover{transform:translateY(-2px)}.btn:focus-visible,a:focus-visible{outline:3px solid var(--car);outline-offset:3px}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em}.w>span{display:inline-block}
h2{font-size:clamp(32px,4.4vw,54px);line-height:1.04}
.txt{color:var(--soft);margin:20px 0 0;max-width:520px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
</style>
</head>
<body>
<style>
#intro{display:none}
.js #intro{display:flex;position:fixed;inset:0;z-index:50;background:var(--deep);color:var(--bg);flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px}
#intro p{font-family:'Bricolage Grotesque',sans-serif;font-size:clamp(26px,4.4vw,52px);font-weight:700;margin:0;line-height:1.1;position:absolute;max-width:900px;padding:0 24px;opacity:0}
#intro .from{font-size:clamp(15px,1.6vw,18px);font-family:Inter,sans-serif;font-weight:500;color:var(--gold);margin-top:28px;opacity:0}
#gift{width:min(260px,52vw);height:auto;overflow:visible;opacity:0}
#gift-wrap{display:flex;flex-direction:column;align-items:center}
#skip{position:absolute;right:20px;bottom:20px;background:transparent;color:var(--nightSoft);border:1px solid var(--nightLine);min-height:44px;padding:0 20px;border-radius:999px;font:500 14px Inter,sans-serif;cursor:pointer}
</style>
<div id="intro" aria-hidden="true">
  <p id="t1">Psiu.</p>
  <p id="t2">${esc(d.introFrase || `Alguém parou para olhar a ${d.marca} com calma.`)}</p>
  <div id="gift-wrap">
    <svg id="gift" viewBox="-20 -90 240 290" fill="none">
      <rect x="30" y="92" width="140" height="92" rx="6" fill="var(--car)"/><rect x="92" y="92" width="16" height="92" fill="var(--gold)"/>
      <g id="lid"><rect x="22" y="70" width="156" height="28" rx="6" fill="var(--car)" style="filter:brightness(1.12)"/><rect x="92" y="70" width="16" height="28" fill="var(--gold)"/>
      <path d="M100 70c-10-26-46-30-40-8 4 12 30 10 40 8zM100 70c10-26 46-30 40-8-4 12-30 10-40 8z" stroke="var(--gold)" stroke-width="7" stroke-linejoin="round"/></g>
    </svg>
    <span class="from" id="from">um presente da ${esc(d.assinatura || 'Agência Teleios')}</span>
  </div>
  <button id="skip" type="button">Pular</button>
</div>

<style>
.top{position:fixed;top:0;left:0;right:0;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px max(5vw,18px);background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(8px);font-size:14px}
.top b{font-family:'Bricolage Grotesque',sans-serif;font-size:17px}
#prog{position:absolute;left:0;bottom:0;height:2px;width:100%;background:var(--car);transform-origin:0 50%;transform:scaleX(0)}
.hero{min-height:100svh;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:40px;align-items:center;padding-top:90px;padding-bottom:60px}
.hero h1{font-size:clamp(44px,6.6vw,92px);line-height:.98}
.hero .sub{font-size:19px;color:var(--soft);max-width:560px;margin:26px 0 0}
.tease{margin-top:34px;display:flex;gap:22px;align-items:center;background:var(--ink);color:var(--bg);padding:20px 24px;border-radius:18px;text-decoration:none;max-width:560px}
.tease .n{flex:none;display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:color-mix(in srgb,var(--gold) 16%,var(--ink));font-family:'Bricolage Grotesque',sans-serif;font-size:38px;font-weight:800;color:var(--gold);line-height:1}
.tease .tx{flex:1 1 240px;line-height:1.45}.tease .go{color:var(--gold);font-weight:600;white-space:nowrap}
#fig{width:100%;height:auto;overflow:visible}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.chips a{font-size:14px;padding:8px 14px;border:1px solid var(--line);border-radius:999px;color:var(--ink);text-decoration:none}
@media(max-width:820px){.hero{grid-template-columns:1fr;padding-top:96px}.hero figure{order:-1;max-width:420px}.tease{flex-wrap:wrap}}
</style>
<header class="top"><b>${esc(d.marca)}</b><span style="color:var(--mute)">presente da ${esc(d.assinatura || 'Agência Teleios')}</span><i id="prog"></i></header>

<main>
<section class="wrap hero">
  <div>
    <p class="lbl">Um presente para vocês</p>
    <h1 class="split" id="h1">${esc(d.titulo || `Fizemos isso para a ${d.marca}. É de graça, e é de vocês.`)}</h1>
    <p class="sub fade">Uma bio nova, ${d.destaques.length} capas de destaque, ${d.posts.length} posts fixados e ${d.reels.length} ideias de Reels, tudo a partir do que os seus clientes escreveram no Google. Pode copiar e usar sem pagar nada.</p>
    <a class="tease fade" href="#melhorias"><span class="n">${nMel}</span><span class="tx">Leia até o fim. Lá embaixo tem <strong>${nMel} coisas que podem estar mandando cliente de vocês para outra loja.</strong></span><span class="go">Ver ↓</span></a>
    <nav class="chips fade" aria-label="Partes do presente"><a href="#bio">Bio</a><a href="#destaques">Destaques</a><a href="#posts">Posts fixados</a><a href="#reels">Reels</a><a href="#melhorias">O que melhorar</a></nav>
  </div>
  <figure style="margin:0">
    <svg id="fig" viewBox="0 0 520 360" role="img" aria-label="Desenho do negócio" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="260" cy="318" rx="230" ry="16" fill="var(--line)" stroke="none"/>
      ${fig}
      <g class="tape"><path d="M70 50h380" stroke="var(--car)" stroke-width="3"/><path d="M70 40v20M450 40v20" stroke="var(--car)" stroke-width="3"/><text x="260" y="34" text-anchor="middle" fill="var(--label)" stroke="none" font-family="Inter" font-weight="600" font-size="18">${esc(d.fita || 'feito para vocês')}</text></g>
    </svg>
  </figure>
</section>

<style>
.bio{background:var(--bg2);padding:clamp(70px,10vw,130px) 0}
.bio .wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}
.phone{background:var(--card);border-radius:34px;padding:26px;box-shadow:0 30px 60px -30px color-mix(in srgb,var(--ink) 35%,transparent);max-width:440px;justify-self:center;width:100%}
.prof{display:flex;gap:14px;align-items:center}.av{width:64px;height:64px;border-radius:50%;background:var(--ink);display:grid;place-items:center;flex:none}
#bioText{white-space:pre-line;margin:18px 0 0;min-height:6.4em;font-size:16px}
#bioText::after{content:'';display:inline-block;width:2px;height:1em;background:var(--car);margin-left:2px;vertical-align:-2px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
@media(max-width:820px){.bio .wrap{grid-template-columns:1fr}}
</style>
<section class="bio" id="bio">
  <div class="wrap">
    <div>
      <p class="lbl">A bio</p>
      <h2 class="split">Quem chega no perfil precisa entender em 3 segundos o que vocês fazem.</h2>
      <p class="txt fade">${rich(d.bio.explicacao)}</p>
    </div>
    <div class="phone fade">
      <div class="prof"><div class="av">${icon(d.destaques[0]?.icone, '30px', 1.6)}</div><strong>${esc(d.bio.nome)}</strong></div>
      <p id="bioText" aria-live="polite">${esc(d.bio.texto)}</p>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:22px">
        <button class="btn" id="copy" type="button" style="background:var(--ink);color:var(--bg)">Copiar bio</button>
        <span style="font-size:14px;color:var(--mute)">${bioLen} de 150 caracteres</span>
      </div>
    </div>
  </div>
</section>

<style>
.dest{padding-block:clamp(70px,10vw,130px)}
.circles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px;margin-top:56px;text-align:center}
.circ{width:min(150px,100%);aspect-ratio:1;margin:0 auto;border-radius:50%;background:var(--ink);display:grid;place-items:center;box-shadow:0 0 0 6px var(--bg),0 0 0 8px var(--car);transition:transform .35s;overflow:hidden}
.circ img{width:100%;height:100%;object-fit:cover}
.circ:hover{transform:translateY(-8px) rotate(-4deg)}
.dest h3{font-size:20px;margin-top:20px}.dest .s{font-size:15px;color:var(--mute);margin:4px 0 0}
@media(max-width:700px){.circles{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:40px}}
</style>
<section class="dest wrap" id="destaques">
  <p class="lbl">As capas de destaque</p>
  <h2 class="split" style="max-width:820px">${d.destaques.length} destaques que respondem o que todo cliente pergunta antes de pedir orçamento.</h2>
  <div class="circles">
    ${d.destaques.map(x => `<div class="ci"><div class="circ">${x.imagem ? `<img src="${esc(x.imagem)}" alt="">` : icon(x.icone)}</div><h3>${esc(x.titulo)}</h3><p class="s">${esc(x.sub)}</p></div>`).join('\n    ')}
  </div>
</section>

<style>
.posts{background:var(--ink);color:var(--bg);overflow:hidden}
.posts .head{padding-top:clamp(70px,9vw,110px)}
.posts .lbl{color:var(--gold)}
.rail{display:flex;gap:32px;padding:56px max(5vw,18px) clamp(70px,9vw,110px);padding-inline-start:max(max(5vw,18px),calc((100vw - 1180px)/2 + max(5vw,18px)));width:max-content}
.pc{width:min(420px,78vw);flex:none;container-type:inline-size}
.post{aspect-ratio:4/5;border-radius:16px;padding:8cqi;display:flex;flex-direction:column;overflow:hidden}
.post .k{font-size:2.6cqi;font-weight:600;letter-spacing:.12em;margin:0}
.post h3{font-size:9.6cqi;line-height:1.02;font-weight:800;margin-top:5cqi}
.post .st{margin-top:auto;display:flex;flex-direction:column;gap:2.6cqi}
.post .st div{display:flex;gap:3cqi;align-items:center;border-top:1px solid var(--nightLine);padding-top:2.6cqi;font-size:3.6cqi}
.post .st b{font-family:'Bricolage Grotesque',sans-serif;font-size:5.6cqi;color:var(--gold);width:6cqi}
.pc p{margin:16px 0 0;color:var(--nightSoft);font-size:15px}.pc>p strong{color:var(--bg)}
@media(max-width:820px){.posts .railbox{overflow-x:auto;scroll-snap-type:x mandatory}.pc{scroll-snap-align:center}}
</style>
<section class="posts" id="posts">
  <div class="wrap head">
    <p class="lbl">Os posts fixados</p>
    <h2 class="split" style="max-width:820px">Os ${d.posts.length} primeiros posts do perfil são a vitrine da loja.</h2>
  </div>
  <div class="railbox"><div class="rail" id="rail">
    ${d.posts.map(p => `<div class="pc">${post(p, P, d)}<p><strong>${esc(p.nome)}.</strong> ${esc(p.porque)}</p></div>`).join('\n    ')}
  </div></div>
</section>

<style>
.reels{padding-block:clamp(70px,10vw,130px)}
.rgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:56px}
.rc{background:var(--card);border-radius:28px;padding:24px;box-shadow:0 24px 50px -34px color-mix(in srgb,var(--ink) 40%,transparent);display:flex;flex-direction:column}
.scr{aspect-ratio:9/12;border-radius:18px;background:var(--ink);color:var(--bg);display:flex;align-items:flex-end;padding:22px;position:relative;overflow:hidden}
.scr::before{content:'';position:absolute;top:16px;left:50%;width:44px;height:5px;border-radius:9px;background:var(--nightLine);transform:translateX(-50%)}
.scr img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.scr h3{font-size:clamp(22px,2.2vw,28px);line-height:1.12;position:relative}
.rc .p{font-size:15px;color:var(--soft);margin:18px 0 0}.rc .l{font-size:14px;color:var(--mute);margin:10px 0 0}
@media(max-width:900px){.rgrid{grid-template-columns:1fr;max-width:460px}}
</style>
<section class="reels wrap" id="reels">
  <p class="lbl">As ideias de Reels</p>
  <h2 class="split" style="max-width:820px">${d.reels.length} vídeos que dá pra gravar com o celular, no próprio negócio.</h2>
  <div class="rgrid">
    ${d.reels.map((r, i) => `<article class="rc"><div class="scr"${i === 1 ? ' style="background:var(--car);color:var(--onCar)"' : ''}>${r.imagem ? `<img src="${esc(r.imagem)}" alt="">` : ''}<h3>"${esc(r.gancho)}"</h3></div><p class="p">${esc(r.roteiro)}</p><p class="l">Legenda: ${esc(r.legenda)}</p></article>`).join('\n    ')}
  </div>
</section>

<style>
.mel{background:var(--night);color:var(--bg);padding:clamp(80px,11vw,150px) 0}
.mel .lbl{color:var(--gold)}.mel .txt{color:var(--nightSoft)}
.item{display:grid;grid-template-columns:clamp(80px,14vw,180px) minmax(0,1fr);gap:28px;align-items:start;border-top:1px solid var(--nightLine);padding:36px 0}
.item .big{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:clamp(80px,13vw,170px);line-height:.8;color:var(--gold)}
.item h3{font-size:clamp(22px,2.6vw,32px);line-height:1.15}.item p{color:var(--nightSoft);margin:12px 0 0;max-width:560px}
.cta{margin-top:64px;background:var(--bg);color:var(--ink);border-radius:28px;padding:clamp(28px,4vw,52px);display:flex;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between}
.cta h3{font-size:clamp(26px,3vw,38px)}
</style>
<section class="mel" id="melhorias">
  <div class="wrap">
    <p class="lbl">O que melhorar</p>
    <h2 class="split" style="max-width:880px;font-size:clamp(36px,5vw,64px)">${nMel} coisas que podem estar mandando cliente de vocês para outra loja.</h2>
    <p class="txt fade">${rich(d.melhorias.intro)}</p>
    <div style="margin-top:56px">
      ${d.melhorias.itens.map((m, i) => `<div class="item"><span class="big">${i + 1}</span><div><h3>${esc(m.titulo)}</h3><p>${esc(m.texto)}</p></div></div>`).join('\n      ')}
    </div>
    <div class="cta fade">
      <div style="flex:1 1 420px"><h3>Quer que a gente resolva isso com vocês?</h3><p style="margin:10px 0 0;color:var(--soft)">Sem compromisso. A primeira conversa é pra mostrar o caminho, e o presente continua sendo de vocês.</p></div>
      <a class="btn" id="cta" href="${esc(wa)}" style="background:var(--ink);color:var(--bg);min-height:56px;font-size:18px">Quero ajuda com isso</a>
    </div>
  </div>
</section>
</main>

<footer class="wrap" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:28px;padding-bottom:28px;font-size:14px;color:var(--mute)">
  <span>Feito pela ${esc(d.assinatura || 'Agência Teleios')} para a ${esc(d.marca)}</span><span>agenciateleios.com.br</span>
</footer>

<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"></script>
<script>
{
const EVT = ${JSON.stringify(d.eventos || '')};
const ping = tipo => { if (!EVT) return; try { navigator.sendBeacon(EVT + '?e=' + tipo); } catch (e) {} };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const intro = document.getElementById('intro');
const bio = document.getElementById('bioText');
const bioFull = bio.textContent;
document.getElementById('copy').addEventListener('click', async e => {
  ping('copiou-bio');
  try { await navigator.clipboard.writeText(bioFull); e.target.textContent = 'Bio copiada!'; }
  catch (err) { e.target.textContent = 'Selecione e copie'; }
});
document.getElementById('cta').addEventListener('click', () => ping('cta'));
document.querySelectorAll('.split').forEach(el => {
  el.innerHTML = el.textContent.trim().split(/\\s+/).map(w => '<span class="w"><span>' + w.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])) + '</span></span>').join(' ');
});
const melhorias = document.getElementById('melhorias');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { ping('chegou-fim'); io.disconnect(); } }, { threshold: .3 });
  io.observe(melhorias);
}
const ok = typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined';
if (!ok || reduce) { intro.remove(); } else {
  gsap.registerPlugin(ScrollTrigger);
  document.body.style.overflow = 'hidden';
  document.querySelectorAll('#fig .d').forEach(p => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; });
  gsap.set('#fig .d', { fillOpacity: 0 });
  gsap.set('#fig .tape', { opacity: 0, y: 10 });
  gsap.set('#h1 .w > span', { yPercent: 110, rotate: 4 });
  gsap.set('.hero .fade', { opacity: 0, y: 24 });
  const heroIn = () => {
    document.body.style.overflow = '';
    gsap.timeline()
      .to('#h1 .w > span', { yPercent: 0, rotate: 0, duration: .9, ease: 'expo.out', stagger: .045 })
      .to('#fig .d', { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut', stagger: .12 }, '-=.7')
      .to('#fig .d', { fillOpacity: 1, duration: .6 }, '-=.4')
      .to('#fig .tape', { opacity: 1, y: 0, duration: .6 }, '-=.3')
      .to('.hero .fade', { opacity: 1, y: 0, duration: .7, stagger: .1, ease: 'power3.out' }, '-=1.4');
  };
  const tl = gsap.timeline({ onComplete: heroIn });
  tl.to('#t1', { opacity: 1, duration: .5 })
    .to('#t1', { opacity: 0, y: -16, duration: .4, delay: .7 })
    .fromTo('#t2', { y: 16 }, { opacity: 1, y: 0, duration: .6 })
    .to('#t2', { opacity: 0, y: -16, duration: .4, delay: 1.1 })
    .fromTo('#gift', { scale: .4, rotate: -12 }, { opacity: 1, scale: 1, rotate: 0, duration: .8, ease: 'back.out(1.8)' })
    .to('#gift', { rotate: 4, duration: .08, repeat: 5, yoyo: true })
    .to('#lid', { y: -70, rotate: -14, svgOrigin: '30 98', duration: .7, ease: 'power3.out' }, '+=.2')
    .to('#from', { opacity: 1, duration: .6 }, '-=.3')
    .to(intro, { yPercent: -100, duration: 1, ease: 'expo.inOut', delay: 1 });
  document.getElementById('skip').addEventListener('click', () => { tl.progress(1); });
  gsap.to('#prog', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } });
  document.querySelectorAll('section:not(.hero) .split').forEach(t => {
    gsap.from(t.querySelectorAll('.w > span'), { yPercent: 110, rotate: 3, duration: .9, ease: 'expo.out', stagger: .04, scrollTrigger: { trigger: t, start: 'top 82%' } });
  });
  gsap.utils.toArray('section:not(.hero) .fade').forEach(el => {
    gsap.from(el, { opacity: 0, y: 40, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  ScrollTrigger.create({ trigger: '.phone', start: 'top 70%', once: true, onEnter: () => {
    const o = { n: 0 }; bio.textContent = '';
    gsap.to(o, { n: bioFull.length, duration: 2.6, ease: 'none', onUpdate: () => { bio.textContent = bioFull.slice(0, Math.round(o.n)); } });
  }});
  gsap.from('.ci', { scale: .3, rotate: -40, opacity: 0, duration: .9, ease: 'back.out(1.6)', stagger: .12, scrollTrigger: { trigger: '.circles', start: 'top 80%' } });
  ScrollTrigger.matchMedia({ '(min-width: 821px)': () => {
    const rail = document.getElementById('rail');
    const dist = () => Math.max(0, rail.scrollWidth - innerWidth);
    gsap.to(rail, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '#posts', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: .6, invalidateOnRefresh: true } });
    gsap.from('.post', { rotate: i => [-5, 3, -3, 4][i % 4], duration: 1, scrollTrigger: { trigger: '#posts', start: 'top 60%' } });
  }});
  gsap.from('.rc', { y: 120, rotate: i => [-6, 0, 6][i % 3], opacity: 0, duration: 1, ease: 'power3.out', stagger: .15, scrollTrigger: { trigger: '.rgrid', start: 'top 82%' } });
  gsap.utils.toArray('.item').forEach(it => {
    gsap.from(it.querySelector('.big'), { scale: .4, opacity: 0, transformOrigin: '0 100%', ease: 'none', scrollTrigger: { trigger: it, start: 'top 90%', end: 'top 55%', scrub: true } });
    gsap.from(it.querySelector('div'), { x: 60, opacity: 0, ease: 'none', scrollTrigger: { trigger: it, start: 'top 88%', end: 'top 60%', scrub: true } });
  });
}
}
</script>
</body>
</html>`;
}
