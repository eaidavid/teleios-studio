import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, Gift, Globe, Instagram, LayoutGrid, List, MapPin, MessageCircle, Minus, Pencil, Plus, Search, SlidersHorizontal, Tag, Trash2, Users, X,
} from 'lucide-react';
import { actions, exportCsv, useStore } from '../data/store';
import { CATEGORIES, STAGES } from '../data/seed';
import { useApp } from '../App';
import { Avatar, Empty, Popover, ScoreRing, StageChip, ago, ease, toast } from '../components/ui';
import { AskClaude } from '../components/ClaudeQueue';
import { fotoDe, leadMatches, opportunity, temperature } from '../data/leadView';
import { Ligar, Mensagem, Perder } from '../components/Venda';
import { notaBR, prontoParaPresente } from '../data/comercial';
import { webUrl } from '../data/intelligence';

const PRESENCE = [
  { id: 'pronto', label: 'Pronto para presente' },
  { id: 'fora', label: 'Fora do nicho' },
  { id: 'nosite', label: 'Site não localizado' },
  { id: 'noig', label: 'Instagram não localizado' },
  { id: 'igstop', label: 'Instagram parado (30+ dias)' },
  { id: 'wa', label: 'Com WhatsApp' },
  { id: 'conflicts', label: 'Dados conflitantes' },
  { id: 'verified', label: 'Com dados verificados' },
];
const HEAT = [{ id: 'hot', label: 'Quentes' }, { id: 'warm', label: 'Mornos' }, { id: 'cold', label: 'Frios' }, { id: 'unknown', label: 'Não classificados' }];
const PAGE = 15;

function MultiFilter({ label, icon, options, value, onChange }) {
  const n = value.length;
  return (
    <Popover trigger={(t, open) => (
      <button type="button" className={`chip ${n ? 'on' : ''}`} onClick={t} aria-expanded={open}>{icon}{label}{n > 0 && ` · ${n}`}<ChevronDown size={13} /></button>
    )}>
      {() => (
        <>
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <button type="button" key={o.id} className={`opt ${on ? 'on' : ''}`} onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}>
                <span className="check">{on && <Check size={11} strokeWidth={3} />}</span>{o.dot && <i style={{ width: 8, height: 8, borderRadius: 9, background: o.dot }} />}{o.label}<span className="count">{o.count}</span>
              </button>
            );
          })}
          {n > 0 && <button type="button" className="opt" onClick={() => onChange([])}><X size={14} />Limpar</button>}
        </>
      )}
    </Popover>
  );
}

export default function Leads() {
  const app = useApp();
  const leads = useStore((s) => s.leads);
  const [q, setQ] = useState('');
  const [stages, setStages] = useState([]);
  const [cats, setCats] = useState([]);
  const [pres, setPres] = useState([]);
  const [heat, setHeat] = useState([]);
  const [cities, setCities] = useState([]);
  const [layout, setLayout] = useState(() => localStorage.getItem('radar-leads-layout') === 'grid' ? 'grid' : 'list');
  const [minScore, setMinScore] = useState(0);
  const [sort, setSort] = useState({ key: 'score', dir: -1 });
  const [sel, setSel] = useState([]);
  const [page, setPage] = useState(0);
  const [filtros, setFiltros] = useState(false), [msg, setMsg] = useState(null), [perder, setPerder] = useState(null);
  useEffect(() => { if (app.param === 'pronto') { setPres(['pronto']); setPage(0); } else if (STAGES.some((s) => s.id === app.param)) { setStages([app.param]); setPage(0); } }, [app.param]);
  const prontos = useMemo(() => leads.filter(prontoParaPresente).length, [leads]);

  const score = (l) => opportunity(l) ?? -1;
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    let r = leads.filter((l) => (!t || `${l.name} ${l.contact} ${l.neighborhood} ${l.category} ${l.phone}`.toLowerCase().includes(t))
      && (!stages.length || stages.includes(l.stage))
      && (!cats.length || cats.includes(l.category))
      && leadMatches(l, { temperature: heat, cities, presence: pres })
      && (minScore === 0 || score(l) >= minScore));
    const get = { name: (l) => l.name, score, rating: (l) => l.rating, reviews: (l) => l.reviews, created: (l) => l.createdAt, stage: (l) => STAGES.findIndex((s) => s.id === l.stage) };
    r = [...r].sort((a, b) => { const x = get[sort.key](a), y = get[sort.key](b); return (x > y ? 1 : x < y ? -1 : 0) * sort.dir; });
    return r;
  }, [leads, q, stages, cats, pres, heat, cities, minScore, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);
  const allSel = view.length > 0 && view.every((l) => sel.includes(l.id));
  const someSel = view.some((l) => sel.includes(l.id));
  const activeFilters = stages.length + cats.length + pres.length + heat.length + cities.length + (minScore ? 1 : 0);

  const head = (key, label) => (
    <th><button type="button" onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : -1 }))}>{label}{sort.key === key && (sort.dir < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}</button></th>
  );
  const clear = () => { setStages([]); setCats([]); setPres([]); setHeat([]); setCities([]); setMinScore(0); setQ(''); };
  const changeLayout = (value) => { setLayout(value); localStorage.setItem('radar-leads-layout', value); };
  const del = (ids) => {
    const undo = actions.deleteLeads(ids);
    setSel([]);
    toast(`${ids.length} ${ids.length === 1 ? 'lead excluído' : 'leads excluídos'}`, undo);
  };
  const exportNow = () => {
    const csv = exportCsv(rows);
    navigator.clipboard?.writeText(csv).then(() => toast(`${rows.length} leads copiados em CSV`), () => toast('Não foi possível copiar'));
  };

  return (
    <div className="page">
      <div className="page-h">
        <div><h1><strong>Leads</strong> <em>{rows.length}</em></h1><p>As empresas que o Caçador achou ou que você cadastrou.</p></div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={exportNow}><Download size={15} />Exportar CSV</button>
          <button type="button" className="btn btn-primary" onClick={() => app.newLead({})}><Plus size={15} />Novo lead</button>
        </div>
      </div>

      <div className="toolbar">
        <label className="search"><Search size={16} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Buscar por nome, contato, bairro…" aria-label="Buscar leads" />{q && <button type="button" className="btn-icon sm" style={{ border: 0 }} onClick={() => setQ('')} aria-label="Limpar busca"><X size={14} /></button>}</label>
        <button type="button" className={`chip ${pres.includes('pronto') ? 'on' : ''}`} aria-pressed={pres.includes('pronto')} title="Nota 4,7 ou mais, 15 avaliações ou mais, Instagram achado e celular" onClick={() => { setPres(pres.includes('pronto') ? pres.filter((x) => x !== 'pronto') : [...pres, 'pronto']); setPage(0); }}><Gift size={13} />Pronto para presente · {prontos}</button>
        <button type="button" className={`chip so-cel ${activeFilters ? 'on' : ''}`} aria-expanded={filtros} onClick={() => setFiltros(!filtros)}><SlidersHorizontal size={13} />Filtros{activeFilters ? ` · ${activeFilters}` : ''}</button>
        <div className={`filters-row ${filtros ? 'aberto' : ''}`}>
          <MultiFilter label="Etapa" icon={<Filter size={13} />} value={stages} onChange={(v) => { setStages(v); setPage(0); }} options={STAGES.map((s) => ({ id: s.id, label: s.name, dot: s.color, count: leads.filter((l) => l.stage === s.id).length }))} />
          <MultiFilter label="Segmento" icon={<Tag size={13} />} value={cats} onChange={(v) => { setCats(v); setPage(0); }} options={Object.keys(CATEGORIES).map((c) => ({ id: c, label: c, count: leads.filter((l) => l.category === c).length }))} />
          <MultiFilter label="Cidade" icon={<MapPin size={13} />} value={cities} onChange={(v) => { setCities(v); setPage(0); }} options={[...new Set(leads.map((l) => l.city).filter(Boolean))].sort().map((city) => ({ id: city, label: city, count: leads.filter((l) => l.city === city).length }))} />
          <MultiFilter label="Temperatura" icon={<Filter size={13} />} value={heat} onChange={(v) => { setHeat(v); setPage(0); }} options={HEAT.map((h) => ({ ...h, count: leads.filter((l) => temperature(l).kind === h.id).length }))} />
          <MultiFilter label="Presença e qualidade" icon={<Globe size={13} />} value={pres} onChange={(v) => { setPres(v); setPage(0); }} options={PRESENCE.map((p) => ({ id: p.id, label: p.label, count: leads.filter((l) => leadMatches(l, { presence: [p.id] })).length }))} />
          <Popover trigger={(t) => <button type="button" className={`chip ${minScore ? 'on' : ''}`} onClick={t}><SlidersHorizontal size={13} />Oportunidade{minScore ? ` ≥ ${minScore}` : ''}<ChevronDown size={13} /></button>}>
            {() => (
              <div className="range">
                <span className="label">Nota mínima: <b className="tnum" style={{ color: 'var(--text)' }}>{minScore}</b></span>
                <input type="range" min="0" max="95" step="5" value={minScore} onChange={(e) => { setMinScore(+e.target.value); setPage(0); }} aria-label="Nota mínima de oportunidade" />
                <div style={{ display: 'flex', gap: 6 }}>{[0, 60, 80].map((v) => <button key={v} type="button" className={`chip ${minScore === v ? 'on' : ''}`} onClick={() => setMinScore(v)}>{v ? `≥ ${v}` : 'Todas'}</button>)}</div>
              </div>
            )}
          </Popover>
          {activeFilters > 0 && <button type="button" className="link" onClick={clear}><X size={13} />Limpar filtros</button>}
          <div className="lead-layout" aria-label="Visualização dos leads"><button type="button" className={layout === 'list' ? 'on' : ''} aria-pressed={layout === 'list'} onClick={() => changeLayout('list')}><List size={15} />Lista</button><button type="button" className={layout === 'grid' ? 'on' : ''} aria-pressed={layout === 'grid'} onClick={() => changeLayout('grid')}><LayoutGrid size={15} />Grade</button></div>
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? (
          <Empty icon={<Users size={22} />} title="Nenhum lead com esses filtros" action={<button type="button" className="btn btn-ghost btn-sm" onClick={clear}>Limpar filtros</button>}>Tente tirar algum filtro ou buscar por outro termo.</Empty>
        ) : (
          <>
            {layout === 'grid' ? <div className="lead-grid">{view.map((l) => { const temp = temperature(l), on = sel.includes(l.id), site = webUrl(/^https?:\/\//i.test(l.website || '') ? l.website : `https://${l.website || ''}`), ig = webUrl(/^@[a-z0-9._]{1,30}$/i.test(l.instagram || '') ? `https://www.instagram.com/${l.instagram.slice(1)}/` : l.instagram), phone = String(l.phone || '').replace(/\D/g, ''); return <article className="lead-card" key={l.id}>
              <div className="lead-card-top"><span className={`lead-heat ${temp.kind}`}>{temp.label}</span><button type="button" className={`cbx ${on ? 'on' : ''}`} aria-label={`Selecionar ${l.name}`} onClick={() => setSel(on ? sel.filter((x) => x !== l.id) : [...sel, l.id])}>{on && <Check size={12} />}</button></div>
              <div className="lead-card-identity"><Avatar name={l.name} foto={fotoDe(l)} size="lg" /><div><h3 title={l.name}>{l.name}</h3><p>{l.category || 'Segmento não confirmado'}</p><small><MapPin size={12} />{[l.neighborhood, l.city].filter(Boolean).join(', ') || 'Localização não confirmada'}</small></div></div>
              <div className="lead-card-facts"><span>{Number.isFinite(+l.rating) && l.rating ? `★ ${Number(l.rating).toFixed(1).replace('.', ',')} · ${l.reviews ?? '?'} avaliações` : 'Reputação não verificada'}</span><span>Oportunidade <b>{opportunity(l) ?? '—'}</b></span></div>
              <p className="faint">{l.intelligence?.score?.provisional ? 'Classificação provisória · dados insuficientes' : l.intelligence?.conflicts?.length ? 'Há dados conflitantes para revisar' : 'Confira as fontes antes de abordar.'}</p>
              <div className="lead-card-actions"><button type="button" className="btn btn-primary btn-sm" onClick={() => app.openLead(l.id)}>Investigar</button>{l.whatsapp && phone && <a className="btn btn-ghost btn-sm" href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${l.name}`}><MessageCircle size={14} /></a>}{site && <a className="btn btn-ghost btn-sm" href={site} target="_blank" rel="noopener noreferrer" aria-label={`Site de ${l.name}`}><Globe size={14} /></a>}{ig && <a className="btn btn-ghost btn-sm" href={ig} target="_blank" rel="noopener noreferrer" aria-label={`Instagram de ${l.name}`}><Instagram size={14} /></a>}</div>
            </article>; })}</div> : <div className="table-wrap so-pc">
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}><button type="button" className={`cbx ${allSel ? 'on' : someSel ? 'mixed' : ''}`} aria-label="Selecionar todos" onClick={() => setSel(allSel ? sel.filter((id) => !view.some((l) => l.id === id)) : [...new Set([...sel, ...view.map((l) => l.id)])])}>{allSel ? <Check size={12} strokeWidth={3} /> : someSel ? <Minus size={12} strokeWidth={3} /> : null}</button></th>
                    {head('name', 'Empresa')}
                    {head('score', 'Oportunidade')}
                    {head('stage', 'Etapa')}
                    <th>Presença</th>
                    {head('rating', 'Google')}
                    <th>Bairro</th>
                    {head('created', 'Entrou')}
                    <th aria-label="Ações" />
                  </tr>
                </thead>
                <tbody>
                  {view.map((l) => {
                    const on = sel.includes(l.id);
                    return (
                      <tr key={l.id} className={on ? 'sel' : ''} onClick={() => app.openLead(l.id)}>
                        <td onClick={(e) => e.stopPropagation()}><button type="button" className={`cbx ${on ? 'on' : ''}`} aria-label={`Selecionar ${l.name}`} onClick={() => setSel(on ? sel.filter((x) => x !== l.id) : [...sel, l.id])}>{on && <Check size={12} strokeWidth={3} />}</button></td>
                        <td>
                          <div className="name-cell"><Avatar name={l.name} foto={fotoDe(l)} /><div style={{ minWidth: 0 }}><b title={l.name}>{l.name}</b><small>{[l.category, l.contact?.split(',')[0]].filter(Boolean).join(' · ')}</small></div>
                            {(l.tags || []).map((t) => <span key={t} className="tag">{t}</span>)}
                          </div>
                        </td>
                        <td>{opportunity(l) != null ? <ScoreRing value={opportunity(l)} size={34} /> : <span className="pill">Não classificado</span>}</td>
                        <td>{l.blocked ? <span className="pill bad">Não contatar</span> : <StageChip stage={l.stage} />}</td>
                        <td>
                          <div className="presence">
                            <span className={l.website ? 'on' : 'off'} title={l.website || 'Sem site'}><Globe size={13} /></span>
                            <span className={l.instagram ? (l.social?.lastPostDays > 30 ? '' : 'on') : 'off'} title={l.instagram || 'Instagram não achado'}><Instagram size={13} /></span>
                            <span className={l.whatsapp ? 'on' : 'off'} title={l.whatsapp ? 'Tem WhatsApp' : 'Sem WhatsApp'}><MessageCircle size={13} /></span>
                          </div>
                        </td>
                        <td className="tnum">{Number(l.rating) > 0 ? <>★ {notaBR(l.rating)} <span className="faint">({l.reviews})</span></> : <span className="faint">Sem nota</span>}</td>
                        <td className="muted">{l.neighborhood}</td>
                        <td className="faint">{ago(l.createdAt)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="btn-icon sm" aria-label={`Editar ${l.name}`} onClick={() => app.editLead(l)}><Pencil size={14} /></button>
                            <button type="button" className="btn-icon sm" aria-label={`Excluir ${l.name}`} onClick={() => del([l.id])}><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>}
            {layout === 'list' && <ul className="lead-cel">{view.map((l) => (
              <li key={l.id}>
                <button type="button" className="linha-lead" onClick={() => app.openLead(l.id)}><Avatar name={l.name} foto={fotoDe(l)} /><span><b>{l.name}</b><small>{[Number(l.rating) > 0 ? `★ ${notaBR(l.rating)} (${l.reviews})` : null, l.city].filter(Boolean).join(' · ')}</small></span>{opportunity(l) != null && <ScoreRing value={opportunity(l)} size={34} />}</button>
                <div className="linha-bt"><Ligar lead={l} className="btn btn-ghost btn-sm" /><button type="button" className="btn btn-ghost btn-sm" disabled={!l.phone || !!l.blocked} onClick={() => setMsg(l)}><MessageCircle size={14} />WhatsApp</button></div>
              </li>))}</ul>}
            <div className="pager">
              <span className="tnum">{page * PAGE + 1}–{Math.min(rows.length, page * PAGE + PAGE)} de {rows.length}</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" className="btn-icon sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={15} /></button>
                <span className="tnum">{page + 1} / {pages}</span>
                <button type="button" className="btn-icon sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Próxima página"><ChevronRight size={15} /></button>
              </div>
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {sel.length > 0 && (
          <motion.div className="bulk" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} transition={{ duration: 0.3, ease }}>
            <b className="tnum">{sel.length} selecionado{sel.length > 1 ? 's' : ''}</b>
            <AskClaude kind="presente" leads={sel} label="Criar presentes" />
            <AskClaude kind="previa" leads={sel} label="Prévias com o Claude" />
            <AskClaude kind="analise" leads={sel} label="Analisar com o Claude" />
            <Popover align="right" trigger={(t) => <button type="button" className="btn btn-ghost btn-sm" onClick={t}>Mover para…<ChevronDown size={13} /></button>}>
              {(close) => STAGES.map((s) => <button type="button" key={s.id} className="opt" onClick={() => { close(); if (s.id === 'lost') { setPerder(sel); return; } actions.moveLeads(sel, s.id); toast(`${sel.length} movidos para ${s.name}`); setSel([]); }}><i style={{ width: 8, height: 8, borderRadius: 9, background: s.color }} />{s.name}</button>)}
            </Popover>
            <Popover align="right" trigger={(t) => <button type="button" className="btn btn-ghost btn-sm" onClick={t}><Tag size={13} />Etiqueta</button>}>
              {(close) => ['Premium', 'Indicação', 'Urgente', 'Recorrente', 'Grande porte'].map((tg) => <button type="button" key={tg} className="opt" onClick={() => { actions.tagLeads(sel, tg); toast(`Etiqueta "${tg}" aplicada`); close(); }}>{tg}</button>)}
            </Popover>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => del(sel)}><Trash2 size={13} />Excluir</button>
            <button type="button" className="btn-icon sm" onClick={() => setSel([])} aria-label="Limpar seleção"><X size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <Mensagem lead={msg} open={!!msg} onClose={() => setMsg(null)} />
      <Perder leads={perder} onClose={() => { setPerder(null); setSel([]); }} />
    </div>
  );
}
