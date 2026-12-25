import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2, Lock } from 'lucide-react';
import { login, senhaApi } from '../data/store';
import { Logo, ease } from '../components/ui';

/* Três passos na mesma tela: entrar, pedir o link e criar a senha nova (pelo link) */
export default function Login() {
  const token = (/^#senha-([a-f0-9]{64})$/.exec(location.hash) || [])[1];
  const [passo, setPasso] = useState(/^#senha-/.test(location.hash) ? 'nova' : 'entrar');
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [outra, setOutra] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [modo, setModo] = useState('');
  const ir = (p) => { setPasso(p); setErr(''); setModo(''); setPassword(''); };
  const sairDoLink = () => { history.replaceState(null, '', '#hoje'); ir('entrar'); };
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (passo === 'nova' && password !== outra) { setErr('As duas senhas não são iguais.'); return; }
    setBusy(true);
    try {
      if (passo === 'entrar') await login(email, password);
      else if (passo === 'esqueci') setModo((await senhaApi('esqueci', { email })).modo);
      else { await senhaApi('nova', { token, password }); sairDoLink(); setModo('trocada'); }
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const T = { entrar: ['Entrar', 'Prospecção da Agência Teleios.', 'Entrar'], esqueci: ['Esqueci a senha', 'Você recebe um link que vale por 30 minutos.', 'Pedir o link'], nova: ['Criar senha nova', 'Use pelo menos 10 caracteres.', 'Salvar senha'] }[passo];
  return (
    <div className="login">
      <motion.form className="login-card card" onSubmit={submit} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
        <div className="brand" style={{ padding: 0 }}><Logo /><small>RADAR</small></div>
        <div style={{ display: 'grid', gap: 4 }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--f-display)', fontSize: 24, letterSpacing: '-.03em' }}>{T[0]}</h1>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{T[1]}</p>
        </div>
        {modo === 'trocada' && <p className="aviso bom">Senha trocada. Entre com a nova.</p>}
        {passo === 'esqueci' && modo ? (
          <div className="aviso">{modo === 'email' ? 'Se esse e-mail tiver conta, o link chega em alguns minutos.' : <>O envio por e-mail ainda não está ligado. Na VPS, rode este comando e abra o link que ele mostrar:<code className="comando">docker compose -p teleios-radar exec radar node api/src/cli.js senha {email || 'seu@email.com'}</code></>}</div>
        ) : (
          <>
            {passo !== 'nova' && <label className="field"><span>E-mail</span><input id="login-email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>}
            {passo !== 'esqueci' && <label className="field"><span>{passo === 'nova' ? 'Senha nova' : 'Senha'}</span><input id="login-pw" className="input" type="password" autoComplete={passo === 'nova' ? 'new-password' : 'current-password'} minLength={passo === 'nova' ? 10 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>}
            {passo === 'nova' && <label className="field"><span>Repita a senha</span><input id="login-pw2" className="input" type="password" autoComplete="new-password" value={outra} onChange={(e) => setOutra(e.target.value)} required /></label>}
            {err && <div className="login-err" role="alert"><Lock size={14} />{err}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <>{T[2]}<ArrowRight size={15} /></>}</button>
          </>
        )}
        <button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => (passo === 'nova' ? sairDoLink() : ir(passo === 'entrar' ? 'esqueci' : 'entrar'))}>{passo === 'entrar' ? 'Esqueci a senha' : 'Voltar para entrar'}</button>
      </motion.form>
    </div>
  );
}
