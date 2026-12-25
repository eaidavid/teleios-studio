// Regras comerciais da Vitrine Teleios, usadas pelo servidor e pelo painel.
// Fonte: "Vitrine Teleios · plano comercial completo" (24/12/2026).
// Sem rede e sem dependência de navegador: dá para testar tudo isoladamente.

/* ---------- a oferta ---------- */
export const OFERTA = {
  nome: 'Vitrine Teleios',
  frase: 'A gente deixa sua loja fácil de achar e fácil de pedir orçamento, no Google, no site e no Instagram.',
  implantacao: 1497, parcelas: 3, valorParcela: 529, mensalidade: 497, implantacaoLancamento: 747,
  prazoDias: 7, vigenciaMeses: 6, vencimento: 10, validadeDias: 7,
};
export const ESCOPO = [
  { parte: 'Google (perfil do Maps)', uma: 'Categoria certa, serviços, horário, descrição, 20 fotos boas, link do site e do WhatsApp', mes: 'Responder toda avaliação nova em até 48 h, 4 postagens no perfil, trocar fotos' },
  { parte: 'Pedido de avaliação', uma: 'Mensagem pronta e link curto para mandar a clientes antigos', mes: 'Lembrete para os clientes que receberam móvel no mês' },
  { parte: 'Site de 1 página', uma: 'Fotos reais, serviços, avaliações, bairros atendidos e botão de orçamento no WhatsApp. Domínio .com.br no nome da loja', mes: 'Hospedagem, backup e até 2 trocas de texto ou foto' },
  { parte: 'Instagram', uma: 'Bio, link, 4 capas de destaque e 9 posts de base (3 fixados)', mes: 'Trocar os destaques quando tiver obra nova' },
  { parte: 'Relatório', uma: 'Instalação da contagem de cliques no WhatsApp', mes: 'Uma tela todo dia 5, mandada no WhatsApp' },
];
export const FORA = [
  'Postar no Instagram toda semana, gravar vídeo e editar Reels (é o adicional de conteúdo)',
  'Gerenciar anúncio pago (é o adicional de anúncio, e a verba é da loja)',
  'Loja virtual, sistema de orçamento ou catálogo com preço',
  'Prometer posição no Google: ninguém controla isso',
  'Fotógrafo: as fotos são da loja, com o passo a passo que a gente manda',
  'Registro do domínio .com.br, pago pela loja e no nome dela',
];

/* ---------- funil ---------- */
export const MOTIVOS = [
  { id: 'preco', label: 'Preço' },
  { id: 'ja_tem', label: 'Já tem quem faça' },
  { id: 'nao_responde', label: 'Não responde' },
  { id: 'nao_e_momento', label: 'Não é o momento' },
];
export const motivoOk = (m) => MOTIVOS.some((x) => x.id === m);

/* ---------- mensagens do plano ---------- */
export const MODELOS = [
  { id: 'primeira', versao: 'A', quando: 'Primeiro contato', texto: 'Opa, {saudacao}! É da {loja}?' },
  { id: 'primeira', versao: 'B', quando: 'Primeiro contato (versão B)', texto: 'Oi, {saudacao}! Esse é o WhatsApp da {loja}?' },
  { id: 'respondeu', quando: 'Quando responderem', texto: 'Sou o David, aqui de Aparecida. Tava vendo as lojas de planejados da região e caí no perfil de vocês, o pessoal elogia muito {elogio}. Montei uma bio e umas artes pro Insta de vocês, de presente mesmo. Quer que eu te mande?' },
  { id: 'presente', quando: 'Depois do “pode”', texto: 'Tá aqui ó: {link}. Fica à vontade pra usar o que quiser.' },
  { id: 'abriu', quando: 'Abriu e não respondeu (dia 2)', texto: 'Conseguiu ver? Achei que a bio nova ficou bem a cara de vocês' },
  { id: 'abriu2', quando: 'Abriu 2 vezes ou mais', texto: 'Vi que você deu uma olhada de novo. Quer que eu te mostre em 10 minutos como ficaria o resto (Google e site)? Posso te ligar amanhã de manhã?' },
  { id: 'dia2', quando: 'Não respondeu a 1ª (dia 2)', texto: 'Oi! Tentei falar com vocês sobre o Google da loja. É nesse número mesmo?' },
  { id: 'dia5', quando: 'Última (dia 5)', texto: 'Vou parar de te chamar pra não incomodar. Se um dia quiser o material, é só me responder aqui.' },
  { id: 'preco', quando: 'Pediu preço', texto: 'O pacote completo fica R$ 1.497 pra montar (ou 3× R$ 529) e R$ 497 por mês. Entra Google, site, Instagram e relatório todo mês. Posso te mandar a proposta certinha com o nome da loja?' },
  { id: 'pensar', quando: 'Disse que vai pensar', texto: 'Claro. Qual a sua maior dúvida hoje: o preço, o prazo ou se vai funcionar? Assim eu te mando só o que importa.' },
];
export const modelo = (id, versao) => MODELOS.find((m) => m.id === id && (!versao || m.versao === versao)) || MODELOS.find((m) => m.id === id);

/* Hora de Brasília, sem depender do fuso do servidor (os containers rodam em UTC) */
const FUSO = 'America/Sao_Paulo';
export function agoraBR(at = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  const dia = `${p.year}-${p.month}-${p.day}`;
  return { dia, hora: Number(p.hour), min: Number(p.minute), semana: new Date(`${dia}T12:00:00Z`).getUTCDay() };
}
/* O Brasil não tem horário de verão desde 2019: Brasília é sempre UTC-3 */
export const instanteBR = (dia, hhmm = '09:00') => Date.parse(`${dia}T${hhmm}:00-03:00`);
export const somaDias = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export function somaMeses(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}
/* Páscoa (algoritmo de Meeus/Butcher), para achar os feriados nacionais móveis */
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
const FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
export const feriado = (dia) => FIXOS.includes(dia.slice(5)) || dia === somaDias(pascoa(Number(dia.slice(0, 4))), -2);
export const diaUtil = (dia) => { const s = new Date(`${dia}T12:00:00Z`).getUTCDay(); return s !== 0 && s !== 6 && !feriado(dia); };
export function somaUteis(dia, n) { let d = dia; let falta = n; while (falta > 0) { d = somaDias(d, 1); if (diaUtil(d)) falta--; } return d; }

export const saudacao = (at) => { const h = agoraBR(at).hora; return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite'; };
export const notaBR = (n) => (Number(n) > 0 ? Number(n).toFixed(1).replace('.', ',') : '');
export const nomeLoja = (l) => l?.brandName || l?.name || 'loja';
const ELOGIOS = [[/atendimento|atencios|educad/i, 'o atendimento'], [/acabamento/i, 'o acabamento'], [/prazo|pontual/i, 'a pontualidade'], [/qualidade/i, 'a qualidade'], [/montag|montad/i, 'a montagem'], [/projeto/i, 'os projetos']];
/* Só cita um elogio que existe de verdade numa avaliação boa do Google */
export function elogioReal(l) {
  const bons = (l?.reviewSamples || []).filter((r) => Number(r.rating) >= 4 && r.text);
  for (const [re, frase] of ELOGIOS) if (bons.some((r) => re.test(r.text) && !/\b(não|nao|péssim|pessim|ruim)\b/i.test(r.text))) return frase;
  return '';
}
export function preencher(texto, lead, { link = '', at } = {}) {
  const elogio = elogioReal(lead);
  return String(texto)
    .replace(/, o pessoal elogia muito \{elogio\}/g, elogio ? `, o pessoal elogia muito ${elogio}` : '')
    .replace(/\{elogio\}/g, elogio || 'vocês')
    .replace(/\{saudacao\}/g, saudacao(at)).replace(/\{(loja|empresa)\}/g, nomeLoja(lead))
    .replace(/\{nota\}/g, notaBR(lead?.rating)).replace(/\{avaliacoes\}/g, String(lead?.reviews || ''))
    .replace(/\{link\}/g, link || lead?.presente || '');
}

/* ---------- roteiro da ligação ---------- */
export function problemas(l) {
  const f = l?.intelligence?.fields || {}, checks = l?.intelligence?.audit?.checks || {}, out = [];
  if (!l?.website && !l?.websiteUrl) out.push({ id: 'site', curto: 'não acha um site de vocês', texto: 'O perfil da loja no Google não leva para nenhum site.' });
  else for (const [id, texto, curto] of [['viewport', 'O site atual não está preparado para o celular, onde a maioria procura.', 'abre um site que não encaixa no celular'], ['contact', 'O site não mostra um jeito claro de pedir orçamento.', 'não acha como pedir orçamento no site'], ['https', 'O site abre sem o cadeado de segurança do navegador.', 'vê o site sem o cadeado de segurança']]) if (checks[id]?.passed === false) out.push({ id, texto, curto });
  if (Number(l?.social?.lastPostDays) > 30) out.push({ id: 'insta', curto: 'encontra o Instagram parado', texto: `O Instagram está há ${l.social.lastPostDays} dias sem publicação.` });
  else if (!l?.instagram && f.instagram?.status === 'not_found') out.push({ id: 'insta', curto: 'não encontra o Instagram de vocês', texto: 'Não achamos o Instagram da loja a partir do perfil do Google.' });
  if (Number(l?.unanswered) > 20) out.push({ id: 'respostas', curto: 'vê avaliação sem resposta', texto: `${l.unanswered}% das avaliações do Google estão sem resposta.` });
  return out;
}
export function roteiro(l) {
  const nome = nomeLoja(l), p = problemas(l).slice(0, 2).map((x) => x.curto).join(' e ');
  const nota = notaBR(l?.rating);
  const prova = nota && l.reviews ? `a de vocês tem nota ${nota} com ${l.reviews} avaliações` : 'caí na de vocês';
  return [
    { t: 'Abertura', x: `${saudacao().replace(/^./, (c) => c.toUpperCase())}! É da ${nome}? (espera) Aqui é o David, de Aparecida. Rapidinho: é com você que eu falo sobre o Google e o Instagram da loja, ou com outra pessoa?` },
    { t: 'O motivo', x: `Eu tava olhando as lojas de planejados aqui da região e ${prova}.${p ? ` Só que quem pesquisa ${l?.city ? `“planejados em ${l.city}”` : 'no Google'} ${p}.` : ''}` },
    { t: 'O presente', x: 'Eu montei um material com o nome da loja: uma bio nova, umas capas e umas ideias de post. É de graça mesmo, pode usar. Te mando no WhatsApp?' },
    { t: 'Fechamento', x: 'Esse número é WhatsApp? Te mando em 5 minutos. Qual seu nome mesmo?' },
  ];
}
export const OBJECOES = [
  { diz: 'Já me ligaram ontem', responde: 'Imagino, deve ligar gente todo dia, né? Por isso eu nem vou te vender nada agora. A diferença é que eu já fiz o material pra loja de vocês, com as avaliações dos seus clientes. Te mando, você olha quando der. Se não servir, é só apagar.' },
  { diz: 'É o povo do “primeiro lugar no Google”?', responde: 'Eu não faço isso, ninguém consegue prometer isso. Eu arrumo o que já é de vocês: o perfil do Google, o Instagram e um site simples pra pedir orçamento.' },
  { diz: 'Manda no WhatsApp', responde: 'Mando sim, é justamente isso. Qual seu nome pra eu salvar?' },
  { diz: 'Quanto custa?', responde: 'O material que eu fiz é de graça. Se depois quiser que eu deixe tudo pronto, o pacote fica R$ 497 por mês com tudo dentro. Mas olha o material primeiro; se não fizer sentido, nem precisa falar de preço.' },
  { diz: 'Já tenho alguém que cuida', responde: 'Que bom. Então o material serve pra essa pessoa também, pode repassar.' },
  { diz: 'Não tenho tempo', responde: 'É por isso mesmo: a gente faz tudo e você só aprova pelo WhatsApp. Te mando e você vê em 2 minutos.' },
  { diz: 'Não tenho interesse', responde: 'Tranquilo, obrigado pelo tempo. Posso te mandar só o material, sem compromisso?' },
  { diz: 'O dono não está', responde: 'Tranquilo. Qual o melhor horário pra falar com ele? E o nome dele?' },
];

/* ---------- resultado da ligação: cada um já agenda o próximo passo ---------- */
export const RESULTADOS = [
  { id: 'nao_atendeu', label: 'Não atendeu', passo: 'Ligar no próximo dia útil', tipo: 'ligar', uteis: 1 },
  { id: 'ja_ligaram', label: 'Já me ligaram', passo: 'Ligar de novo em 2 dias úteis', tipo: 'ligar', uteis: 2 },
  { id: 'dono_fora', label: 'Dono não estava', passo: 'Ligar no próximo dia útil', tipo: 'ligar', uteis: 1 },
  { id: 'pediu_whatsapp', label: 'Pediu WhatsApp', passo: 'Mandar o presente agora', tipo: 'whatsapp', uteis: 0, bom: true },
  { id: 'quer_proposta', label: 'Quer proposta', passo: 'Gerar a proposta agora', tipo: 'proposta', uteis: 0, bom: true },
  { id: 'nao_quer', label: 'Não quer', passo: 'Vai para Perdidas, com o motivo', tipo: null, ruim: true },
];
export function proximaLigacao(resultado, at = Date.now()) {
  const r = RESULTADOS.find((x) => x.id === resultado);
  if (!r?.tipo) return null;
  if (!r.uteis) return { tipo: r.tipo, due: at };
  const { dia, hora } = agoraBR(at);
  // quem não atendeu de manhã costuma atender à tarde, e vice-versa
  return { tipo: r.tipo, due: instanteBR(somaUteis(dia, r.uteis), hora < 12 ? '14:00' : '09:00') };
}

/* ---------- triagem: separa a resposta por intenção ---------- */
const semAcento = (t) => ` ${String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$?]+/g, ' ').trim()} `;
/* Palavra inteira: "comparar" não pode virar "parar" */
export function pediuParaParar(texto, lista = '') {
  const t = semAcento(texto), n = t.trim().split(' ').length;
  return String(lista).split(',').map((x) => semAcento(x)).filter((x) => x.trim()).some((x) => {
    if (!t.includes(x)) return false;
    // "vou sair agora, te chamo" não é pedido para parar
    if (x.trim() === 'sair' && n > 3) return / (quero|pode|favor|como) (me )?sair | sair (da|dessa|desta) lista /.test(t);
    return true;
  });
}
const NAO = / (nao (quero|precis\w*|tenho interesse|temos interesse|me interess\w*|interessa|obrigad\w*)|sem interesse|ja (tenho|temos|tem) (quem|alguem|agencia|uma pessoa|gente|site)|dispenso|deixa (pra|para) (la|depois)|agora nao|no momento nao|nao e o momento) /;
const LIGA = / (me (liga|ligue|ligar)|(pode|podem|poderia) (me )?ligar|liga (pra|para) (mim|ca|nos)|liga (mais tarde|amanha|depois|aqui)|prefiro (por )?(ligacao|telefone)) /;
const QUER = / (quero|queremos|pode mandar|pode sim|pode|manda|mande|manda ai|tenho interesse|temos interesse|me interess\w*|bora|vamos|fechado|fechar|claro|com certeza|gostei|adorei|amei|top|show|sim|aceito) /;
const DUVIDA = /\?| (quanto|qual|quais|como|quem|onde|quando|por que|porque|preco|valor|custa|de onde|exemplo|exemplos|duvida) /;
export function classificar(texto, optOut = '') {
  if (pediuParaParar(texto, optOut)) return 'sem_interesse';
  const t = semAcento(texto);
  if (NAO.test(t) || /^ nao $/.test(t)) return 'sem_interesse';
  if (LIGA.test(t)) return 'ligacao';
  if (/ (quanto|preco|valor|custa|orcamento|proposta) /.test(t)) return 'interessado';
  if (/\?/.test(t)) return 'duvida';
  if (QUER.test(t)) return 'interessado';
  if (DUVIDA.test(t)) return 'duvida';
  return 'neutro';
}
export const PESO_INTENCAO = { interessado: 0, ligacao: 1, duvida: 2, neutro: 3, sem_interesse: 4 };

/* Conversa esperando você: a última fala é do cliente e ninguém encerrou */
export function esperando(msgs, controle) {
  if (controle === 'done') return false;
  const m = (msgs || []).filter((x) => !x.sys).at(-1);
  return m?.t === 'in';
}

/* ---------- nota e filtro ---------- */
export const NOTA_MIN = 4.7, AVALIACOES_MIN = 15;
export const celular = (fone) => { let d = String(fone || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); return d.length === 11 && d[2] === '9'; };
export const prontoParaPresente = (l) => Number(l.rating) >= NOTA_MIN && Number(l.reviews) >= AVALIACOES_MIN && !!l.instagram && l.whatsapp !== false && celular(l.phone)
  && !l.blocked && !l.foraDoNicho && !l.presente && !['won', 'lost'].includes(l.stage);

/* ---------- implantação do cliente ---------- */
export const CHECKLIST = [
  { id: 'entrada', fase: 0, t: 'Pagamento de entrada recebido' },
  { id: 'acessos', fase: 0, t: 'Acessos: Google, Instagram e Registro.br' },
  { id: 'fotos', fase: 0, t: 'Fotos: 10 de móveis, 3 da equipe, 1 da fachada e o logo' },
  { id: 'd1', fase: 1, t: 'Kickoff de 30 min', x: 'Serviços, bairros atendidos, horário e diferencial' },
  { id: 'd2', fase: 2, t: 'Google', x: 'Perfil do Maps completo e avaliações antigas respondidas' },
  { id: 'd3', fase: 3, t: 'Fotos e textos', x: '20 melhores fotos, textos do site e bio' },
  { id: 'd4', fase: 4, t: 'Site', x: 'Página montada e link de prévia no WhatsApp' },
  { id: 'd5', fase: 5, t: 'Instagram', x: 'Bio, capas de destaque e 9 posts para aprovação' },
  { id: 'd6', fase: 6, t: 'Ajustes', x: 'Uma rodada, juntando tudo que o cliente pediu' },
  { id: 'd7', fase: 7, t: 'Entrega', x: 'Site no ar, posts publicados, pedido de avaliação e 2ª metade cobrada' },
];
/* O prazo só começa quando chegam a entrada, os acessos e as fotos */
export const podeIniciar = (feitos) => ['entrada', 'acessos', 'fotos'].every((k) => feitos?.[k]);

export const reais = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 2 });
export const dataBR = (d) => { const s = typeof d === 'number' || d instanceof Date ? agoraBR(+d).dia : String(d || '').slice(0, 10); return s ? s.split('-').reverse().join('/') : ''; };

/* CPF ou CNPJ com dígito verificador. O CNPJ aceita letras, no formato novo da Receita. */
export function documentoValido(v) {
  const s = String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (/^(.)\1+$/.test(s)) return false;
  if (/^\d{11}$/.test(s)) {
    const dv = (n) => { let t = 0; for (let i = 0; i < n; i++) t += Number(s[i]) * (n + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === Number(s[9]) && dv(10) === Number(s[10]);
  }
  if (/^[0-9A-Z]{12}\d{2}$/.test(s)) {
    const dv = (n) => { let p = n - 7, t = 0; for (let i = 0; i < n; i++) { t += (s.charCodeAt(i) - 48) * p; p = p === 2 ? 9 : p - 1; } const r = t % 11; return r < 2 ? 0 : 11 - r; };
    return dv(12) === Number(s[12]) && dv(13) === Number(s[13]);
  }
  return false;
}
