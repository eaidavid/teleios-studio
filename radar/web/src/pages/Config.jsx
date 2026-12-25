import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Bot, Clock, Database, KeyRound, Link2, MessageSquareText, RefreshCw, RotateCcw, ShieldCheck, Smartphone, Store, Unplug, Users } from 'lucide-react';
import { actions, lerApi, trocarSenha, useStore } from '../data/store';
import { MODELOS, documentoValido } from '../data/comercial';
import { useApp } from '../App';
import WhatsAppConnect from '../components/WhatsAppConnect';
import { Select, Switch, ago, ease, toast } from '../components/ui';

const SECTIONS = [
  { id: 'whatsapp', label: 'WhatsApp', icon: Smartphone },
  { id: 'limites', label: 'Horários e limites', icon: Clock },
  { id: 'mensagens', label: 'Mensagens', icon: MessageSquareText },
  { id: 'vitrine', label: 'Vitrine e cobrança', icon: Store },
  { id: 'ia', label: 'Inteligência artificial', icon: Bot },
  { id: 'integracoes', label: 'Integrações', icon: Link2 },
  { id: 'equipe', label: 'Equipe', icon: Users },
  { id: 'dados', label: 'Dados e backup', icon: Database },
  { id: 'erros', label: 'Erros', icon: AlertTriangle },
];
const DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function Row({ title, hint, children }) {
  return <div className="set-row"><div className="txt"><b>{title}</b>{hint && <small>{hint}</small>}</div>{children}</div>;
}

const HORAS = Array.from({ length: 48 }, (_, i) => { const h = `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`; return { value: h, label: h }; });
const comAtual = (v) => (HORAS.some((h) => h.value === v) ? HORAS : [{ value: v, label: v }, ...HORAS]);

/* Campo que só grava quando você termina de escrever */
function Campo({ label, valor, onSalvar, ajuda, erro, ...p }) {
  const [v, setV] = useState(valor ?? '');
  useEffect(() => { setV(valor ?? ''); }, [valor]);
  const ruim = erro?.(v);
  return <label className="field"><span>{label}</span><input className="input" value={v} aria-invalid={!!ruim} onChange={(e) => setV(e.target.value)} onBlur={() => { if (String(v) !== String(valor ?? '') && !ruim) onSalvar(p.type === 'number' ? Number(v) : v.trim()); }} {...p} />{ruim ? <small style={{ color: 'var(--danger)' }}>{ruim}</small> : ajuda && <small>{ajuda}</small>}</label>;
}
function Vitrine({ v, up, asaas }) {
  const c = (k, label, extra = {}) => <Campo key={k} label={label} valor={v[k]} onSalvar={(x) => up('vitrine', { [k]: x })} {...extra} />;
  const preco = (x) => (Number(x) > 0 ? '' : 'Use um valor maior que zero.');
  return (
    <>
      <h2>Vitrine e cobrança</h2><p>Estes dados entram na proposta, no contrato e no Pix.</p>
      <h3>Quem assina o contrato</h3>
      <div className="grid-2">{c('razao', 'Nome ou razão social do MEI')}{c('documento', 'CNPJ ou CPF', { erro: (x) => (x && !documentoValido(x) ? 'Confira os números.' : '') })}</div>
      <div className="grid-2">{c('endereco', 'Endereço completo')}{c('whatsapp', 'WhatsApp da agência', { placeholder: '55 62 90000-0000', inputMode: 'tel' })}</div>
      <h3>Pix</h3>
      <div className="grid-2">{c('pixChave', 'Chave Pix', { ajuda: 'Se for telefone, comece com +55.' })}{c('pixNome', 'Nome de quem recebe', { maxLength: 25 })}</div>
      <div className="grid-2">{c('pixCidade', 'Cidade de quem recebe', { maxLength: 15 })}<div className="field"><span>Boleto e recorrência</span><p className={`aviso ${asaas ? 'bom' : ''}`}>{asaas ? 'Asaas ligado: Pix, boleto e mensalidade recorrente.' : 'Desligado. Hoje a cobrança sai só por Pix, e você marca o pagamento à mão.'}</p></div></div>
      <h3>Preços</h3>
      <div className="grid-2">{c('implantacao', 'Implantação à vista (R$)', { type: 'number', min: 1, erro: preco })}{c('valorParcela', 'Cada uma das 3 parcelas (R$)', { type: 'number', min: 1, erro: preco })}{c('mensalidade', 'Mensalidade (R$)', { type: 'number', min: 1, erro: preco })}{c('implantacaoLancamento', 'Implantação de lançamento (R$)', { type: 'number', min: 1, erro: preco })}</div>
      <p className="faint">Mudar o preço só vale para propostas novas. O contrato aceito não muda.</p>
      <p className="aviso">Mostre o contrato a um advogado uma vez antes do primeiro cliente. O texto segue as cláusulas do seu plano, mas não substitui essa revisão.</p>
    </>
  );
}
function Equipe({ user, live }) {
  const [gente, setGente] = useState([]), [f, setF] = useState({ atual: '', password: '', outra: '' }), [busy, setBusy] = useState(false);
  useEffect(() => { if (live) lerApi('/equipe').then(setGente, () => {}); }, [live]);
  const salvar = async (e) => { e.preventDefault(); if (f.password !== f.outra) { toast('As duas senhas não são iguais'); return; } setBusy(true); try { await trocarSenha({ atual: f.atual, password: f.password }); setF({ atual: '', password: '', outra: '' }); toast('Senha trocada. Os outros aparelhos saíram.'); } catch (x) { toast(x.message); } setBusy(false); };
  return (
    <>
      <h2>Equipe</h2><p>Quem pode entrar no Radar.</p>
      {(live ? gente : [{ id: 0, name: 'David', email: 'demonstração' }]).map((g) => <div className="set-row" key={g.id}><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><span className="avatar" style={{ background: 'var(--surface-4)', color: 'var(--text)' }}>{(g.name || g.email)[0].toUpperCase()}</span><div className="txt"><b>{g.name}</b><small>{g.email}</small></div></div>{g.id === user?.id && <span className="pill ok">Você</span>}</div>)}
      {live && <form onSubmit={salvar} className="form-senha"><h3>Trocar a senha</h3><div className="grid-3">{[['atual', 'Senha atual', 'current-password'], ['password', 'Senha nova', 'new-password'], ['outra', 'Repita a nova', 'new-password']].map(([k, t, a]) => <label className="field" key={k}><span>{t}</span><input className="input" type="password" autoComplete={a} required minLength={k === 'atual' ? undefined : 10} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}</div><button className="btn btn-primary btn-sm" disabled={busy}>Trocar senha</button></form>}
    </>
  );
}
function Erros({ live }) {
  const [l, setL] = useState(null);
  useEffect(() => { if (live) lerApi('/erros').then(setL, (e) => toast(e.message)); }, [live]);
  return <><h2>Erros</h2><p>O que falhou no servidor nos últimos 30 dias.</p>{!live ? <p className="muted">Só no servidor.</p> : !l ? <div className="skeleton" style={{ height: 60 }} /> : !l.length ? <p className="muted">Nenhum erro registrado.</p> : <ul className="erros">{l.map((e) => <li key={e.id}><b>{e.onde}</b><span>{e.mensagem}</span><small>{ago(new Date(e.at).getTime())}</small></li>)}</ul>}</>;
}

function FakeQR() {
  const cells = useMemo(() => Array.from({ length: 441 }, (_, i) => { const x = i % 21, y = Math.floor(i / 21); const f = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7 && (x === a || x === a + 6 || y === b || y === b + 6 || (x > a + 1 && x < a + 5 && y > b + 1 && y < b + 5)); return f(0, 0) || f(14, 0) || f(0, 14) || ((x * 7 + y * 13 + x * y) % 3 === 0 && !(x < 8 && y < 8) && !(x > 12 && y < 8) && !(x < 8 && y > 12)); }), []);
  return <div className="qr" aria-label="QR Code de exemplo">{cells.map((on, i) => <i key={i} className={on ? '' : 'w'} />)}</div>;
}

export default function Config() {
  const app = useApp();
  const st = useStore((s) => s.settings);
  const mode = useStore((s) => s.session.mode), user = useStore((s) => s.session.user), backup = useStore((s) => s.backup), asaas = useStore((s) => s.asaas);
  const [sec, setSec] = useState(SECTIONS.some((s) => s.id === app.param) ? app.param : 'whatsapp');
  useEffect(() => { if (SECTIONS.some((s) => s.id === app.param)) setSec(app.param); }, [app.param]);
  const up = (section, data, msg = 'Configuração salva') => { actions.updateSettings(section, data); toast(msg); };

  return (
    <div className="page">
      <div className="page-h"><div><h1><strong>Configurações</strong></h1><p>O número, o ritmo, os textos e os dados da venda.</p></div></div>
      <div className="settings">
        <nav className="set-nav" aria-label="Seções">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={sec === id ? 'on' : ''} onClick={() => setSec(id)} aria-current={sec === id}>
              {sec === id && <motion.span layoutId="set-pill" className="nav-pill" transition={{ duration: 0.35, ease }} />}
              <Icon size={16} />{label}
            </button>
          ))}
        </nav>
        <AnimatePresence mode="wait">
          <motion.section key={sec} className="card set-sec" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }}>
            {sec === 'whatsapp' && (
              <>
                <h2>WhatsApp</h2><p>O número comercial que o Radar usa para a primeira mensagem e o follow-up. Respostas dos leads aparecem em Conversas e o robô para na hora.</p>
                {mode === 'api' ? <WhatsAppConnect /> : (
                <div className="wa-card">
                  {st.whatsapp.connected ? <span className="botc-ic" style={{ width: 64, height: 64, background: 'var(--green)', borderRadius: 18 }}><ShieldCheck size={28} /></span> : <FakeQR />}
                  <div style={{ display: 'grid', gap: 6 }}>
                    <b style={{ fontFamily: 'var(--f-display)', fontSize: 17 }}>{st.whatsapp.connected ? 'Conectado' : 'Escaneie com o WhatsApp do chip'}</b>
                    <span className="muted">{st.whatsapp.connected ? `${st.whatsapp.number}` : 'No celular: WhatsApp → Aparelhos conectados → Conectar um aparelho.'}</span>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      {st.whatsapp.connected
                        ? <button type="button" className="btn btn-danger btn-sm" onClick={() => up('whatsapp', { connected: false }, 'Número desconectado')}><Unplug size={14} />Desconectar</button>
                        : <button type="button" className="btn btn-primary btn-sm" onClick={() => (mode === 'api' ? toast('A conexão do WhatsApp comercial entra na próxima etapa (Baileys).') : up('whatsapp', { connected: true }, 'Número conectado (demonstração)'))}><RefreshCw size={14} />Já escaneei</button>}
                    </div>
                  </div>
                </div>
                )}
                <Row title="Pausa automática" hint="Se 3 mensagens seguidas não forem entregues, os envios param e a tela Hoje avisa."><span className="pill ok">Ligada</span></Row>
                <p className="aviso">Número novo: comece com 10 mensagens por dia e suba aos poucos em Horários e limites. O Radar não aumenta sozinho.</p>
              </>
            )}
            {sec === 'limites' && (
              <>
                <h2>Horários e limites</h2><p>O ritmo que protege o número de bloqueios.</p>
                <Row title={`Limite diário: ${st.limits.daily} mensagens`} hint="O seu plano: no máximo 20 primeiras mensagens por dia.">
                  <input type="range" min="5" max="60" step="5" value={st.limits.daily} onChange={(e) => actions.updateSettings('limits', { daily: +e.target.value })} style={{ accentColor: 'var(--green)', width: 200 }} aria-label="Limite diário" />
                </Row>
                <Row title={`Intervalo entre envios: ${st.limits.minInterval} a ${st.limits.maxInterval} min`} hint="Varia a cada mensagem, como uma pessoa.">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input id="lim-min" className="input" style={{ width: 70 }} type="number" min="1" value={st.limits.minInterval} onChange={(e) => actions.updateSettings('limits', { minInterval: +e.target.value })} aria-label="Intervalo mínimo" />
                    <input id="lim-max" className="input" style={{ width: 70 }} type="number" min="2" value={st.limits.maxInterval} onChange={(e) => actions.updateSettings('limits', { maxInterval: +e.target.value })} aria-label="Intervalo máximo" />
                  </div>
                </Row>
                <Row title="Horário de envio" hint="Fora desse horário, nada é enviado.">
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Select id="lim-start" label="Início do envio" className="auto" value={st.limits.start} options={comAtual(st.limits.start)} onChange={(v) => up('limits', { start: v })} />
                    <span className="faint">até</span>
                    <Select id="lim-end" label="Fim do envio" className="auto" value={st.limits.end} options={comAtual(st.limits.end)} onChange={(v) => up('limits', { end: v })} />
                  </div>
                </Row>
                <Row title="Dias da semana">
                  <div className="days">{DAYS.map((d, i) => { const on = st.limits.days.includes(i); return <button type="button" key={i} className={on ? 'on' : ''} aria-pressed={on} onClick={() => actions.updateSettings('limits', { days: on ? st.limits.days.filter((x) => x !== i) : [...st.limits.days, i].sort() })}>{d}</button>; })}</div>
                </Row>
                <Row title="Pular feriados nacionais"><Switch on={st.limits.skipHolidays} label="Pular feriados" onChange={(v) => up('limits', { skipHolidays: v })} /></Row>
              </>
            )}
            {sec === 'mensagens' && (
              <>
                <h2>Mensagens</h2><p>A 1ª mensagem alterna entre as duas versões, e o Radar compara as respostas.</p>
                {['A', 'B'].map((v) => <Campo key={v} label={`1ª mensagem, versão ${v}`} valor={st.messages.versoes?.[v] || MODELOS.find((m) => m.id === 'primeira' && m.versao === v).texto} onSalvar={(x) => up('messages', { versoes: { ...st.messages.versoes, [v]: x } })} ajuda="{saudacao} e {loja} são preenchidos sozinhos." />)}
                <label className="field"><span>Palavras que encerram o contato</span><input id="msg-opt" className="input" value={st.messages.optOut} onChange={(e) => actions.updateSettings('messages', { optOut: e.target.value })} /><small>Se a pessoa escrever uma delas, o robô para e marca "Não contatar" para sempre.</small></label>
                <Row title={`Retornos do robô: ${Math.min(2, st.messages.maxFollowups)}`} hint="1: só o do dia 2. 2: dia 2 e dia 5."><input type="range" min="0" max="2" value={Math.min(2, st.messages.maxFollowups)} onChange={(e) => actions.updateSettings('messages', { maxFollowups: +e.target.value })} style={{ accentColor: 'var(--green)', width: 160 }} aria-label="Retornos do robô" /></Row>
                <Row title="Enviar direto, sem aprovar" hint="Desligado: as mensagens do Claude esperam sua aprovação na tela Hoje. Ligue quando confiar no tom."><Switch on={!!st.messages.autoSend} label="Envio direto" onChange={(v) => up('messages', { autoSend: v }, v ? 'Envio direto ligado' : 'Mensagens voltam a pedir aprovação')} /></Row>
              </>
            )}
            {sec === 'vitrine' && <Vitrine v={st.vitrine || {}} up={up} asaas={asaas} />}
            {sec === 'ia' && (
              <>
                <h2>Inteligência artificial</h2><p>A IA é o seu Claude, pelo conector. Os robôs do servidor seguem regras fixas.</p>
                <div className="wa-card">
                  <span className="botc-ic" style={{ width: 52, height: 52, background: st.ai.keyConfigured ? 'var(--green)' : 'var(--surface-3)', color: st.ai.keyConfigured ? 'var(--green-ink)' : 'var(--text-3)' }}><KeyRound size={22} /></span>
                  <div style={{ display: 'grid', gap: 4 }}><b>{st.ai.keyConfigured ? 'Chave da API configurada (opcional)' : 'IA pelo Claude (conector MCP)'}</b><span className="muted" style={{ fontSize: 13 }}>A IA é o seu Claude: no chat dele, com o conector do Radar, peça buscas, análises, prévias e mensagens. Não precisa de chave. A chave da API só serve se um dia você quiser que o Radar chame a IA sozinho, sem abrir o chat.</span></div>
                </div>
                <Row title="Analisar assim que o lead for encontrado" hint="Nota calculada por regras, sem custo."><Switch on={st.ai.analyzeOnFind} label="Analisar automaticamente" onChange={(v) => up('ai', { analyzeOnFind: v })} /></Row>
              </>
            )}
            {sec === 'integracoes' && (
              <>
                <h2>Integrações</h2><p>Serviços que o Radar usa por trás.</p>
                <Row title="Caçador (Google Maps)" hint="Container google-maps-scraper. O endereço fica no SCRAPER_URL da VPS."><span className="pill">No servidor</span></Row>
                <Row title="Conector do Claude" hint="O endereço do conector é uma senha. Se ele cair ou vazar, rode deploy/novo-token.sh na VPS e cole o endereço novo no Claude."><span className="pill">No servidor</span></Row>
                <Row title="Boleto e mensalidade recorrente" hint="Asaas, pelas variáveis ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN na VPS."><span className={`pill ${asaas ? 'ok' : ''}`}>{asaas ? 'Ligado' : 'Desligado'}</span></Row>
              </>
            )}
            {sec === 'equipe' && <Equipe user={user} live={mode === 'api'} />}
            {sec === 'erros' && <Erros live={mode === 'api'} />}
            {sec === 'dados' && (
              <>
                <h2>Dados e backup</h2><p>O que fica guardado e onde está a cópia.</p>
                {mode === 'api' && <Row title="Backup diário" hint={backup ? backup.msg : 'Ainda não rodou. Ele roda às 3h40, depois da próxima atualização do Radar.'}><span className={`pill ${backup?.ok && backup.fora ? 'ok' : backup?.ok ? 'warn' : 'bad'}`}>{backup ? ago(backup.em) : 'Sem cópia'}</span></Row>}
                <h3>O que o Radar guarda</h3>
                <ul className="privacidade">
                  <li>Dados públicos das empresas: nome, telefone, endereço, site, Instagram e avaliações do Google.</li>
                  <li>As conversas, ligações, notas, propostas e pagamentos de cada empresa.</li>
                  <li>No contrato: nome, CPF ou CNPJ, e-mail, data, hora e IP de quem aceitou.</li>
                  <li>Nas páginas do presente e da proposta: quando abriu e o que clicou, sem identificar a pessoa.</li>
                  <li>Para sair, a pessoa responde “parar” e o Radar bloqueia na hora. Se pedir para apagar, exclua o lead na ficha. Contratos ficam, porque são documento da venda.</li>
                </ul>
                {mode === 'demo' && <Row title="Restaurar dados de demonstração" hint="Apaga tudo o que você mudou neste navegador."><button type="button" className="btn btn-danger btn-sm" onClick={() => { actions.reset(); toast('Dados de demonstração restaurados'); }}><RotateCcw size={14} />Restaurar</button></Row>}
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  );
}
