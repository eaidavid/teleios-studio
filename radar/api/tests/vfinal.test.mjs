// Radar vFINAL: regras puras + o caminho do primeiro ao último clique, num Postgres descartável.
// RADAR_TEST_DATABASE_URL=postgres://... node --test tests/vfinal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import * as c from '../../web/src/data/comercial.js';
import { capOpportunity } from '../../web/src/data/intelligence.js';
import { pixCopiaECola, crc16, normalizarChave } from '../src/pix.js';

test('triagem separa intenção e não confunde "comparar" com "parar"', () => {
  const fora = 'parar, não tenho interesse, sair';
  for (const [t, e] of [['vou comparar os preços', 'neutro'], ['Parar', 'sem_interesse'], ['Pode mandar!', 'interessado'], ['quanto custa?', 'interessado'], ['me liga amanhã', 'ligacao'], ['já tenho quem cuida', 'sem_interesse'], ['quem é?', 'duvida'], ['vou sair agora, te chamo', 'neutro'], ['Não', 'sem_interesse']]) assert.equal(c.classificar(t, fora), e, t);
  assert.equal(c.pediuParaParar('vou comparar', fora), false);
  assert.equal(c.pediuParaParar('quero sair dessa lista', fora), true);
});
test('datas: feriados, dias úteis, meses e retorno da ligação', () => {
  assert.ok(c.feriado('2027-03-26')); assert.equal(c.somaUteis('2026-12-24', 1), '2026-12-28'); assert.equal(c.somaMeses('2027-08-31', 6), '2028-02-29');
  assert.equal(new Date(c.proximaLigacao('ja_ligaram', Date.parse('2026-12-24T17:00:00-03:00')).due).toISOString(), '2026-12-29T12:00:00.000Z');
  assert.equal(c.agoraBR(Date.parse('2026-12-25T02:00:00Z')).dia, '2026-12-24');
});
test('teto da nota, documento e Pix', () => {
  assert.equal(capOpportunity(77, { rating: 3.6, reviews: 40 }), 40); assert.equal(capOpportunity(72, { rating: 5, reviews: 3 }), 50); assert.equal(capOpportunity(80, { rating: 4.9, reviews: 36 }), 80);
  assert.ok(c.documentoValido('11.222.333/0001-81')); assert.ok(c.documentoValido('12.ABC.345/01DE-35')); assert.ok(!c.documentoValido('529.982.247-24'));
  assert.equal(crc16('123456789'), '29B1'); assert.equal(normalizarChave('11.222.333/0001-81'), '11222333000181');
  const p = pixCopiaECola({ chave: 'a@b.com', nome: 'José da Silva', cidade: 'Goiânia', valor: 748.5 });
  assert.match(p, /5406748\.50/); assert.equal(crc16(p.slice(0, -4)), p.slice(-4)); assert.ok(!/[^\x20-\x7e]/.test(p));
});
test('mensagem usa só elogio real', () => {
  const m = c.modelo('respondeu').texto;
  assert.match(c.preencher(m, { name: 'X', reviewSamples: [{ rating: 5, text: 'Acabamento perfeito' }] }), /elogia muito o acabamento/);
  assert.doesNotMatch(c.preencher(m, { name: 'X' }), /elogi|\{/);
});

test('comprovante: só confere quando tudo bate, e aviso interno do WhatsApp não vira resposta', async () => {
  process.env.DATABASE_URL ||= 'postgres://x@127.0.0.1:1/x';
  const { comparar, mesmoNome, tipoReal } = await import('../src/comprovantes.js'), { conteudo, textoDe } = await import('../src/whatsapp.js');
  const cobranca = { valor: 748.5, created_at: '2026-12-20T12:00:00Z' }, nomes = ['David Alves Cavalcante'], hoje = '2026-12-24';
  const bom = { tipo: 'pix_feito', valor: 748.5, recebedor: 'DAVID A CAVALCANTE', data: '2026-12-22', id_transacao: 'E123' }, ver = (x, mais = {}) => comparar({ leitura: { ...bom, ...x }, cobranca, nomes, hoje, ...mais });
  assert.deepEqual(ver({}), []);
  assert.match(ver({ valor: 74.85 })[0], /74,85/); assert.match(ver({ tipo: 'agendado' })[0], /agendado/); assert.match(ver({ recebedor: 'Joana Cavalcante' })[0], /Joana/);
  assert.match(ver({ data: '2026-12-01' })[0], /antes/); assert.match(ver({ data: '2027-01-02' })[0], /futura/); assert.match(ver({}, { repetido: true })[0], /já foi usado/); assert.equal(ver({ tipo: 'outro' }).length, 1); assert.equal(ver({ valor: undefined, recebedor: '', data: undefined, id_transacao: '' }).length, 4);
  assert.ok(!mesmoNome('David', 'David Alves')); assert.ok(!mesmoNome('', 'David'));
  assert.equal(tipoReal(Buffer.from('<html>')), null); assert.equal(tipoReal(Buffer.from('%PDF-1.7')), 'application/pdf');
  assert.equal(textoDe(conteudo({ ephemeralMessage: { message: { extendedTextMessage: { text: 'oi' } } } })), 'oi');
  assert.equal(textoDe({ protocolMessage: { type: 0 } }), ''); assert.equal(textoDe({ audioMessage: {} }), '[áudio]'); assert.equal(textoDe({ reactionMessage: { text: '👍' } }), 'reagiu com 👍'); assert.equal(textoDe({ pollCreationMessage: {} }), '[mensagem]');
});

test('do primeiro ao último clique', { skip: !process.env.RADAR_TEST_DATABASE_URL, timeout: 120000 }, async () => {
  const porta = 55441, B = `http://127.0.0.1:${porta}`, senha = randomBytes(12).toString('hex'), email = `t${Date.now()}@teste.com`;
  Object.assign(process.env, { DATABASE_URL: process.env.RADAR_TEST_DATABASE_URL, NODE_ENV: 'test', PUBLIC_URL: B, PRESENTE_URL: `${B}/presente`, VENDA_URL: B, ADMIN_EMAIL: email, ADMIN_PASSWORD: senha, MCP_TOKEN: 'x'.repeat(48), PORT: String(porta), WA_AUTH_DIR: '/tmp/radar-teste-wa' });
  delete process.env.ASAAS_API_KEY;
  const srv = spawn(process.execPath, [...process.execArgv.filter((a) => !a.startsWith('--test')), fileURLToPath(new URL('../src/server.js', import.meta.url))], { env: process.env, stdio: ['ignore', 'ignore', 'inherit'] });
  const { q, pool } = await import('../src/db.js');
  const wa = await import('../src/whatsapp.js'), ret = await import('../src/retornos.js'), agenda = await import('../src/agenda.js');
  let cookies = '', ids = [];
  await q("delete from login_tentativas where chave like '%:203.0.113.9'"); // o limite por IP fica no banco entre as rodadas
  const http = async (path, { method = 'GET', body, cookie = cookies, ip = '203.0.113.9', ua = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile' } = {}) => {
    const r = await fetch(B + path, { method, redirect: 'manual', headers: { 'user-agent': ua, 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { /* html */ } return { s: r.status, t, j, h: r.headers };
  };
  const api = async (path, method, body) => { const r = await http(`/api${path}`, { method, body }); assert.ok(r.s < 300, `${path}: ${r.s} ${r.t}`); return r.j; };
  const lead = async (id) => (await q('select * from leads where id = $1', [id])).rows[0];
  try {
    for (let i = 0; i < 80; i++) { if (await fetch(`${B}/api/health`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 250)); }
    // login: 5 erros travam, mesmo com pedidos em paralelo
    const erros = await Promise.all(Array.from({ length: 8 }, () => http('/api/login', { method: 'POST', body: { email: `outro${porta}-${email}`, password: 'x' }, ip: `198.51.100.${Date.now() % 200}-t${Date.now()}`, cookie: '' })));
    assert.equal(erros.filter((r) => r.s === 401).length, 5); assert.equal(erros.filter((r) => r.s === 429).length, 3);
    const l = await http('/api/login', { method: 'POST', body: { email, password: senha }, cookie: '', ip: '198.51.100.20' }); assert.equal(l.s, 200, l.t);
    cookies = l.h.getSetCookie().map((x) => x.split(';')[0]).join('; '); assert.match(cookies, /radar_equipe/);
    assert.equal((await http('/api/state', { cookie: '' })).s, 401);

    const novo = async (d) => { const x = await api('/leads', 'POST', { name: 'Loja Teste', category: 'Móveis planejados', city: 'Goiânia', phone: '(62) 99999-0000', whatsapp: true, rating: 4.9, reviews: 36, ...d }); ids.push(x.id); return x; };
    const a = await novo(), b = await novo({ name: 'Loja Perdida' });
    // Instagram à mão
    assert.equal((await api(`/leads/${a.id}/instagram`, 'POST', { arroba: 'https://www.instagram.com/lojateste/?hl=pt' })).instagram, '@lojateste');
    assert.equal((await http(`/api/leads/${a.id}/instagram`, { method: 'POST', body: { arroba: 'nome com espaço' } })).s, 400);
    assert.ok(c.prontoParaPresente((await api('/state')).leads.find((x) => x.id === a.id)));
    // pedido do presente entra na fila uma vez só
    assert.equal((await api('/requests', 'POST', { kind: 'presente', leads: [a.id] }))[0].id, (await api('/requests', 'POST', { kind: 'presente', leads: [a.id] }))[0].id);
    const slug = `teste-${a.id}`;
    await q('insert into presentes(lead_id, slug, data) values ($1, $2, $3)', [a.id, slug, { marca: 'Loja </script><b>', nota: '4,9', avaliacoes: 36, whatsappAgencia: '5562', bio: { nome: 'N', texto: 'T' }, destaques: [{ titulo: 'A', sub: 'b', icone: 'estrela' }], posts: [{ tipo: 'passos', nome: 'p', porque: 'x', titulo: 'T', passos: ['1'] }], reels: [{ gancho: 'g', roteiro: 'r', legenda: 'l' }], melhorias: { intro: '', itens: [{ titulo: 't', texto: 'x' }] } }]);
    await q("update leads set data = data || $2 where id = $1", [a.id, { presente: `${B}/presente/${slug}` }]);
    // aberturas: logado, IP da equipe e robô não contam; cliente conta
    const abrir = async (o) => { const r = await http(`/presente/${slug}`, o); assert.equal(r.s, 200); assert.ok(!r.t.includes('</script><b>')); await new Promise((x) => setTimeout(x, 150)); return (await q('select eventos, visitas_equipe v from presentes where lead_id = $1', [a.id])).rows[0]; };
    let p = await abrir({}); assert.equal(p.eventos.length, 0); assert.equal(p.v, 1);
    p = await abrir({ cookie: '', ip: '198.51.100.20' }); assert.equal(p.eventos.length, 0);
    p = await abrir({ cookie: '', ip: '192.0.2.1', ua: 'Uptime-Kuma/1.23' }); assert.equal(p.eventos.length, 0);
    // 1ª mensagem → fila → envio → dois retornos do robô
    const m = await api(`/leads/${a.id}/primeira`); assert.match(m.texto, /Loja Teste/); assert.ok(['A', 'B'].includes(m.versao));
    assert.equal((await api(`/leads/${a.id}/mensagem`, 'POST', { ...m, modelo: 'primeira' })).destino, 'fila');
    await q('delete from outbox where lead_id = $1', [a.id]);
    await wa.registrarEnvio(a.id, m.texto, { by: 'Redator', modelo: 'primeira', versao: m.versao });
    let r = (await q("select modelo, auto, due_at from retornos where lead_id = $1 and status = 'pending' order by due_at", [a.id])).rows;
    assert.deepEqual(r.map((x) => [x.modelo, x.auto]), [['dia2', true], ['dia5', true]]);
    assert.equal(c.agoraBR(r[0].due_at).dia, c.somaDias(c.agoraBR().dia, 2)); assert.equal((await lead(a.id)).stage, 'sent');
    // cliente abre
    p = await abrir({ cookie: '', ip: '192.0.2.1' }); assert.equal(p.eventos.length, 1); assert.equal((await lead(a.id)).stage, 'opened');
    p = await abrir({ cookie: '', ip: '192.0.2.1' }); assert.equal(p.eventos.length, 1, 'recarregar não conta de novo');
    // retorno vencido entra na fila uma única vez
    await q("update retornos set due_at = now() - interval '1 minute' where lead_id = $1 and modelo = 'dia2'", [a.id]);
    await ret.rodarFollowup(wa.enqueue); await ret.rodarFollowup(wa.enqueue);
    assert.equal((await q("select count(*)::int n from outbox where lead_id = $1 and by = 'Follow-up'", [a.id])).rows[0].n, 1);
    // resposta: classifica, limpa a fila e cancela o que faltava
    assert.equal(await wa.receber(a.id, 'Pode mandar sim!'), 'interessado');
    assert.equal((await q("select count(*)::int n from outbox where lead_id = $1 and status = 'pending'", [a.id])).rows[0].n, 0);
    assert.equal((await q("select count(*)::int n from retornos where lead_id = $1 and status = 'pending'", [a.id])).rows[0].n, 0);
    const st = await api('/state'); assert.ok(c.esperando(st.conversations[a.id], st.control[a.id]));
    // ligação "já me ligaram" agenda o retorno
    const lig = await api(`/leads/${a.id}/ligacao`, 'POST', { resultado: 'ja_ligaram' }); assert.equal(lig.proximo.tipo, 'ligar'); assert.ok(lig.proximo.due > Date.now());
    // proposta sem os dados do contrato não sai
    await api('/settings/vitrine', 'PATCH', { razao: '' });
    assert.equal((await http(`/api/leads/${a.id}/proposta`, { method: 'POST', body: {} })).s, 409);
    await api('/settings/vitrine', 'PATCH', { razao: 'David Teste MEI', documento: '11.222.333/0001-81', endereco: 'Aparecida de Goiânia', whatsapp: '5562999990000', pixChave: 'pix@teste.com', pixNome: 'David Teste', pixCidade: 'Aparecida' });
    const pr = await api(`/leads/${a.id}/proposta`, 'POST', { problemas: ['O perfil da loja no Google não leva para nenhum site.'] }), caminho = new URL(pr.url).pathname;
    const pag = await http(caminho, { cookie: '' }); assert.equal(pag.s, 200); assert.match(pag.t, /R\$\s?1\.497/); assert.match(pag.t, /3× R\$\s?529/);
    assert.equal((await http(`/api/leads/${a.id}/cobranca`, { method: 'POST', body: {} })).s, 409, 'sem aceite não cobra');
    const aceite = { nome: 'Maria da Silva', empresa: 'Loja Teste', documento: '529.982.247-25', email: 'maria@teste.com', forma: 'avista', li: 'on' };
    assert.equal((await http(`${caminho}/aceitar`, { method: 'POST', cookie: '', body: { ...aceite, documento: '111' } })).s, 400);
    const duplo = await Promise.all([1, 2].map(() => http(`${caminho}/aceitar`, { method: 'POST', cookie: '', body: aceite })));
    assert.deepEqual(duplo.map((x) => x.s).sort(), [200, 409]);
    const ct = await http(duplo.find((x) => x.s === 200).j.contrato, { cookie: '' }); assert.match(ct.t, /Maria da Silva/); assert.match(ct.t, /748,50/); assert.match(ct.t, /Comarca de Aparecida/);
    assert.equal((await lead(a.id)).stage, 'won');
    // cobrança Pix da 1ª metade; pagar + acessos + fotos inicia os 7 dias úteis
    const cb = await api(`/leads/${a.id}/cobranca`, 'POST', { tipo: 'implantacao' }); assert.equal(cb.valor, 748.5); assert.equal((await api(`/leads/${a.id}/cobranca`, 'POST', { tipo: 'implantacao' })).id, cb.id);
    assert.match((await http(new URL(cb.url).pathname, { cookie: '' })).t, /br\.gov\.bcb\.pix/);
    // comprovante: guarda, lê, compara e nunca dá baixa sozinho
    const comp = await import('../src/comprovantes.js'), foto = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), randomBytes(400)]);
    const cid = await comp.guardarComprovante(a.id, foto); assert.ok(cid); assert.equal(await comp.guardarComprovante(a.id, foto), cid, 'o mesmo arquivo não duplica');
    assert.equal(await comp.guardarComprovante(a.id, Buffer.from('<script>')), null); assert.equal(await comp.guardarComprovante(b.id, foto), null, 'sem cobrança aberta não guarda');
    const lido = { tipo: 'pix_feito', valor: 748.5, recebedor: 'David Teste', data: c.agoraBR().dia, id_transacao: `E${Date.now()}` };
    assert.equal((await comp.registrarLeitura(cid, { ...lido, valor: 100 })).situacao, 'diverge'); assert.equal((await comp.registrarLeitura(cid, lido)).situacao, 'confere');
    const est = await api('/state'); assert.equal(est.cobrancas.find((x) => x.id === cb.id).status, 'aberta', 'a leitura não marca como paga'); assert.equal(est.comprovantes.find((x) => x.id === cid).situacao, 'confere');
    assert.equal((await http(`/api/comprovantes/${cid}/arquivo`)).s, 200); assert.equal((await http(`/api/comprovantes/${cid}/arquivo`, { cookie: '' })).s, 401);
    await api(`/cobrancas/${cb.id}/paga`, 'POST', {});
    await api(`/clientes/${a.id}/passo`, 'POST', { passo: 'acessos' });
    const cli = await api(`/clientes/${a.id}/passo`, 'POST', { passo: 'fotos' }); assert.ok(cli.feitos.entrada); assert.equal(cli.inicio, c.agoraBR().dia); assert.equal(cli.renovacao, c.somaMeses(cli.inicio, 6));
    assert.equal((await http(`/api/leads/${a.id}/cobranca`, { method: 'POST', body: { tipo: 'mensalidade' } })).s, 409);
    await api(`/clientes/${a.id}/passo`, 'POST', { passo: 'd7' });
    const men = await api(`/leads/${a.id}/cobranca`, 'POST', { tipo: 'mensalidade' }); assert.equal(men.valor, 497); assert.equal(men.vence.slice(8), '10'); assert.ok(men.vence >= c.somaDias(c.agoraBR().dia, 30));
    // cliente com contrato não pode ser apagado; perdida exige motivo
    assert.equal((await http('/api/leads/bulk', { method: 'POST', body: { ids: [a.id], op: 'delete' } })).s, 409);
    assert.equal((await http('/api/leads/bulk', { method: 'POST', body: { ids: [b.id], op: 'move', stage: 'lost' } })).s, 400);
    assert.equal((await http(`/api/leads/${b.id}`, { method: 'PATCH', body: { stage: 'lost' } })).s, 400);
    await api(`/leads/${b.id}/perder`, 'POST', { motivo: 'preco' }); assert.equal((await lead(b.id)).data.perda.motivo, 'preco');
    // agenda: só no dia e depois da hora; uma vez por dia
    const camp = { status: 'running', agenda: { on: true, dias: [1, 2, 3, 4, 5], hora: '08:00' } }, seg = Date.parse('2026-12-28T08:01:00-03:00');
    assert.equal(agenda.deveRodar(camp, seg), true); assert.equal(agenda.deveRodar({ ...camp, ultimaAgenda: '2026-12-28' }, seg), false); assert.equal(agenda.deveRodar(camp, seg - 3 * 6e4), false); assert.equal(agenda.deveRodar(camp, Date.parse('2026-12-27T09:00:00-03:00')), false);
    // troca de senha pelo link: vale uma vez
    const { criarLinkSenha } = await import('../src/auth.js'), link = await criarLinkSenha(email), token = link.url.split('#senha-')[1];
    assert.equal((await http('/api/senha/nova', { method: 'POST', cookie: '', body: { token, password: 'outra-senha-123' } })).s, 200);
    assert.equal((await http('/api/senha/nova', { method: 'POST', cookie: '', body: { token, password: 'outra-senha-456' } })).s, 400);
    assert.equal((await http('/api/me')).s, 401, 'a troca encerra as sessões');
  } finally {
    srv.kill('SIGTERM');
    if (ids.length) {
      for (const t of ['clientes', 'comprovantes', 'cobrancas', 'contratos', 'propostas']) await q(`delete from ${t} where lead_id = any($1)`, [ids]);
      await q('delete from leads where id = any($1)', [ids]); await q('delete from users where email = $1', [email]);
    }
    await pool.end();
  }
});
