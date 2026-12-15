export const diagnosisCss = `
:root{--paper:#f3f1e9;--white:#fcfbf6;--ink:#14241e;--soft:#526158;--line:#cdd5cc;--green:#075f46;--mint:#c7e6cc;--font: 'Trebuchet MS',Arial,sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 var(--font)}
a{color:var(--green);text-underline-offset:4px;overflow-wrap:anywhere}a:hover{text-decoration-thickness:2px}button,a.button{min-height:44px}
header,main,footer{max-width:1200px;margin:auto;padding-left:clamp(20px,5vw,72px);padding-right:clamp(20px,5vw,72px)}
header{min-height:84px;display:flex;align-items:center;justify-content:space-between;gap:20px;border-bottom:1px solid var(--line);font-size:12px;letter-spacing:.08em;text-transform:uppercase}
header b{font:700 27px/1 var(--font);letter-spacing:-.09em;text-transform:lowercase}header b:after{content:'●';color:#60ac80;font-size:8px;vertical-align:top;margin-left:5px}
.hero{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 220px;align-items:end;gap:45px;padding:clamp(72px,11vw,150px) 0 70px;border-bottom:1px solid var(--ink)}
.hero:before{content:'T / DIAGNÓSTICO';position:absolute;top:28px;right:0;color:var(--soft);font-size:11px;letter-spacing:.16em}
.eyebrow{display:block;color:var(--green);font-size:11px;font-weight:700;line-height:1.4;letter-spacing:.17em;text-transform:uppercase;margin-bottom:18px}
h1{max-width:860px;font:400 clamp(48px,7.4vw,104px)/.99 Georgia,serif;letter-spacing:-.065em;margin:0 0 32px;overflow-wrap:anywhere}
.hero p{font-size:clamp(17px,2vw,22px);line-height:1.45;max-width:690px;margin:0 0 13px}.hero .muted{font-size:14px;line-height:1.6;color:var(--soft)}
h2{font:400 clamp(34px,4.2vw,58px)/1.08 Georgia,serif;letter-spacing:-.045em;margin:0 0 24px;max-width:720px}
h3{font-size:19px;line-height:1.35;letter-spacing:-.025em;margin:0 0 6px}p{margin:8px 0 14px}small,.muted,.note{color:var(--soft)}
.score{border-left:1px solid var(--line);padding:0 0 4px 22px}.score strong{display:block;font:400 67px/1 Georgia,serif;letter-spacing:-.06em}.score small{display:block;margin-top:10px;font-size:11px;line-height:1.5}
nav{display:flex;flex-wrap:wrap;gap:8px 28px;padding:22px 0;border-bottom:1px solid var(--line);font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}nav a{color:var(--ink);text-decoration:none}nav a:hover{color:var(--green)}
section{padding:clamp(54px,8vw,100px) 0;border-bottom:1px solid var(--line);scroll-margin-top:20px}.split{display:grid;grid-template-columns:minmax(210px,.85fr) minmax(0,1.5fr);gap:clamp(28px,7vw,105px)}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 20px;padding:19px 0;border-top:1px solid var(--line)}.row b{font-size:16px}.row p{grid-column:1/-1;margin:2px 0 0;color:var(--soft);font-size:14px;overflow-wrap:anywhere}.status{font-size:11px;color:var(--green);font-weight:700;text-transform:uppercase;letter-spacing:.05em;align-self:start}
.row-detail{grid-column:1/-1;border:0;padding:0;margin-top:6px}.row-detail summary{min-height:35px;color:var(--green);font-size:12px}.row-detail p{font-size:12px}
#avaliacoes{background:var(--white);margin-left:calc(-1 * clamp(20px,5vw,72px));margin-right:calc(-1 * clamp(20px,5vw,72px));padding-left:clamp(20px,5vw,72px);padding-right:clamp(20px,5vw,72px)}
#avaliacoes>.row{max-width:850px}#site .note{max-width:340px}.note{font-size:13px;line-height:1.6;max-width:780px}
.plan{list-style:none;counter-reset:step;padding:0;margin-top:45px}.plan li{counter-increment:step;display:grid;grid-template-columns:55px minmax(0,1fr);gap:16px;padding:25px 0;border-top:1px solid var(--line);max-width:900px}.plan li:before{content:counter(step,decimal-leading-zero);color:var(--green);font:400 25px/1 Georgia,serif}.plan li p{max-width:700px}.plan li small{display:block;font-size:13px}.plan li .note{margin-top:15px}
.button{display:inline-flex;align-items:center;justify-content:center;padding:13px 21px;background:var(--mint);color:var(--ink);font-weight:700;font-size:13px;text-decoration:none;margin:8px 10px 8px 0}.button:hover{background:#a7d7b2}
.contact{background:var(--ink);color:var(--paper);border:0;padding:clamp(32px,6vw,70px);margin:70px 0 0}.contact h2{max-width:720px}.contact p{max-width:600px}.contact small{color:#bbcbc0}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:13px 8px;border-bottom:1px solid var(--line)}th{font-size:11px;letter-spacing:.08em;text-transform:uppercase}.table-scroll{overflow-x:auto}
details{border-top:1px solid var(--line);padding:10px 0}summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700}footer{padding-top:32px;padding-bottom:50px;color:var(--soft);font-size:12px}.print{background:transparent;border:1px solid var(--line);color:var(--ink);padding:9px 14px;cursor:pointer}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #a8661c;outline-offset:4px}
@media(max-width:720px){header{min-height:70px}.hero{grid-template-columns:1fr;gap:20px;padding:74px 0 42px}.hero:before{top:25px}.hero p{font-size:18px}.score{border-left:0;border-top:1px solid var(--line);padding:16px 0 0;display:flex;align-items:center;gap:18px}.score strong{font-size:44px}.score small{margin:0}nav{gap:10px 20px}.split{grid-template-columns:1fr;gap:10px}section{padding:52px 0}.plan li{grid-template-columns:38px 1fr}.contact{margin-top:45px}table{min-width:500px}}
@media(max-width:420px){h1{font-size:47px}.row{grid-template-columns:1fr}.status{grid-row:2}.row p{grid-row:3}.contact .button{display:flex;margin-right:0}}
@media print{body{background:white;color:#111;font-size:11pt}header,main,footer{max-width:none;padding-left:0;padding-right:0}.hero{padding:35px 0}.hero:before,nav,.button,.print{display:none}section{padding:25px 0;break-inside:avoid}#avaliacoes{background:white;margin:0;padding:25px 0}.contact{background:white;color:#111;border:1px solid #999;margin-top:25px}.contact small{color:#555}h1{font-size:44pt}h2{font-size:24pt}.score strong{font-size:32pt}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;
