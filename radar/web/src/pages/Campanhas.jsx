import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarClock, Loader2, MapPin, Pause, Pencil, Play, Plus, Radar, Search, Target, Trash2 } from 'lucide-react';
import { actions, useStore } from '../data/store';
import { CATEGORIES } from '../data/seed';
import { useApp } from '../App';
import { agoraBR } from '../data/comercial';
import { Empty, Modal, Segmented, Select, Switch, ago, confirmar, itemAnim, listAnim, toast } from '../components/ui';

const EMPTY = { name: '', query: '', city: 'Goiânia', cidades: [], category: 'Móveis planejados', agenda: { on: true, dias: [1, 2, 3, 4, 5], hora: '08:00' }, depth: 10, radiusKm: 30, variants: 5, filters: [], variantA: '', variantB: '' };
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const HORAS = Array.from({ length: 32 }, (_, i) => { const h = `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`; return { value: h, label: h }; });
/* Próxima rodada, com a mesma regra do servidor */
export function proximaRodada(c, at = Date.now()) {
  const a = c.agenda;
  if (c.status !== 'running' || !a?.on || !a.dias?.length) return null;
  const [h, m] = a.hora.split(':').map(Number), br = agoraBR(at);
  for (let i = 0; i < 8; i++) {
    const d = (br.semana + i) % 7;
    if (!a.dias.includes(d) || (i === 0 && (c.ultimaAgenda === br.dia))) continue;
    if (i === 0 && br.hora * 60 + br.min >= h * 60 + m) return 'em instantes';
    return `${i === 0 ? 'hoje' : i === 1 ? 'amanhã' : DIAS[d].toLowerCase()} às ${a.hora}`;
  }
  return null;
}

export default function Campanhas() {
  const app = useApp();
  const campaigns = useStore((s) => s.campaigns);
  const leads = useStore((s) => s.leads);
  const [edit, setEdit] = useState(null);
  const [status, setStatus] = useState('todas');
  const [q, setQ] = useState('');
  useEffect(() => { if (app.param === 'nova') setEdit({ ...EMPTY }); }, [app.param]);

  const list = campaigns.filter((c) => (status === 'todas' || c.status === status) && (!q || `${c.name} ${c.query}`.toLowerCase().includes(q.toLowerCase())));
  const stats = (c) => {
    const ls = leads.filter((l) => l.campaign === c.id);
    return { found: ls.length, sent: ls.filter((l) => l.lastContactAt).length, reply: ls.filter((l) => l.lastReplyAt || ['reply', 'qual', 'prop', 'won'].includes(l.stage)).length, won: ls.filter((l) => l.stage === 'won').length };
  };
  const live = useStore((s) => s.session.mode === 'api');
  const huntNow = (c, engine) => actions.hunt(c.id, engine).then(() => toast(engine === 'osm' ? 'Buscando no OpenStreetMap…' : 'Caçador buscando no Google Maps…'), (e) => toast(e.message));
  const orfas = useStore((s) => s.orfas) || [];
  const save = (e) => {
    e.preventDefault();
    if (!edit.name.trim() || !edit.query.trim()) return;
    const lista = [...new Set((edit.cidadesTexto ?? (edit.cidades || []).join(', ')).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, 12);
    const { cidadesTexto, hunt: _h, ...campos } = edit;
    actions.saveCampaign({ ...campos, cidades: lista.length > 1 ? lista : [], city: lista[0] || edit.city, termo: edit.termo || (edit.category || '').toLowerCase() });
    toast(edit.id ? 'Campanha atualizada' : live ? 'Campanha criada' : 'Campanha criada (demonstração)');
    setEdit(null);
  };

  return (
    <div className="page">
      <div className="page-h">
        <div><h1><strong>Campanhas</strong></h1><p>Cada campanha é uma busca com dia e hora. Roda uma por vez.</p></div>
        <div className="page-actions"><button type="button" className="btn btn-primary" onClick={() => setEdit({ ...EMPTY })}><Plus size={15} />Nova campanha</button></div>
      </div>
      <div className="toolbar">
        <label className="search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campanha" aria-label="Buscar campanha" /></label>
        <Segmented id="camp" value={status} onChange={setStatus} options={[{ value: 'todas', label: 'Todas' }, { value: 'running', label: 'Ativas' }, { value: 'paused', label: 'Pausadas' }]} />
      </div>
      {orfas.length > 0 && <p className="aviso">{orfas.reduce((a, o) => a + o.n, 0)} leads vieram de {orfas.length === 1 ? 'uma campanha que foi excluída' : `${orfas.length} campanhas que foram excluídas`}. Os leads continuam na lista; a busca precisa ser criada de novo.</p>}
      {list.length === 0 ? (
        <div className="card"><Empty icon={<Target size={22} />} title="Nenhuma campanha aqui" action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ ...EMPTY })}><Plus size={14} />Criar campanha</button>}>Crie uma campanha dizendo o tipo de empresa e a cidade.</Empty></div>
      ) : (
        <motion.div className="cards" variants={listAnim} initial="hidden" animate="show">
          <AnimatePresence>
            {list.map((c) => {
              const st = stats(c);
              return (
                <motion.article key={c.id} className="card camp" variants={itemAnim} layout exit={{ opacity: 0, scale: 0.96 }}>
                  <div className="camp-h">
                    <span className="kpi-ic" style={{ background: 'rgba(0,196,140,.12)', color: 'var(--green)' }}><Target size={16} /></span>
                    <div className="grow"><a className="camp-name" href={`#campanha-${c.id}`}>{c.name}</a><span className="faint" style={{ fontSize: 12, display: 'inline-flex', gap: 4, alignItems: 'center' }}><MapPin size={11} />{c.cidades?.length ? c.cidades.join(', ') : c.city}</span></div>
                    {c.status === 'running' ? <span className="pill ok">Ativa</span> : <span className="pill">Pausada</span>}
                  </div>
                  <p className="camp-agenda"><CalendarClock size={14} />{c.status !== 'running' ? 'Pausada: não busca sozinha' : proximaRodada(c) ? `Próxima busca ${proximaRodada(c)}` : 'Sem horário: só busca quando você clica'}</p>
                  {c.filters?.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{c.filters.map((f) => <span key={f} className="tag">{f}</span>)}</div>}
                  <div className="camp-stats">
                    {[['Encontradas', st.found], ['Abordadas', st.sent], ['Responderam', st.reply], ['Ganhas', st.won]].map(([k, v]) => <div key={k}><strong className="tnum">{v}</strong><small>{k}</small></div>)}
                  </div>
                  {c.hunt && c.hunt.state !== 'idle' && (
                    <div className="faint" style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
                      {c.hunt.state === 'running' ? <Loader2 size={12} className="spin" /> : <Radar size={12} />}
                      {c.hunt.state === 'running' ? `${c.hunt.step}…` : c.hunt.state === 'error' ? `Falhou: ${c.hunt.step}` : `Última busca: ${c.hunt.found} achadas, ${c.hunt.added} novas`}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {live && <button type="button" className="btn btn-primary btn-sm" disabled={c.hunt?.state === 'running'} onClick={() => huntNow(c, 'google')} title="Google Maps (gosom)"><Radar size={13} />Buscar agora</button>}
                    {live && <button type="button" className="btn btn-ghost btn-sm" disabled={c.hunt?.state === 'running'} onClick={() => huntNow(c, 'osm')} title="OpenStreetMap: gratuito, menos dados">OSM</button>}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { actions.toggleCampaign(c.id); toast(c.status === 'running' ? 'Campanha pausada' : 'Campanha retomada'); }}>{c.status === 'running' ? <><Pause size={13} />Pausar</> : <><Play size={13} />Retomar</>}</button>
                    <a className="btn btn-ghost btn-sm" href={`#campanha-${c.id}`}><Radar size={13} />Acompanhar</a>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...c })}><Pencil size={13} />Editar</button>
                    <span style={{ flex: 1 }} />
                    <button type="button" className="btn-icon sm" aria-label={`Excluir ${c.name}`} onClick={async () => { if (await confirmar(`Excluir a campanha ${c.name}? Os leads continuam.`, { sim: 'Excluir', perigo: true })) toast('Campanha excluída', actions.deleteCampaign(c.id)); }}><Trash2 size={14} /></button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar campanha' : 'Nova campanha'}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>Cancelar</button><button type="submit" form="camp-form" className="btn btn-primary" disabled={!edit?.name?.trim() || !edit?.query?.trim()}>{edit?.id ? 'Salvar' : 'Criar campanha'}</button></>}>
        {edit && (
          <form id="camp-form" onSubmit={save} style={{ display: 'grid', gap: 14 }}>
            <label className="field"><span>Nome</span><input id="cf-name" className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Planejados · Grande Goiânia" /></label>
            <label className="field"><span>O que buscar</span><textarea id="cf-q" className="textarea" value={edit.query} onChange={(e) => setEdit({ ...edit, query: e.target.value })} placeholder="móveis planejados em Goiânia" /><small>É o termo pesquisado no Google Maps.</small></label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field"><span>Cidades</span><input id="cf-city" className="input" value={edit.cidadesTexto ?? (edit.cidades?.length ? edit.cidades.join(', ') : edit.city)} onChange={(e) => setEdit({ ...edit, cidadesTexto: e.target.value })} /><small>Separe por vírgula. Cada busca pega a próxima da lista.</small></label>
              <div className="field"><span>Segmento</span><Select id="cf-cat" label="Segmento" value={edit.category || ''} onChange={(v) => setEdit({ ...edit, category: v, termo: undefined })} options={[...new Set([...Object.keys(CATEGORIES), edit.category].filter(Boolean))].map((k) => ({ value: k, label: k }))} /></div>
            </div>
            <div className="agenda-f"><div className="set-row"><div className="txt"><b>Buscar sozinha</b><small>No dia e na hora marcados, sem precisar clicar.</small></div><Switch on={!!edit.agenda?.on} label="Buscar sozinha" onChange={(on) => setEdit({ ...edit, agenda: { dias: [1, 2, 3, 4, 5], hora: '08:00', ...edit.agenda, on } })} /></div>
              {edit.agenda?.on && <div className="linha-bt"><div className="days" role="group" aria-label="Dias da busca">{DIAS.map((d, i) => { const on = edit.agenda.dias.includes(i); return <button type="button" key={d} className={on ? 'on' : ''} aria-pressed={on} onClick={() => setEdit({ ...edit, agenda: { ...edit.agenda, dias: on ? edit.agenda.dias.filter((x) => x !== i) : [...edit.agenda.dias, i].sort() } })}>{d}</button>; })}</div><Select id="cf-hora" label="Hora da busca" className="auto" value={edit.agenda.hora} onChange={(hora) => setEdit({ ...edit, agenda: { ...edit.agenda, hora } })} options={HORAS} /></div>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <div className="field"><span>Profundidade</span><Select id="cf-depth" label="Profundidade" value={edit.depth || 10} onChange={(v) => setEdit({ ...edit, depth: v })} options={[{ value: 5, label: 'Rápida' }, { value: 10, label: 'Normal' }, { value: 20, label: 'Completa' }]} /></div>
              <div className="field"><span>Variações do termo</span><Select id="cf-var" label="Variações do termo" value={edit.variants || 5} onChange={(v) => setEdit({ ...edit, variants: v })} options={[{ value: 1, label: 'Só o meu termo' }, { value: 3, label: '3' }, { value: 5, label: '5' }]} /></div>
              <label className="field"><span>Raio (km)</span><input id="cf-radius" className="input" type="number" min="3" max="200" value={edit.radiusKm || 30} onChange={(e) => setEdit({ ...edit, radiusKm: +e.target.value })} /></label>
            </div>
            <small className="faint" style={{ marginTop: -6 }}>O Caçador busca seu termo e variações do segmento (ex.: “marcenaria”, “móveis sob medida”), centrado na cidade, e descarta quem estiver fora do raio.</small>
          </form>
        )}
      </Modal>
    </div>
  );
}
